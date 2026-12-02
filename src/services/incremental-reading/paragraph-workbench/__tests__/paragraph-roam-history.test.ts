import { describe, expect, it } from "vitest";
import {
	PARAGRAPH_ROAM_HISTORY_LIMIT,
	listParagraphRoamHistoryExcludeKeys,
	popParagraphRoamHistory,
	pushParagraphRoamHistory,
} from "../paragraph-roam-history";

describe("paragraph-roam-history", () => {
	it("pushes and caps at limit, dropping oldest", () => {
		let history = pushParagraphRoamHistory([], {
			sourcePath: "a.md",
			segmentIndex: 0,
		});
		for (let index = 1; index <= PARAGRAPH_ROAM_HISTORY_LIMIT; index += 1) {
			history = pushParagraphRoamHistory(history, {
				sourcePath: `n${index}.md`,
				segmentIndex: index,
			});
		}
		expect(history).toHaveLength(PARAGRAPH_ROAM_HISTORY_LIMIT);
		expect(history[0]?.sourcePath).toBe("n1.md");
		expect(history[history.length - 1]?.sourcePath).toBe(
			`n${PARAGRAPH_ROAM_HISTORY_LIMIT}.md`,
		);
	});

	it("skips duplicate top push", () => {
		const once = pushParagraphRoamHistory([], {
			sourcePath: "a.md",
			segmentIndex: 2,
		});
		const twice = pushParagraphRoamHistory(once, {
			sourcePath: "a.md",
			segmentIndex: 2,
		});
		expect(twice).toEqual(once);
	});

	it("pops most recent entry", () => {
		const stacked = pushParagraphRoamHistory(
			pushParagraphRoamHistory([], { sourcePath: "a.md", segmentIndex: 0 }),
			{ sourcePath: "b.md", segmentIndex: 1 },
		);
		const { entry, history } = popParagraphRoamHistory(stacked);
		expect(entry).toEqual({ sourcePath: "b.md", segmentIndex: 1 });
		expect(history).toEqual([{ sourcePath: "a.md", segmentIndex: 0 }]);
	});

	it("builds exclude keys from history plus current", () => {
		const keys = listParagraphRoamHistoryExcludeKeys(
			[{ sourcePath: "a.md", segmentIndex: 1 }],
			[{ sourcePath: "b.md", segmentIndex: 0 }],
		);
		expect(keys.has("a.md#1")).toBe(true);
		expect(keys.has("b.md#0")).toBe(true);
	});

	it("round-trips push then pop for roam prev/next semantics", () => {
		let history = pushParagraphRoamHistory([], {
			sourcePath: "first.md",
			segmentIndex: 0,
		});
		history = pushParagraphRoamHistory(history, {
			sourcePath: "second.md",
			segmentIndex: 3,
		});
		expect(history).toHaveLength(2);

		const backOnce = popParagraphRoamHistory(history);
		expect(backOnce.entry).toEqual({
			sourcePath: "second.md",
			segmentIndex: 3,
		});
		const backTwice = popParagraphRoamHistory(backOnce.history);
		expect(backTwice.entry).toEqual({
			sourcePath: "first.md",
			segmentIndex: 0,
		});
		expect(backTwice.history).toEqual([]);
	});
});
