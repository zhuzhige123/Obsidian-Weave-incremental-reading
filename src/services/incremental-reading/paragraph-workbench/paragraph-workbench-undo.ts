import type { IRBlockV4 } from "../../../types/ir-types";
import type {
	ParagraphWorkbenchSourceType,
} from "./types";

export const PARAGRAPH_WORKBENCH_UNDO_MAX = 3;

export type ParagraphWorkbenchProgressUndoKind =
	| "push_next"
	| "postpone"
	| "archive";

export interface ParagraphWorkbenchUndoAnchor {
	sourceType: ParagraphWorkbenchSourceType;
	sourcePath: string;
	segmentIndex: number;
	topicId?: string;
	pointId: string;
}

export interface ParagraphWorkbenchProgressUndoEntry {
	kind: ParagraphWorkbenchProgressUndoKind;
	beforeBlock: IRBlockV4;
	afterBlock: IRBlockV4;
	anchor: ParagraphWorkbenchUndoAnchor;
	/** Local date key used when marking calendar completion for the action. */
	completionDateKey?: string;
}

export function cloneIRBlockV4(block: IRBlockV4): IRBlockV4 {
	return {
		...block,
		meta: block.meta ? { ...block.meta } : block.meta,
		stats: block.stats ? { ...block.stats } : block.stats,
	};
}

export function pushProgressUndoEntry(
	stack: ParagraphWorkbenchProgressUndoEntry[],
	entry: ParagraphWorkbenchProgressUndoEntry,
	maxDepth: number = PARAGRAPH_WORKBENCH_UNDO_MAX,
): ParagraphWorkbenchProgressUndoEntry[] {
	const next = [...stack, entry];
	if (next.length <= maxDepth) {
		return next;
	}
	return next.slice(next.length - maxDepth);
}

export function popProgressUndoEntry(
	stack: ParagraphWorkbenchProgressUndoEntry[],
): {
	stack: ParagraphWorkbenchProgressUndoEntry[];
	entry: ParagraphWorkbenchProgressUndoEntry | null;
} {
	if (stack.length === 0) {
		return { stack, entry: null };
	}
	const entry = stack[stack.length - 1];
	return {
		stack: stack.slice(0, -1),
		entry,
	};
}
