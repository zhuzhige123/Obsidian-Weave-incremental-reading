import { describe, expect, it } from "vitest";
import { TFolder } from "obsidian";
import { collectVaultFolderPaths } from "../ir-calendar-search-folders";

describe("collectVaultFolderPaths", () => {
	it("walks folders iteratively and includes vault root", () => {
		const root = new TFolder("/");
		const notes = new TFolder("Notes");
		const books = new TFolder("Books");
		const fiction = new TFolder("Books/Fiction");
		root.children.push(notes, books);
		books.children.push(fiction);

		expect(collectVaultFolderPaths(root)).toEqual([
			"/",
			"Books",
			"Books/Fiction",
			"Notes",
		]);
	});
});
