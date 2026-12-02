import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	buildParagraphWorkbenchChromeTitle,
	paragraphWorkbenchSourceFileName,
} from "../paragraph-workbench-chrome";

vi.mock("../../../../utils/i18n", () => ({
	i18n: {
		t: (key: string) => {
			const map: Record<string, string> = {
				"irViews.workbench.paragraphSuffix": "段落阅读",
				"irViews.workbench.roamModeSuffix": "随机漫游",
				"irViews.workbench.roamModeTitle": "随机漫游模式",
				"irViews.workbench.roamContextSuffix": "入口范围",
				"irViews.workbench.roamVaultSuffix": "全库",
				"irViews.workbench.defaultTitle": "增量阅读段落工作台",
			};
			return map[key] ?? key;
		},
	},
}));

vi.mock("../paragraph-workbench-maturity", () => ({
	labelParagraphWorkbenchSurface: (title: string) => title,
}));

describe("paragraph-workbench-chrome", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("extracts basename from source path", () => {
		expect(paragraphWorkbenchSourceFileName("notes/a/b.md")).toBe("b.md");
		expect(paragraphWorkbenchSourceFileName("solo.md")).toBe("solo.md");
	});

	it("uses paragraph suffix when mode is off", () => {
		expect(
			buildParagraphWorkbenchChromeTitle({
				sourcePath: "folder/note.md",
				roamMode: "off",
				contextScope: { includeFolders: ["folder"], excludeFolders: [] },
			}),
		).toBe("note.md · 段落阅读");
	});

	it("labels context roam with entry basename", () => {
		expect(
			buildParagraphWorkbenchChromeTitle({
				sourcePath: "inbox/youtube.com_watch.md",
				roamMode: "context",
				contextScope: {
					includeFolders: ["reading/Pkmer"],
					excludeFolders: [],
				},
			}),
		).toBe("youtube.com_watch.md · 随机漫游 · Pkmer");
	});

	it("labels vault roam distinctly", () => {
		expect(
			buildParagraphWorkbenchChromeTitle({
				sourcePath: "a.md",
				roamMode: "vault",
				contextScope: { includeFolders: ["reading"], excludeFolders: ["x"] },
			}),
		).toBe("a.md · 随机漫游 · 全库");
	});
});
