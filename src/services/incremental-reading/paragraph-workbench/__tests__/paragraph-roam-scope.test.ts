import { describe, expect, it } from "vitest";
import {
	isMarkdownPathInParagraphRoamScope,
	normalizeParagraphRoamScope,
} from "../paragraph-roam-scope";

describe("paragraph-roam-scope", () => {
	it("normalizes folder lists and drops empties/duplicates", () => {
		expect(
			normalizeParagraphRoamScope({
				includeFolders: [" /Notes/ ", "Notes", "", "Inbox"],
				excludeFolders: ["Archive/", "/Archive"],
			}),
		).toEqual({
			includeFolders: ["Notes", "Inbox"],
			excludeFolders: ["Archive"],
		});
	});

	it("includes whole vault when include list is empty", () => {
		expect(
			isMarkdownPathInParagraphRoamScope("a/b.md", {
				includeFolders: [],
				excludeFolders: [],
			}),
		).toBe(true);
	});

	it("honors include and exclude prefix matching", () => {
		const scope = {
			includeFolders: ["Notes"],
			excludeFolders: ["Notes/Private"],
		};
		expect(isMarkdownPathInParagraphRoamScope("Notes/x.md", scope)).toBe(true);
		expect(
			isMarkdownPathInParagraphRoamScope("Notes/Private/secret.md", scope),
		).toBe(false);
		expect(isMarkdownPathInParagraphRoamScope("Other/x.md", scope)).toBe(false);
		expect(isMarkdownPathInParagraphRoamScope("Notes/x.txt", scope)).toBe(false);
	});
});
