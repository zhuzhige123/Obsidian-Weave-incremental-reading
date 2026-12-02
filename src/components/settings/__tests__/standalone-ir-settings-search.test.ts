import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../utils/i18n", () => ({
	i18n: {
		t: (key: string) => {
			const labels: Record<string, string> = {
				"irSettings.standalone.tabs.basic": "General",
				"irSettings.standalone.language.title": "Plugin language",
				"irSettings.standalone.language.description": "UI language",
				"irSettings.scheduleTitle": "Scheduling parameters",
				"irSettings.loadTuningTitle": "Load resurfacing & defer",
				"irSettings.advancedTitle": "Tag groups",
				"irSettings.tagSourceMarkdownYamlKeyLabel": "Markdown tags YAML key",
				"irSettings.tagSourceMarkdownYamlKeyDesc": "Which YAML key stores tags",
				"irSettings.standalone.tabs.license": "License",
				"irSettings.standalone.tabs.about": "About",
			};
			return labels[key] || key;
		},
	},
}));

describe("standalone-ir-settings-search", () => {
	beforeEach(() => {
		vi.resetModules();
	});

	it("builds searchable aliases from localized labels and english fallbacks", async () => {
		const {
			buildStandaloneIRSettingsSearchAliases,
			listStandaloneIRSettingsSearchEntries,
		} = await import("../standalone-ir-settings-search");

		const aliases = buildStandaloneIRSettingsSearchAliases(["extra-alias"]);
		expect(aliases).toContain("incremental reading");
		expect(aliases).toContain("IR");
		expect(aliases).toContain("Plugin language");
		expect(aliases).toContain("Scheduling parameters");
		expect(aliases).toContain("Load resurfacing & defer");
		expect(aliases).toContain("Markdown tags YAML key");
		expect(aliases).toContain("exclude folders");
		expect(aliases).toContain("排除文件夹");
		expect(aliases).toContain("language");
		expect(aliases).toContain("extra-alias");

		const entries = listStandaloneIRSettingsSearchEntries();
		expect(entries.some((entry) => entry.tab === "license")).toBe(true);
		expect(entries.some((entry) => entry.tab === "advanced")).toBe(true);
	});

	it("resolves known settings tab ids only", async () => {
		const { resolveStandaloneIRSettingsTabId } = await import(
			"../standalone-ir-settings-search"
		);
		expect(resolveStandaloneIRSettingsTabId("license")).toBe("license");
		expect(resolveStandaloneIRSettingsTabId("core-scheduling")).toBe(
			"core-scheduling",
		);
		expect(resolveStandaloneIRSettingsTabId("nope")).toBeNull();
		expect(resolveStandaloneIRSettingsTabId(null)).toBeNull();
	});

	it("builds one searchable group per settings tab", async () => {
		const { listStandaloneIRSettingsTabSearchGroups } = await import(
			"../standalone-ir-settings-search"
		);
		const groups = listStandaloneIRSettingsTabSearchGroups();
		expect(groups.map((group) => group.tab)).toEqual([
			"basic",
			"core-scheduling",
			"advanced",
			"license",
			"about",
		]);
		expect(groups[1]?.aliases).toEqual(
			expect.arrayContaining(["scheduling", "调度"]),
		);
	});
});
