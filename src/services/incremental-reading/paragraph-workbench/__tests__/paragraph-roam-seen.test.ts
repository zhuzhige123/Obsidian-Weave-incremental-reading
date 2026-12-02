import { describe, expect, it } from "vitest";
import {
	addParagraphRoamSeenKey,
	listParagraphRoamSeenExcludeKeys,
	softResetParagraphRoamSeen,
} from "../paragraph-roam-seen";

describe("paragraph-roam-seen", () => {
	it("adds normalized path#index keys", () => {
		const once = addParagraphRoamSeenKey(new Set(), {
			sourcePath: "notes/a.md",
			segmentIndex: 2,
		});
		expect(once.has("notes/a.md#2")).toBe(true);
		const twice = addParagraphRoamSeenKey(once, {
			sourcePath: "notes/a.md",
			segmentIndex: 2,
		});
		expect(twice.size).toBe(1);
	});

	it("ignores invalid entries", () => {
		const next = addParagraphRoamSeenKey(new Set(["keep.md#0"]), {
			sourcePath: "",
			segmentIndex: 0,
		});
		expect([...next]).toEqual(["keep.md#0"]);
	});

	it("soft-resets to keepers only", () => {
		const reset = softResetParagraphRoamSeen([
			{ sourcePath: "c.md", segmentIndex: 2 },
		]);
		expect([...reset]).toEqual(["c.md#2"]);
		expect(softResetParagraphRoamSeen(null).size).toBe(0);
	});

	it("merges seen with extra exclude entries", () => {
		const keys = listParagraphRoamSeenExcludeKeys(new Set(["a.md#0"]), [
			{ sourcePath: "b.md", segmentIndex: 3 },
		]);
		expect(keys.has("a.md#0")).toBe(true);
		expect(keys.has("b.md#3")).toBe(true);
	});
});
