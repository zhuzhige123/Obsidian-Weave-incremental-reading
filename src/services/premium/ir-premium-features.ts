/**
 * Premium feature IDs for the standalone incremental-reading plugin.
 * User-facing names/descriptions are resolved via i18n (`ir.premium.*` in incremental-reading.ts).
 */
export const IR_PREMIUM_FEATURES = {
	INCREMENTAL_READING: "incremental-reading",
	IMPORT_EXTERNAL_READING_POINTS: "import-external-reading-points",
	ASSOCIATED_NOTES: "associated-notes",
	TAG_GROUPS: "tag-groups",
	SCHEDULING_STRATEGY_SETTINGS: "scheduling-strategy-settings",
	INTERLEAVE_LEARNING_SETTINGS: "interleave-learning-settings",
	FOLDER_SUBSCRIPTION: "folder-subscription",
	READING_TIMER: "reading-timer",
	PARAGRAPH_WORKBENCH: "paragraph-workbench",
	PARAGRAPH_ROAM_SETTINGS: "paragraph-roam-settings",
	/** Charts beyond the free activity-trend tab (quantity / timing / difficulty / forecast). */
	ANALYTICS_VIEW: "analytics-view",
	/** Sibling chain expand + continue-reading suggestions. */
	CONTINUOUS_READING: "continuous-reading",
	/** Multi-select batch actions on reading points. */
	BATCH_OPERATIONS: "batch-operations",
	/** Calendar list refinements: scheduling preview, type badges, hide today's completed. */
	CALENDAR_LIST_OPTIONS: "calendar-list-options",
} as const;

export type IRPremiumFeatureId =
	typeof IR_PREMIUM_FEATURES[keyof typeof IR_PREMIUM_FEATURES];

export const IR_FEATURE_METADATA: Record<
	IRPremiumFeatureId,
	{ name: string; description: string; icon?: string }
> = {
	[IR_PREMIUM_FEATURES.INCREMENTAL_READING]: {
		name: "Incremental reading",
		description: "Incremental reading workflow",
		icon: "book-reader",
	},
	[IR_PREMIUM_FEATURES.IMPORT_EXTERNAL_READING_POINTS]: {
		name: "Import PDF/EPUB reading points",
		description: "Import chapter reading points from PDF and EPUB",
		icon: "file-plus-2",
	},
	[IR_PREMIUM_FEATURES.ASSOCIATED_NOTES]: {
		name: "Linked notes",
		description: "Link, create, and manage notes for reading points",
		icon: "link",
	},
	[IR_PREMIUM_FEATURES.TAG_GROUPS]: {
		name: "Tag groups",
		description: "Enable tag-group policies and management",
		icon: "tags",
	},
	[IR_PREMIUM_FEATURES.SCHEDULING_STRATEGY_SETTINGS]: {
		name: "Load & deferral",
		description:
			"Tune load defer, horizon smoothing, overload buffer, and appearance caps",
		icon: "calendar-cog",
	},
	[IR_PREMIUM_FEATURES.INTERLEAVE_LEARNING_SETTINGS]: {
		name: "Interleaved learning",
		description: "Configure interleaving and same-topic consecutive limits",
		icon: "shuffle",
	},
	[IR_PREMIUM_FEATURES.FOLDER_SUBSCRIPTION]: {
		name: "Folder subscription",
		description: "Automatically scan and sync Markdown in subscribed folders",
		icon: "folder-sync",
	},
	[IR_PREMIUM_FEATURES.READING_TIMER]: {
		name: "Reading timer",
		description: "Track reading sessions and cumulative duration",
		icon: "timer",
	},
	[IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH]: {
		name: "Paragraph reading workbench",
		description:
			"Phase-2 paragraph reading workbench for focused segment reading and scheduling",
		icon: "book-open-check",
	},
	[IR_PREMIUM_FEATURES.PARAGRAPH_ROAM_SETTINGS]: {
		name: "Paragraph random-roam scope",
		description:
			"Configure include/exclude folders for paragraph workbench random roam",
		icon: "folder-tree",
	},
	[IR_PREMIUM_FEATURES.ANALYTICS_VIEW]: {
		name: "Advanced analytics charts",
		description:
			"Quantity, timing, priority matrix, and future-load charts beyond activity trend",
		icon: "bar-chart-2",
	},
	[IR_PREMIUM_FEATURES.CONTINUOUS_READING]: {
		name: "Continuous reading",
		description:
			"Expand sibling reading chains and get continue-reading suggestions",
		icon: "list-tree",
	},
	[IR_PREMIUM_FEATURES.BATCH_OPERATIONS]: {
		name: "Batch operations",
		description: "Multi-select reading points for batch schedule and lifecycle actions",
		icon: "copy-check",
	},
	[IR_PREMIUM_FEATURES.CALENDAR_LIST_OPTIONS]: {
		name: "Calendar list options",
		description:
			"Realtime scheduling preview, reading-point type labels, and hide today's completed items",
		icon: "sliders-horizontal",
	},
};

export const IR_PREMIUM_ONLY_FEATURE_IDS = new Set<string>([
	IR_PREMIUM_FEATURES.IMPORT_EXTERNAL_READING_POINTS,
	IR_PREMIUM_FEATURES.ASSOCIATED_NOTES,
	IR_PREMIUM_FEATURES.TAG_GROUPS,
	IR_PREMIUM_FEATURES.SCHEDULING_STRATEGY_SETTINGS,
	IR_PREMIUM_FEATURES.INTERLEAVE_LEARNING_SETTINGS,
	IR_PREMIUM_FEATURES.FOLDER_SUBSCRIPTION,
	IR_PREMIUM_FEATURES.READING_TIMER,
	IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
	IR_PREMIUM_FEATURES.PARAGRAPH_ROAM_SETTINGS,
	IR_PREMIUM_FEATURES.ANALYTICS_VIEW,
	IR_PREMIUM_FEATURES.CONTINUOUS_READING,
	IR_PREMIUM_FEATURES.BATCH_OPERATIONS,
	IR_PREMIUM_FEATURES.CALENDAR_LIST_OPTIONS,
]);

export const IR_PREMIUM_BENEFIT_FEATURE_ORDER = [
	IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
	IR_PREMIUM_FEATURES.PARAGRAPH_ROAM_SETTINGS,
	IR_PREMIUM_FEATURES.IMPORT_EXTERNAL_READING_POINTS,
	IR_PREMIUM_FEATURES.SCHEDULING_STRATEGY_SETTINGS,
	IR_PREMIUM_FEATURES.INTERLEAVE_LEARNING_SETTINGS,
	IR_PREMIUM_FEATURES.FOLDER_SUBSCRIPTION,
	IR_PREMIUM_FEATURES.TAG_GROUPS,
	IR_PREMIUM_FEATURES.ANALYTICS_VIEW,
	IR_PREMIUM_FEATURES.READING_TIMER,
	IR_PREMIUM_FEATURES.ASSOCIATED_NOTES,
	IR_PREMIUM_FEATURES.CONTINUOUS_READING,
	IR_PREMIUM_FEATURES.BATCH_OPERATIONS,
	IR_PREMIUM_FEATURES.CALENDAR_LIST_OPTIONS,
] as const;
