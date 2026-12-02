import { i18n } from "../../utils/i18n";

export type StandaloneIRSettingsTabId =
	| "basic"
	| "core-scheduling"
	| "advanced"
	| "license"
	| "about";

export type StandaloneIRSettingsSearchEntry = {
	tab: StandaloneIRSettingsTabId;
	nameKey: string;
	descKey?: string;
	aliases?: string[];
};

const SEARCH_ENTRIES: readonly StandaloneIRSettingsSearchEntry[] = [
	{
		tab: "basic",
		nameKey: "irSettings.standalone.tabs.basic",
		aliases: ["basic", "general", "通用"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.generalPrefs.title",
		descKey: "irSettings.standalone.generalPrefs.description",
		aliases: ["preferences", "界面偏好"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.language.title",
		descKey: "irSettings.standalone.language.description",
		aliases: ["language", "locale", "i18n"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.premiumPreview.title",
		descKey: "irSettings.standalone.premiumPreview.description",
		aliases: ["premium", "preview"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.dataFolders.title",
		descKey: "irSettings.standalone.dataFolders.description",
		aliases: ["data folder", "storage", "paths"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.dataFolders.saveFolderName",
		descKey: "irSettings.standalone.dataFolders.saveFolderDesc",
		aliases: ["plugin data", "weave Incremental reading"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.standalone.dataFolders.readingPointFolderName",
		descKey: "irSettings.standalone.dataFolders.readingPointFolderDesc",
		aliases: ["reading point folder", "markdown folder"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.autoSubscribeTitle",
		aliases: ["folder subscription", "clipping folder", "订阅"],
	},
	{
		tab: "basic",
		nameKey: "irSettings.markdownBlockFocusModeTitle",
		descKey: "irSettings.markdownBlockFocusModeDesc",
		aliases: [
			"focus mode",
			"markdown focus",
			"block focus",
			"聚焦模式",
			"专注模式",
			"markdown focused reading",
			"阅读体验",
			"聚焦阅读",
		],
	},
	{
		tab: "basic",
		nameKey: "irParagraphWorkbench.openMarkdownBlockPointsInWorkbenchLabel",
		descKey: "irParagraphWorkbench.openMarkdownBlockPointsInWorkbenchDesc",
		aliases: [
			"paragraph workbench",
			"materials list",
			"block id",
			"段落工作台",
			"材料列表",
			"块ID",
			"阅读偏好",
		],
	},
	{
		tab: "basic",
		nameKey: "irSettings.readingTargetTitle",
		aliases: [
			"reading point defaults",
			"new reading point",
			"inbox",
			"note-backed",
			"新增阅读点",
			"收件箱专题",
		],
	},
	{
		tab: "basic",
		nameKey: "irParagraphWorkbench.roamSettingsTitle",
		descKey: "irParagraphWorkbench.roamSettingsDesc",
		aliases: [
			"random roam",
			"paragraph roam",
			"exclude folders",
			"include folders",
			"随机漫游",
			"排除文件夹",
			"包含文件夹",
			"段落漫游",
		],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.standalone.tabs.coreScheduling",
		aliases: ["scheduling", "schedule", "调度"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.scheduleTitle",
		aliases: ["core scheduling", "daily cap", "调度参数", "时间预算", "阅读点上限"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.timeBudgetLabel",
		aliases: ["daily time budget", "每日时间预算"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.dailyReadingPointCapLabel",
		aliases: ["daily reading point cap", "每日阅读点上限"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.learnAheadLabel",
		aliases: ["learn ahead", "提前阅读窗口"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.strategyTitle",
		aliases: [
			"load deferral",
			"overload buffer",
			"horizon smoothing",
			"负载顺延",
			"超载缓冲",
			"跨日平滑",
		],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.interleaveTitle",
		aliases: ["interleaving", "交错学习"],
	},
	{
		tab: "core-scheduling",
		nameKey: "irSettings.loadTuningTitle",
		aliases: [
			"aging",
			"postpone",
			"half-life",
			"沉底",
			"后推",
			"半衰期",
			"负荷回拉",
		],
	},
	{
		tab: "advanced",
		nameKey: "irSettings.standalone.tabs.advanced",
		aliases: ["tags", "tag groups", "标签", "标签组"],
	},
	{
		tab: "advanced",
		nameKey: "irSettings.advancedTitle",
		aliases: ["tag groups", "标签组"],
	},
	{
		tab: "advanced",
		nameKey: "irSettings.tagSourceMarkdownYamlKeyLabel",
		descKey: "irSettings.tagSourceMarkdownYamlKeyDesc",
		aliases: ["tag sync", "yaml tags", "weave_tags", "tags", "标签同步"],
	},
	{
		tab: "license",
		nameKey: "irSettings.standalone.tabs.license",
		aliases: ["license", "activation", "premium", "授权", "激活"],
	},
	{
		tab: "about",
		nameKey: "irSettings.standalone.tabs.about",
		aliases: ["about", "version", "website", "官网"],
	},
];

const TAB_ORDER: readonly StandaloneIRSettingsTabId[] = [
	"basic",
	"core-scheduling",
	"advanced",
	"license",
	"about",
];

function resolveLabel(key: string): string {
	const translated = i18n.t(key);
	if (translated && translated !== key) {
		return translated;
	}
	const leaf = key.split(".").pop();
	return leaf || key;
}

/** Flat aliases for the single Obsidian 1.13+ settings-search host entry. */
export function buildStandaloneIRSettingsSearchAliases(
	extra: string[] = [],
): string[] {
	const aliases = new Set<string>([
		"incremental reading",
		"IR",
		"scheduling",
		"tag groups",
		"reading points",
		"topics",
		"calendar",
		...extra,
	]);

	for (const entry of SEARCH_ENTRIES) {
		aliases.add(resolveLabel(entry.nameKey));
		if (entry.descKey) {
			aliases.add(resolveLabel(entry.descKey));
		}
		for (const alias of entry.aliases || []) {
			aliases.add(alias);
		}
	}

	return [...aliases].filter(Boolean);
}

export function listStandaloneIRSettingsSearchEntries(): StandaloneIRSettingsSearchEntry[] {
	return SEARCH_ENTRIES.map((entry) => ({ ...entry }));
}

export type StandaloneIRSettingsTabSearchGroup = {
	tab: StandaloneIRSettingsTabId;
	name: string;
	desc?: string;
	aliases: string[];
};

/** One searchable group per settings tab for Obsidian 1.13+ jump-to-tab. */
export function listStandaloneIRSettingsTabSearchGroups(): StandaloneIRSettingsTabSearchGroup[] {
	const byTab = new Map<
		StandaloneIRSettingsTabId,
		{ name?: string; desc?: string; aliases: Set<string> }
	>();

	for (const tab of TAB_ORDER) {
		byTab.set(tab, { aliases: new Set<string>() });
	}

	for (const entry of SEARCH_ENTRIES) {
		const bucket = byTab.get(entry.tab);
		if (!bucket) {
			continue;
		}
		const name = resolveLabel(entry.nameKey);
		bucket.aliases.add(name);
		if (entry.descKey) {
			bucket.aliases.add(resolveLabel(entry.descKey));
		}
		for (const alias of entry.aliases || []) {
			bucket.aliases.add(alias);
		}
		if (!bucket.name) {
			bucket.name = name;
		}
	}

	const tabNameKeys: Record<StandaloneIRSettingsTabId, string> = {
		basic: "irSettings.standalone.tabs.basic",
		"core-scheduling": "irSettings.standalone.tabs.coreScheduling",
		advanced: "irSettings.standalone.tabs.advanced",
		license: "irSettings.standalone.tabs.license",
		about: "irSettings.standalone.tabs.about",
	};

	return TAB_ORDER.map((tab) => {
		const bucket = byTab.get(tab)!;
		const tabLabel = resolveLabel(tabNameKeys[tab]);
		bucket.aliases.add(tabLabel);
		return {
			tab,
			name: tabLabel,
			desc: bucket.name && bucket.name !== tabLabel ? bucket.name : undefined,
			aliases: [...bucket.aliases].filter(Boolean),
		};
	});
}

export function resolveStandaloneIRSettingsTabId(
	value: unknown,
): StandaloneIRSettingsTabId | null {
	if (typeof value !== "string") {
		return null;
	}
	switch (value.trim()) {
		case "basic":
		case "core-scheduling":
		case "advanced":
		case "license":
		case "about":
			return value.trim() as StandaloneIRSettingsTabId;
		default:
			return null;
	}
}

export const STANDALONE_IR_SETTINGS_NAVIGATE_EVENT =
	"WeaveIncrementalReading:navigate-settings";
