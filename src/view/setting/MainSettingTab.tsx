import {PluginSettingTab, Setting, Notice} from "obsidian";
import {createRoot, Root} from "react-dom/client";
import {FontSizeChangeMode, NoteType, TemplatePlugin} from "../../base/enum";
import DustCalendarPlugin from "../../main";
import ImmutableFontSizeSlider from "./ImmutableFontSizeSlider";
import FontSizeChangeModeSelect from "./FontSizeChangeModeSelect";
import QuarterNameModeSelect from "./QuarterNameModeSelect";
import TemplatePluginSelect from "./TemplatePluginSelect";
import NoteTemplate from "./NoteTemplate";
import NotePattern from "./NotePattern";
import DotUpperLimitSelect from "./DotUpperLimitSelect";
import TodoAnnotationModeSelect from "./TodoAnnotationModeSelect";
import WordsPerDotInput from "./WordsPerDotInput";
import {ChineseHolidayUtil} from "../../utils/ChineseHolidayUtil";


export default class MainSettingTab extends PluginSettingTab {

    private plugin: DustCalendarPlugin;
    private fontSizeChangeModeSelectRoot: Root | null;
    private immutableFontSizeSliderRoot: Root | null;
    private quarterNameModeSelectRoot: Root | null;
    private wordsPerDotInputRoot: Root | null;
    private dotUpperLimitSelectRoot: Root | null;
    private todoAnnotationModeSelectRoot: Root | null;
    private templatePluginSelectRoot: Root | null;
    private dailyNotePatternRoot: Root | null;
    private dailyNoteTemplateRoot: Root | null;
    private weeklyNotePatternRoot: Root | null;
    private weeklyNoteTemplateRoot: Root | null;
    private monthlyNotePatternRoot: Root | null;
    private monthlyNoteTemplateRoot: Root | null;
    private quarterlyNotePatternRoot: Root | null;
    private quarterlyNoteTemplateRoot: Root | null;
    private yearlyNotePatternRoot: Root | null;
    private yearlyNoteTemplateRoot: Root | null;

    constructor(plugin: DustCalendarPlugin) {
        super(plugin.app, plugin);
        this.plugin = plugin;
        this.fontSizeChangeModeSelectRoot = null;
        this.immutableFontSizeSliderRoot = null;
        this.quarterNameModeSelectRoot = null;
        this.wordsPerDotInputRoot = null;
        this.dotUpperLimitSelectRoot = null;
        this.todoAnnotationModeSelectRoot = null;
        this.templatePluginSelectRoot = null;
        this.dailyNotePatternRoot = null;
        this.dailyNoteTemplateRoot = null;
        this.weeklyNotePatternRoot = null;
        this.weeklyNoteTemplateRoot = null;
        this.monthlyNotePatternRoot = null;
        this.monthlyNoteTemplateRoot = null;
        this.quarterlyNotePatternRoot = null;
        this.quarterlyNoteTemplateRoot = null;
        this.yearlyNotePatternRoot = null;
        this.yearlyNoteTemplateRoot = null;
    }

    display(): any {
        const {containerEl} = this;
        containerEl.empty();
        this.displayShouldDisplayLunarInfoToggle();
        this.displayShouldDisplayHolidayInfo();
        this.displayHolidayDataSourceSetting(); // 新增调休数据源设置
        this.displayHolidayImportSetting();
        this.displayFontSizeChangeModeSelect();
        this.displayImmutableFontSizeSlider();
        this.displayQuarterNameModeSelect();
        this.displayWordsPerDotInput();
        this.displayDotUpperLimitSelect();
        this.displayTodoAnnotationModeSelect();
        this.displayShouldConfirmBeforeCreatingNoteToggle();
        this.displayTemplatePluginSelect();

        this.displayNoteSetting(NoteType.DAILY, "每日笔记", this.dailyNotePatternRoot, this.dailyNoteTemplateRoot);
        this.displayNoteSetting(NoteType.WEEKLY, "每周笔记", this.weeklyNotePatternRoot, this.weeklyNoteTemplateRoot);
        this.displayNoteSetting(NoteType.MONTHLY, "每月笔记", this.monthlyNotePatternRoot, this.monthlyNoteTemplateRoot);
        this.displayNoteSetting(NoteType.QUARTERLY, "季度笔记", this.quarterlyNotePatternRoot, this.quarterlyNoteTemplateRoot);
        this.displayNoteSetting(NoteType.YEARLY, "年度笔记", this.yearlyNotePatternRoot, this.yearlyNoteTemplateRoot);
    }

    async hide(): Promise<any> {
        await this.plugin.database.saveSetting();
        this.plugin.calendarViewController.forceFlush();
        // this.plugin.flushCalendarView();
        return super.hide();
    }

    private displayHolidayDataSourceSetting(): void {
        const {containerEl} = this;
        const setting = this.plugin.database.setting;

        new Setting(containerEl)
            .setName("调休数据源 URL")
            .setDesc("可选。留空时自动使用公共数据源（holiday-cn，自动获取当前年份及下一年份的国务院节假日安排，内置多个镜像地址）；填写后仅从该 URL 获取，支持本插件 JSON、数组、holiday-cn 及 timor.tech 等格式。")
            .addText(text => text
                .setPlaceholder("留空使用默认公共数据源")
                .setValue(setting.holidayDataSourceUrl)
                .onChange(async (value) => {
                    setting.holidayDataSourceUrl = value.trim();
                    await this.plugin.database.saveSetting();
                }));

        new Setting(containerEl)
            .setName("自动更新调休信息")
            .setDesc("插件启动及运行期间自动获取最新调休数据（更新成功后 24 小时内不再重复请求；每年 10 月起会继续检查下一年份数据直到获取成功），失败时继续使用内置或已缓存的数据。")
            .addToggle(toggle => {
                toggle.setValue(setting.autoUpdateHolidayData);
                toggle.onChange(async (value) => {
                    setting.autoUpdateHolidayData = value;
                    await this.plugin.database.saveSetting();
                    if (value) {
                        void this.plugin.holidayController.autoUpdateIfNeeded();
                    }
                });
            });

        const years = ChineseHolidayUtil.getYears();
        const lastUpdateTime = setting.lastHolidayUpdateTime;
        const statusText = `当前数据覆盖年份：${years.length > 0 ? years.join("、") : "无"}；最近更新：${lastUpdateTime > 0 ? new Date(lastUpdateTime).toLocaleString() : "从未（使用内置数据）"}。`;

        new Setting(containerEl)
            .setName("更新调休信息")
            .setDesc(`从数据源更新调休数据。${statusText}`)
            .addButton(button => button
                .setButtonText("立即更新")
                .onClick(async () => {
                    new Notice("开始更新调休数据...");
                    const result = await this.plugin.holidayController.update(true);
                    if (result.success) {
                        this.display();
                    }
                }));
    }

    private displayHolidayImportSetting(): void {
        const {containerEl} = this;
        let importText = "";

        new Setting(containerEl)
            .setName("手动导入调休数据")
            .setDesc("如果网络无法访问公共数据源，可粘贴 JSON 数据（支持本插件格式、holiday-cn 的 days 格式、数组格式、timor.tech 格式等）并点击导入，导入后立即生效并缓存到本地。")
            .addTextArea(textArea => {
                textArea.inputEl.rows = 4;
                textArea.inputEl.style.width = "100%";
                textArea.setPlaceholder('{"2027-01-01": {"isWork": false, "name": "元旦"}}');
                textArea.onChange(value => {
                    importText = value;
                });
            })
            .addButton(button => button
                .setButtonText("导入")
                .onClick(async () => {
                    if (importText.trim() === "") {
                        new Notice("请先粘贴调休数据 JSON");
                        return;
                    }
                    let parsed: unknown;
                    try {
                        parsed = JSON.parse(importText);
                    } catch (e) {
                        new Notice("导入失败：JSON 解析错误，请检查数据格式");
                        return;
                    }
                    const result = await this.plugin.holidayController.importData(parsed, true);
                    if (result.success) {
                        this.display();
                    }
                }));
    }

    private displayFontSizeChangeModeSelect(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.fontSizeChangeModeSelectRoot = createRoot(settingComponent.settingEl);
        this.fontSizeChangeModeSelectRoot.render(
            <FontSizeChangeModeSelect plugin={this.plugin}/>
        );
    }

    private displayShouldDisplayLunarInfoToggle(): void {
        const {containerEl} = this;
        let element = new Setting(containerEl);
        element.setName("是否显示农历信息").setDesc("关闭后不再显示农历月份、日期、节气、节日。");
        element.addToggle(toggle => {
            toggle.setValue(this.plugin.calendarViewController.getShouldDisplayLunarInfo());
            toggle.onChange(async (value) => {
                this.plugin.calendarViewController.setShouldDisplayLunarInfo(value);
            });
        });
    }

    private displayShouldDisplayHolidayInfo(): void {
        const {containerEl} = this;
        let noteOptionElement = new Setting(containerEl);
        noteOptionElement.setName("是否显示调休信息").setDesc("关闭后不再显示调休信息。");
        noteOptionElement.addToggle(toggle => {
            toggle.setValue(this.plugin.calendarViewController.getShouldDisplayHolidayInfo());
            toggle.onChange(async (value) => {
                this.plugin.calendarViewController.setShouldDisplayHolidayInfo(value);
            });
        });
    }

    private displayImmutableFontSizeSlider(): void {

        if (this.plugin.database.setting.fontSizeChangeMode !== FontSizeChangeMode.IMMUTABLE) {
            return;
        }

        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.immutableFontSizeSliderRoot = createRoot(settingComponent.settingEl);
        this.immutableFontSizeSliderRoot.render(
            <ImmutableFontSizeSlider plugin={this.plugin}/>
        );
    }

    private displayQuarterNameModeSelect(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.quarterNameModeSelectRoot = createRoot(settingComponent.settingEl);
        this.quarterNameModeSelectRoot.render(
            <QuarterNameModeSelect plugin={this.plugin}/>
        );
    }

    private displayWordsPerDotInput(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.wordsPerDotInputRoot = createRoot(settingComponent.settingEl);
        this.wordsPerDotInputRoot.render(
            <WordsPerDotInput plugin={this.plugin}/>
        );
    }

    private displayDotUpperLimitSelect(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.dotUpperLimitSelectRoot = createRoot(settingComponent.settingEl);
        this.dotUpperLimitSelectRoot.render(
            <DotUpperLimitSelect plugin={this.plugin}/>
        );
    }

    private displayTodoAnnotationModeSelect(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.todoAnnotationModeSelectRoot = createRoot(settingComponent.settingEl);
        this.todoAnnotationModeSelectRoot.render(
            <TodoAnnotationModeSelect plugin={this.plugin}/>
        );
    }

    private displayShouldConfirmBeforeCreatingNoteToggle(): void {
        const {containerEl} = this;
        let element = new Setting(containerEl);
        element.setName("创建新笔记之前是否需要确认").setDesc("关闭后不再弹窗提示创建新笔记的信息。");
        element.addToggle(toggle => {
            toggle.setValue(this.plugin.noteController.getShouldConfirmBeforeCreatingNote());
            toggle.onChange(async (value) => {
                this.plugin.noteController.setShouldConfirmBeforeCreatingNote(value);
            });
        });
    }

    private displayTemplatePluginSelect(): void {
        const {containerEl} = this;
        let settingComponent = new Setting(containerEl);
        this.templatePluginSelectRoot = createRoot(settingComponent.settingEl);
        this.templatePluginSelectRoot.render(
            <TemplatePluginSelect plugin={this.plugin}/>
        );
    }

    private displayNoteSetting(noteType: NoteType, title: string, notePatternRoot: Root | null, noteTemplateRoot: Root | null): void {
        const {containerEl} = this;

        const noteOption = this.plugin.noteController.getNoteOption(noteType);

        let noteOptionElement = new Setting(containerEl);
        noteOptionElement.setName(title).setHeading();
        noteOptionElement.addToggle(toggle => {
            toggle.setValue(noteOption);
            toggle.onChange(async (value) => {
                this.plugin.noteController.setNoteOption(noteType, value);
                this.display();
            });
        });

        if (!noteOption) {
            return;
        }

        let notePatternElement = new Setting(containerEl);
        notePatternElement.settingEl.empty();
        notePatternRoot = createRoot(notePatternElement.settingEl);
        notePatternRoot.render(
            <NotePattern plugin={this.plugin} noteType={noteType}/>
        );

        let noteFolderElement = new Setting(containerEl);
        noteFolderElement.setName("日历读取文件夹").setDesc("仅用于在日历中查找已有笔记，支持子文件夹。留空表示与创建路径一致。");
        noteFolderElement.addText(text => {
            text.setValue(this.plugin.noteController.getNoteSearchFolder(noteType));
            text.onChange(async (value) => {
                this.plugin.noteController.setNoteSearchFolder(noteType, value);
            });
        });

        // 是否选择了模板插件
        if (this.plugin.templateController.getTemplatePlugin() === TemplatePlugin.NONE) {
            return;
        }

        // 指定的模板插件是否启用
        if (!this.plugin.templateController.isTemplatePluginEnable()) {
            return;
        }

        let noteTemplateElement = new Setting(containerEl);
        noteTemplateElement.settingEl.empty();
        noteTemplateRoot = createRoot(noteTemplateElement.settingEl);
        noteTemplateRoot.render(
            <NoteTemplate plugin={this.plugin} noteType={noteType}/>
        );
    }
}
