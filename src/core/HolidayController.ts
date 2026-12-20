import {Notice, requestUrl} from "obsidian";
import DustCalendarPlugin from "../main";
import {ChineseHolidayUtil, HolidayData} from "../utils/ChineseHolidayUtil";

/**
 * 公共调休数据源：NateScarlet/holiday-cn
 * 该仓库会自动抓取国务院发布的节假日安排公告，并按年份提供 JSON 文件（{year}.json）
 * 返回按优先级排列的镜像地址，前一个失败时自动尝试下一个
 */
export function getPublicHolidayDataUrls(year: number): string[] {
    const repoPath = `NateScarlet/holiday-cn@master/${year}.json`;
    // 优先使用国内可访问性较好的 jsDelivr 镜像，GitHub Raw 作为后续备选
    return [
        `https://fastly.jsdelivr.net/gh/${repoPath}`,
        `https://gcore.jsdelivr.net/gh/${repoPath}`,
        `https://testingcf.jsdelivr.net/gh/${repoPath}`,
        `https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`,
        `https://cdn.jsdelivr.net/gh/${repoPath}`,
    ];
}

// 自动更新的最短间隔：24 小时
const AUTO_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;
// 每年 10 月起开始尝试获取下一年份的调休数据（国务院通常在 10 月底至 11 月公布）
const NEXT_YEAR_FETCH_START_MONTH = 10;

export interface HolidayUpdateResult {
    success: boolean;
    count: number;
    years: number[];            // 当前生效数据（自定义 + 内置）覆盖的年份
    missingYears: number[];     // 本次应获取但未获取到的年份（通常是因为尚未公布）
    message: string;
}

interface FetchResult {
    ok: boolean;
    data?: unknown;
    error?: string;
}

export default class HolidayController {

    public readonly plugin: DustCalendarPlugin;
    private updatingPromise: Promise<HolidayUpdateResult> | null = null;

    constructor(plugin: DustCalendarPlugin) {
        this.plugin = plugin;
    }

    /**
     * 需要获取的年份：当前年份；10 月起同时获取下一年份
     */
    private getTargetYears(): number[] {
        const now = new Date();
        const currentYear = now.getFullYear();
        const years = [currentYear];
        if (now.getMonth() + 1 >= NEXT_YEAR_FETCH_START_MONTH) {
            years.push(currentYear + 1);
        }
        return years;
    }

    /**
     * 当前生效数据中是否缺少目标年份
     */
    private hasMissingTargetYear(): boolean {
        const availableYears = ChineseHolidayUtil.getYears();
        for (const year of this.getTargetYears()) {
            if (availableYears.indexOf(year) < 0) {
                return true;
            }
        }
        return false;
    }

    /**
     * 自动更新：启动时及运行期间定期检查，满足条件时从数据源拉取最新调休数据
     * 失败时静默降级到内置/缓存数据，不打扰用户
     */
    public async autoUpdateIfNeeded(): Promise<void> {
        const setting = this.plugin.database.setting;
        if (!setting.autoUpdateHolidayData) {
            return;
        }

        const lastUpdateTime = Number(setting.lastHolidayUpdateTime) || 0;
        const isExpired = Date.now() - lastUpdateTime >= AUTO_UPDATE_INTERVAL_MS;
        if (!isExpired && !this.hasMissingTargetYear()) {
            return;
        }

        const result = await this.update(false);
        if (!result.success) {
            console.debug(`[Dust Calendar] 自动更新调休数据失败：${result.message}`);
        }
    }

    /**
     * 更新调休数据
     * @param showNotice 是否通过 Notice 提示结果（手动更新时为 true，自动更新时为 false）
     */
    public async update(showNotice: boolean): Promise<HolidayUpdateResult> {
        let result: HolidayUpdateResult;
        if (this.updatingPromise) {
            // 避免自动更新与手动更新同时发起重复请求
            result = await this.updatingPromise;
        }
        else {
            this.updatingPromise = this.doUpdate().finally(() => {
                this.updatingPromise = null;
            });
            result = await this.updatingPromise;
        }

        if (showNotice) {
            new Notice(result.success ? result.message : `调休数据更新失败：${result.message}`);
        }
        return result;
    }

    /**
     * 导入用户自行粘贴/提供的调休数据（整体替换已缓存的自定义数据）
     */
    public async importData(data: unknown, showNotice: boolean): Promise<HolidayUpdateResult> {
        const normalized = ChineseHolidayUtil.normalizeHolidayData(data);
        if (!normalized) {
            const message = "数据格式无效或没有可识别的调休条目";
            if (showNotice) {
                new Notice(`调休数据导入失败：${message}`);
            }
            return {success: false, count: 0, years: ChineseHolidayUtil.getYears(), missingYears: [], message};
        }

        ChineseHolidayUtil.applyHolidayData(normalized);

        const setting = this.plugin.database.setting;
        setting.holidayData = normalized;
        setting.lastHolidayUpdateTime = Date.now();
        await this.plugin.database.saveSetting();
        this.plugin.calendarViewController.forceFlush();

        const count = Object.keys(normalized).length;
        const years = ChineseHolidayUtil.getYears();
        const message = `调休数据导入成功，共 ${count} 条（当前覆盖年份：${years.join("、")}）`;
        if (showNotice) {
            new Notice(message);
        }
        return {success: true, count: count, years: years, missingYears: [], message: message};
    }

    private async doUpdate(): Promise<HolidayUpdateResult> {
        const customUrl = (this.plugin.database.setting.holidayDataSourceUrl || "").trim();
        if (customUrl !== "") {
            return this.updateFromCustomUrl(customUrl);
        }
        return this.updateFromPublicSources();
    }

    private async fetchJson(url: string): Promise<FetchResult> {
        try {
            const response = await requestUrl({
                url: url,
                method: "GET",
                headers: {
                    "Cache-Control": "no-cache",
                },
            });
            if (response.status !== 200) {
                return {ok: false, error: `状态码 ${response.status}`};
            }
            try {
                return {ok: true, data: response.json};
            } catch (e) {
                return {ok: false, error: "返回内容不是有效的 JSON"};
            }
        } catch (e) {
            const reason = e instanceof Error ? e.message : String(e);
            return {ok: false, error: `请求出错（${reason}）`};
        }
    }

    /**
     * 从公共数据源（holiday-cn）按年份获取调休数据
     */
    private async updateFromPublicSources(): Promise<HolidayUpdateResult> {
        const targetYears = this.getTargetYears();
        const fetched: HolidayData = {};
        const fetchedYears: number[] = [];
        const missingYears: number[] = [];
        const yearErrors: string[] = [];

        for (const year of targetYears) {
            let yearData: HolidayData | null = null;
            let lastError = "";
            for (const url of getPublicHolidayDataUrls(year)) {
                const res = await this.fetchJson(url);
                if (!res.ok) {
                    lastError = res.error || "请求失败";
                    continue;
                }
                const normalized = ChineseHolidayUtil.normalizeHolidayData(res.data);
                if (!normalized) {
                    lastError = "数据格式无效";
                    continue;
                }
                yearData = normalized;
                break;
            }

            if (yearData) {
                fetchedYears.push(year);
                for (const key of Object.keys(yearData)) {
                    fetched[key] = yearData[key];
                }
            }
            else {
                missingYears.push(year);
                yearErrors.push(`${year} 年（${lastError || "无可用数据源"}）`);
            }
        }

        if (fetchedYears.length === 0) {
            return {
                success: false,
                count: 0,
                years: ChineseHolidayUtil.getYears(),
                missingYears: missingYears,
                message: `所有调休数据源均请求失败：${yearErrors.join("；")}`,
            };
        }

        return this.applyFetchedData(fetched, fetchedYears, missingYears);
    }

    /**
     * 从用户自定义的数据源 URL 获取调休数据
     */
    private async updateFromCustomUrl(url: string): Promise<HolidayUpdateResult> {
        const res = await this.fetchJson(url);
        if (!res.ok) {
            return {
                success: false,
                count: 0,
                years: ChineseHolidayUtil.getYears(),
                missingYears: [],
                message: `自定义数据源 ${url} 请求失败（${res.error}）`,
            };
        }
        const normalized = ChineseHolidayUtil.normalizeHolidayData(res.data);
        if (!normalized) {
            return {
                success: false,
                count: 0,
                years: ChineseHolidayUtil.getYears(),
                missingYears: [],
                message: `自定义数据源 ${url} 中没有有效的调休数据`,
            };
        }
        return this.applyFetchedData(normalized, this.getYearsOfData(normalized), []);
    }

    /**
     * 应用获取到的数据：按年份替换缓存中对应年份的数据，其它年份（如用户导入的未来年份）保持不变
     */
    private async applyFetchedData(fetched: HolidayData, fetchedYears: number[], missingYears: number[]): Promise<HolidayUpdateResult> {
        const merged = this.mergeWithCachedData(fetched, fetchedYears);
        ChineseHolidayUtil.applyHolidayData(merged);

        const setting = this.plugin.database.setting;
        setting.holidayData = merged;
        setting.lastHolidayUpdateTime = Date.now();
        await this.plugin.database.saveSetting();
        this.plugin.calendarViewController.forceFlush();

        const count = Object.keys(fetched).length;
        const years = ChineseHolidayUtil.getYears();
        let message = `调休数据更新成功：本次获取 ${count} 条（${fetchedYears.join("、")} 年）`;
        if (missingYears.length > 0) {
            message += `；${missingYears.join("、")} 年数据暂未获取到（可能尚未公布）`;
        }
        return {
            success: true,
            count: count,
            years: years,
            missingYears: missingYears,
            message: message,
        };
    }

    private mergeWithCachedData(fetched: HolidayData, fetchedYears: number[]): HolidayData {
        const merged: HolidayData = {};
        const cached = ChineseHolidayUtil.normalizeHolidayData(this.plugin.database.setting.holidayData);
        if (cached) {
            for (const key of Object.keys(cached)) {
                const year = Number(key.substring(0, 4));
                if (fetchedYears.indexOf(year) < 0) {
                    merged[key] = cached[key];
                }
            }
        }
        for (const key of Object.keys(fetched)) {
            merged[key] = fetched[key];
        }
        return merged;
    }

    private getYearsOfData(data: HolidayData): number[] {
        const years: number[] = [];
        for (const key of Object.keys(data)) {
            const year = Number(key.substring(0, 4));
            if (years.indexOf(year) < 0) {
                years.push(year);
            }
        }
        return years.sort((a, b) => a - b);
    }
}
