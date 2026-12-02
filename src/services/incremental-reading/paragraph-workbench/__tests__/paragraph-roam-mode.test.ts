import { describe, expect, it } from "vitest";
import {
	buildParagraphRoamContextScope,
	normalizeParagraphRoamMode,
	resolveParagraphRoamScopeForMode,
} from "../paragraph-roam-mode";

describe("paragraph-roam-mode", () => {
	it("normalizes unknown values to off", () => {
		expect(normalizeParagraphRoamMode("nope")).toBe("off");
		expect(normalizeParagraphRoamMode("vault")).toBe("vault");
	});

	it("builds file/folder entry context with excludes", () => {
		expect(
			buildParagraphRoamContextScope({
				entryPath: "notes/a.md",
				excludeFolders: ["Templates"],
			}),
		).toEqual({
			includeFolders: ["notes/a.md"],
			excludeFolders: ["Templates"],
		});
	});

	it("resolves vault scope by clearing includes and keeping excludes", () => {
		const context = {
			includeFolders: ["Inbox"],
			excludeFolders: ["Templates", "Archive"],
		};
		expect(resolveParagraphRoamScopeForMode("vault", context)).toEqual({
			includeFolders: [],
			excludeFolders: ["Templates", "Archive"],
		});
		expect(resolveParagraphRoamScopeForMode("context", context)).toEqual(
			context,
		);
	});
});
