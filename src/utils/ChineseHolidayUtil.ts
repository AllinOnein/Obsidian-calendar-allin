import {DateTime} from "luxon";

export interface HolidayInfo {
    isWork: boolean; // true: 补班, false: 放假
    name: string;
}

// 规范化后的调休数据：key 为 YYYY-MM-DD
export type HolidayData = { [date: string]: HolidayInfo };

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateKey(key: string): boolean {
    if (!DATE_KEY_PATTERN.test(key)) {
        return false;
    }
    const parts = key.split("-");
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// 将单个条目规范化为 HolidayInfo，兼容 isWork 和 timor.tech 的 holiday 字段
function normalizeHolidayInfo(raw: any): HolidayInfo | null {
    if (!raw || typeof raw !== "object") {
        return null;
    }
    let isWork: boolean | null = null;
    if (typeof raw.isWork === "boolean") {
        isWork = raw.isWork;
    }
    else if (typeof raw.isOffDay === "boolean") {
        // holiday-cn 格式：isOffDay=true 表示放假，isOffDay=false 表示补班
        isWork = !raw.isOffDay;
    }
    else if (typeof raw.holiday === "boolean") {
        // timor.tech 格式：holiday=true 表示放假，holiday=false 表示补班
        isWork = !raw.holiday;
    }
    if (isWork === null) {
        return null;
    }
    const name = typeof raw.name === "string" && raw.name.trim() !== ""
        ? raw.name.trim()
        : (isWork ? "补班" : "放假");
    return {isWork, name};
}

function parseEntries(source: { [key: string]: any }, result: HolidayData): void {
    for (const key of Object.keys(source)) {
        const raw = source[key];
        let dateKey: string | null = null;
        if (isValidDateKey(key)) {
            dateKey = key;
        }
        else if (raw && typeof raw === "object" && typeof raw.date === "string" && isValidDateKey(raw.date)) {
            // 兼容 key 为 MM-DD、实际日期在 date 字段中的格式
            dateKey = raw.date;
        }
        if (!dateKey) {
            continue;
        }
        const info = normalizeHolidayInfo(raw);
        if (!info) {
            continue;
        }
        result[dateKey] = info;
    }
}

function parseArrayEntries(items: any[], result: HolidayData): void {
    for (const item of items) {
        if (!item || typeof item !== "object") {
            continue;
        }
        const raw = item as any;
        const dateKey = typeof raw.date === "string" ? raw.date : (typeof raw.day === "string" ? raw.day : null);
        if (!dateKey || !isValidDateKey(dateKey)) {
            continue;
        }
        const info = normalizeHolidayInfo(raw);
        if (!info) {
            continue;
        }
        result[dateKey] = info;
    }
}

export class ChineseHolidayUtil {
    // 内置调休数据（离线兜底），随版本更新
    private static readonly builtinHolidayMap: Map<string, HolidayInfo> = new Map([
        // 2025年
        // 元旦
        ["2025-01-01", {isWork: false, name: "元旦"}],
        // 春节
        ["2025-01-26", {isWork: true, name: "春节补班"}],
        ["2025-01-28", {isWork: false, name: "春节"}],
        ["2025-01-29", {isWork: false, name: "春节"}],
        ["2025-01-30", {isWork: false, name: "春节"}],
        ["2025-01-31", {isWork: false, name: "春节"}],
        ["2025-02-01", {isWork: false, name: "春节"}],
        ["2025-02-02", {isWork: false, name: "春节"}],
        ["2025-02-03", {isWork: false, name: "春节"}],
        ["2025-02-04", {isWork: false, name: "春节"}],
        ["2025-02-08", {isWork: true, name: "春节补班"}],
        // 清明节
        ["2025-04-04", {isWork: false, name: "清明"}],
        ["2025-04-05", {isWork: false, name: "清明"}],
        ["2025-04-06", {isWork: false, name: "清明"}],
        // 劳动节
        ["2025-04-27", {isWork: true, name: "劳动节补班"}],
        ["2025-05-01", {isWork: false, name: "劳动节"}],
        ["2025-05-02", {isWork: false, name: "劳动节"}],
        ["2025-05-03", {isWork: false, name: "劳动节"}],
        ["2025-05-04", {isWork: false, name: "劳动节"}],
        ["2025-05-05", {isWork: false, name: "劳动节"}],
        // 端午节
        ["2025-05-31", {isWork: false, name: "端午"}],
        ["2025-06-01", {isWork: false, name: "端午"}],
        ["2025-06-02", {isWork: false, name: "端午"}],
        // 国庆节、中秋节
        ["2025-09-28", {isWork: true, name: "国庆补班"}],
        ["2025-10-01", {isWork: false, name: "国庆"}],
        ["2025-10-02", {isWork: false, name: "国庆"}],
        ["2025-10-03", {isWork: false, name: "国庆"}],
        ["2025-10-04", {isWork: false, name: "国庆"}],
        ["2025-10-05", {isWork: false, name: "国庆"}],
        ["2025-10-06", {isWork: false, name: "国庆"}],
        ["2025-10-07", {isWork: false, name: "国庆"}],
        ["2025-10-08", {isWork: false, name: "国庆"}],
        ["2025-10-11", {isWork: true, name: "国庆补班"}],

        // 2026年
        // 元旦
        ["2026-01-01", {isWork: false, name: "元旦"}],
        ["2026-01-02", {isWork: false, name: "元旦"}],
        ["2026-01-03", {isWork: false, name: "元旦"}],
        ["2026-01-04", {isWork: true, name: "元旦补班"}],
        // 春节
        ["2026-02-14", {isWork: true, name: "春节补班"}],
        ["2026-02-15", {isWork: false, name: "春节"}],
        ["2026-02-16", {isWork: false, name: "春节"}],
        ["2026-02-17", {isWork: false, name: "春节"}],
        ["2026-02-18", {isWork: false, name: "春节"}],
        ["2026-02-19", {isWork: false, name: "春节"}],
        ["2026-02-20", {isWork: false, name: "春节"}],
        ["2026-02-21", {isWork: false, name: "春节"}],
        ["2026-02-22", {isWork: false, name: "春节"}],
        ["2026-02-23", {isWork: false, name: "春节"}],
        ["2026-02-28", {isWork: true, name: "春节补班"}],
        // 清明节
        ["2026-04-04", {isWork: false, name: "清明"}],
        ["2026-04-05", {isWork: false, name: "清明"}],
        ["2026-04-06", {isWork: false, name: "清明"}],
        // 劳动节
        ["2026-05-01", {isWork: false, name: "劳动节"}],
        ["2026-05-02", {isWork: false, name: "劳动节"}],
        ["2026-05-03", {isWork: false, name: "劳动节"}],
        ["2026-05-04", {isWork: false, name: "劳动节"}],
        ["2026-05-05", {isWork: false, name: "劳动节"}],
        ["2026-05-09", {isWork: true, name: "劳动节补班"}],
        // 端午节
        ["2026-06-19", {isWork: false, name: "端午"}],
        ["2026-06-20", {isWork: false, name: "端午"}],
        ["2026-06-21", {isWork: false, name: "端午"}],
        // 中秋节
        ["2026-09-25", {isWork: false, name: "中秋"}],
        ["2026-09-26", {isWork: false, name: "中秋"}],
        ["2026-09-27", {isWork: false, name: "中秋"}],
        // 国庆节
        ["2026-09-20", {isWork: true, name: "国庆补班"}],
        ["2026-10-01", {isWork: false, name: "国庆"}],
        ["2026-10-02", {isWork: false, name: "国庆"}],
        ["2026-10-03", {isWork: false, name: "国庆"}],
        ["2026-10-04", {isWork: false, name: "国庆"}],
        ["2026-10-05", {isWork: false, name: "国庆"}],
        ["2026-10-06", {isWork: false, name: "国庆"}],
        ["2026-10-07", {isWork: false, name: "国庆"}],
        ["2026-10-10", {isWork: true, name: "国庆补班"}],

        // 2027年（国务院办公厅关于2027年部分节假日安排的通知，国办发明电〔2026〕10号）
        // 元旦
        ["2027-01-01", {isWork: false, name: "元旦"}],
        ["2027-01-02", {isWork: false, name: "元旦"}],
        ["2027-01-03", {isWork: false, name: "元旦"}],
        // 春节
        ["2027-01-31", {isWork: true, name: "春节补班"}],
        ["2027-02-05", {isWork: false, name: "春节"}],
        ["2027-02-06", {isWork: false, name: "春节"}],
        ["2027-02-07", {isWork: false, name: "春节"}],
        ["2027-02-08", {isWork: false, name: "春节"}],
        ["2027-02-09", {isWork: false, name: "春节"}],
        ["2027-02-10", {isWork: false, name: "春节"}],
        ["2027-02-11", {isWork: false, name: "春节"}],
        ["2027-02-12", {isWork: false, name: "春节"}],
        ["2027-02-13", {isWork: false, name: "春节"}],
        ["2027-02-14", {isWork: true, name: "春节补班"}],
        // 清明节
        ["2027-04-03", {isWork: false, name: "清明"}],
        ["2027-04-04", {isWork: false, name: "清明"}],
        ["2027-04-05", {isWork: false, name: "清明"}],
        // 劳动节
        ["2027-05-01", {isWork: false, name: "劳动节"}],
        ["2027-05-02", {isWork: false, name: "劳动节"}],
        ["2027-05-03", {isWork: false, name: "劳动节"}],
        ["2027-05-04", {isWork: false, name: "劳动节"}],
        ["2027-05-05", {isWork: false, name: "劳动节"}],
        ["2027-05-08", {isWork: true, name: "劳动节补班"}],
        // 端午节
        ["2027-06-09", {isWork: false, name: "端午"}],
        // 中秋节
        ["2027-09-15", {isWork: false, name: "中秋"}],
        // 国庆节
        ["2027-09-26", {isWork: true, name: "国庆补班"}],
        ["2027-10-01", {isWork: false, name: "国庆"}],
        ["2027-10-02", {isWork: false, name: "国庆"}],
        ["2027-10-03", {isWork: false, name: "国庆"}],
        ["2027-10-04", {isWork: false, name: "国庆"}],
        ["2027-10-05", {isWork: false, name: "国庆"}],
        ["2027-10-06", {isWork: false, name: "国庆"}],
        ["2027-10-07", {isWork: false, name: "国庆"}],
        ["2027-10-09", {isWork: true, name: "国庆补班"}],
    ]);

    // 自定义/远程调休数据，优先级高于内置数据
    private static customHolidayMap: Map<string, HolidayInfo> = new Map();

    public static getHoliday(year: number, month: number, day: number): HolidayInfo | null {
        // 格式化日期 key
        const key = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        return this.customHolidayMap.get(key) || this.builtinHolidayMap.get(key) || null;
    }

    /**
     * 解析并规范化任意来源的调休数据，支持以下格式：
     * 1. 本插件格式：{"2027-01-01": {"isWork": false, "name": "元旦"}}
     * 2. 数组格式：[{"date": "2027-01-01", "isWork": false, "name": "元旦"}]
     * 3. holiday-cn 格式：{"year": 2027, "days": [{"name": "元旦", "date": "2027-01-01", "isOffDay": true}]}
     * 4. timor.tech 格式：{"holiday": {"01-01": {"holiday": true, "date": "2027-01-01", "name": "元旦"}}}
     * 5. 包装格式：{"holidays": {...}} 或 {"data": {...}} / {"data": [...]}
     * 无法解析或没有有效条目时返回 null
     */
    public static normalizeHolidayData(data: unknown): HolidayData | null {
        const result: HolidayData = {};

        if (Array.isArray(data)) {
            parseArrayEntries(data, result);
        }
        else if (data && typeof data === "object") {
            const obj = data as { [key: string]: any };
            if (obj.holiday && typeof obj.holiday === "object" && !Array.isArray(obj.holiday)) {
                parseEntries(obj.holiday, result);
            }
            else if (Array.isArray(obj.days)) {
                parseArrayEntries(obj.days, result);
            }
            else if (obj.holidays && typeof obj.holidays === "object" && !Array.isArray(obj.holidays)) {
                parseEntries(obj.holidays, result);
            }
            else if (Array.isArray(obj.data)) {
                parseArrayEntries(obj.data, result);
            }
            else if (obj.data && typeof obj.data === "object") {
                parseEntries(obj.data, result);
            }
            else {
                parseEntries(obj, result);
            }
        }

        return Object.keys(result).length > 0 ? result : null;
    }

    /**
     * 应用已规范化的调休数据（整体替换自定义数据，避免旧数据残留）
     */
    public static applyHolidayData(data: HolidayData): void {
        const newMap: Map<string, HolidayInfo> = new Map();
        for (const key of Object.keys(data)) {
            if (isValidDateKey(key)) {
                newMap.set(key, {isWork: data[key].isWork, name: data[key].name});
            }
        }
        this.customHolidayMap = newMap;
    }

    /**
     * 解析并应用调休数据，返回生效的条目数量；数据无效时返回 0 且不影响已有数据
     */
    public static setHolidayData(data: unknown): number {
        const normalized = this.normalizeHolidayData(data);
        if (!normalized) {
            return 0;
        }
        this.applyHolidayData(normalized);
        return this.customHolidayMap.size;
    }

    /**
     * 清除自定义调休数据，恢复使用内置数据
     */
    public static clearHolidayData(): void {
        this.customHolidayMap = new Map();
    }

    /**
     * 当前生效数据（自定义 + 内置）覆盖的所有年份，升序排列
     */
    public static getYears(): number[] {
        const years: Set<number> = new Set();
        this.customHolidayMap.forEach((_, key) => years.add(Number(key.substring(0, 4))));
        this.builtinHolidayMap.forEach((_, key) => years.add(Number(key.substring(0, 4))));
        return Array.from(years).sort((a, b) => a - b);
    }
}
