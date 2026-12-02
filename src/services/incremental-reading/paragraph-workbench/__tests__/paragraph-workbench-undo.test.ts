import { describe, expect, it } from "vitest";
import type { IRBlockV4 } from "../../../../types/ir-types";
import { createDefaultIRBlockV4 } from "../../../../types/ir-types";
import {
	PARAGRAPH_WORKBENCH_UNDO_MAX,
	cloneIRBlockV4,
	popProgressUndoEntry,
	pushProgressUndoEntry,
	type ParagraphWorkbenchProgressUndoEntry,
} from "../paragraph-workbench-undo";

function makeBlock(id: string, nextRepDate: number): IRBlockV4 {
	const block = createDefaultIRBlockV4(id, "notes/a.md", "line-1");
	block.nextRepDate = nextRepDate;
	block.intervalDays = 1;
	return block;
}

function makeEntry(
	kind: ParagraphWorkbenchProgressUndoEntry["kind"],
	pointId: string,
	beforeDate: number,
	afterDate: number,
): ParagraphWorkbenchProgressUndoEntry {
	return {
		kind,
		beforeBlock: makeBlock(pointId, beforeDate),
		afterBlock: makeBlock(pointId, afterDate),
		anchor: {
			sourceType: "markdown",
			sourcePath: "notes/a.md",
			segmentIndex: 0,
			topicId: "deck-a",
			pointId,
		},
		completionDateKey: "2026-07-28",
	};
}

describe("paragraph-workbench-undo", () => {
	it("clones block without sharing meta reference", () => {
		const original = makeBlock("p1", 100);
		original.meta = { ...(original.meta || {}), manualPostponeCount: 1 };
		const cloned = cloneIRBlockV4(original);
		cloned.meta = { ...(cloned.meta || {}), manualPostponeCount: 9 };
		expect(original.meta?.manualPostponeCount).toBe(1);
		expect(cloned.meta?.manualPostponeCount).toBe(9);
	});

	it("caps undo stack at 3 and pops newest first", () => {
		let stack: ParagraphWorkbenchProgressUndoEntry[] = [];
		stack = pushProgressUndoEntry(stack, makeEntry("push_next", "a", 1, 2));
		stack = pushProgressUndoEntry(stack, makeEntry("postpone", "b", 3, 4));
		stack = pushProgressUndoEntry(stack, makeEntry("archive", "c", 5, 6));
		stack = pushProgressUndoEntry(stack, makeEntry("push_next", "d", 7, 8));

		expect(stack).toHaveLength(PARAGRAPH_WORKBENCH_UNDO_MAX);
		expect(stack.map((e) => e.anchor.pointId)).toEqual(["b", "c", "d"]);

		const first = popProgressUndoEntry(stack);
		expect(first.entry?.anchor.pointId).toBe("d");
		expect(first.stack.map((e) => e.anchor.pointId)).toEqual(["b", "c"]);

		const second = popProgressUndoEntry(first.stack);
		expect(second.entry?.kind).toBe("archive");
		expect(second.stack).toHaveLength(1);
	});

	it("pop on empty stack returns null entry", () => {
		const result = popProgressUndoEntry([]);
		expect(result.entry).toBeNull();
		expect(result.stack).toEqual([]);
	});
});
