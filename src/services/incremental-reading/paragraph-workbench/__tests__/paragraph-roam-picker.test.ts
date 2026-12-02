import { afterEach, describe, expect, it, vi } from "vitest";
import type { App, TFile } from "obsidian";
import * as providers from "../paragraph-content-providers";
import { pickRandomParagraphRoam } from "../paragraph-roam-picker";
import * as scope from "../paragraph-roam-scope";
import type { ParagraphWorkbenchSession } from "../types";

function fakeFile(path: string): TFile {
	return { path } as TFile;
}

function session(
	sourcePath: string,
	segmentTexts: string[],
): ParagraphWorkbenchSession {
	return {
		sourceType: "markdown",
		sourcePath,
		segments: segmentTexts.map((text, index) => ({
			id: String(index),
			index,
			text,
			sourceLink: "",
		})),
		currentIndex: 0,
	};
}

describe("pickRandomParagraphRoam", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("hard-skips files whose segments are all excluded", async () => {
		vi.spyOn(scope, "listParagraphRoamCandidateFiles").mockReturnValue([
			fakeFile("only.md"),
			fakeFile("other.md"),
		]);
		vi.spyOn(providers, "createParagraphWorkbenchSession").mockImplementation(
			async (_app, input) => {
				const sourcePath = String(input.sourcePath || "");
				if (sourcePath === "only.md") {
					return session(sourcePath, ["a", "b"]);
				}
				return session(sourcePath, ["c"]);
			},
		);

		const pick = await pickRandomParagraphRoam({} as App, {
			scope: { includeFolders: [], excludeFolders: [] },
			excludeKeys: new Set(["only.md#0", "only.md#1"]),
			maxAttempts: 8,
		});

		expect(pick).toEqual({ sourcePath: "other.md", segmentIndex: 0 });
	});

	it("returns null when every candidate segment is excluded", async () => {
		vi.spyOn(scope, "listParagraphRoamCandidateFiles").mockReturnValue([
			fakeFile("a.md"),
		]);
		vi.spyOn(providers, "createParagraphWorkbenchSession").mockResolvedValue(
			session("a.md", ["x"]),
		);

		const pick = await pickRandomParagraphRoam({} as App, {
			scope: { includeFolders: [], excludeFolders: [] },
			excludeKeys: new Set(["a.md#0"]),
			maxAttempts: 4,
		});

		expect(pick).toBeNull();
	});
});
