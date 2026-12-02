import { normalizePath } from "obsidian";

/** Max prior roam stops kept for 「上一则」. */
export const PARAGRAPH_ROAM_HISTORY_LIMIT = 5;

export interface ParagraphRoamHistoryEntry {
	sourcePath: string;
	segmentIndex: number;
}

export function paragraphRoamHistoryKey(entry: ParagraphRoamHistoryEntry): string {
	const path = normalizePath(String(entry.sourcePath || "").trim());
	const index = Math.max(0, Math.floor(Number(entry.segmentIndex) || 0));
	return `${path}#${index}`;
}

export function normalizeParagraphRoamHistoryEntry(
	entry: Partial<ParagraphRoamHistoryEntry> | null | undefined,
): ParagraphRoamHistoryEntry | null {
	const sourcePath = normalizePath(String(entry?.sourcePath || "").trim());
	if (!sourcePath) {
		return null;
	}
	const segmentIndex = Math.floor(Number(entry?.segmentIndex));
	if (!Number.isFinite(segmentIndex) || segmentIndex < 0) {
		return null;
	}
	return { sourcePath, segmentIndex };
}

/**
 * Push a stop onto the roam back-stack. Drops the oldest when over limit.
 * Skips no-op push when the top already matches (same path + index).
 */
export function pushParagraphRoamHistory(
	history: readonly ParagraphRoamHistoryEntry[],
	entry: Partial<ParagraphRoamHistoryEntry> | null | undefined,
	limit: number = PARAGRAPH_ROAM_HISTORY_LIMIT,
): ParagraphRoamHistoryEntry[] {
	const normalized = normalizeParagraphRoamHistoryEntry(entry);
	if (!normalized) {
		return history.slice();
	}
	const cappedLimit = Math.max(1, Math.floor(limit) || PARAGRAPH_ROAM_HISTORY_LIMIT);
	const top = history[history.length - 1];
	if (
		top &&
		paragraphRoamHistoryKey(top) === paragraphRoamHistoryKey(normalized)
	) {
		return history.slice();
	}
	const next = [...history, normalized];
	if (next.length <= cappedLimit) {
		return next;
	}
	return next.slice(next.length - cappedLimit);
}

export function popParagraphRoamHistory(
	history: readonly ParagraphRoamHistoryEntry[],
): {
	entry: ParagraphRoamHistoryEntry | null;
	history: ParagraphRoamHistoryEntry[];
} {
	if (history.length === 0) {
		return { entry: null, history: [] };
	}
	const next = history.slice(0, -1);
	const entry = history[history.length - 1] ?? null;
	return { entry, history: next };
}

export function listParagraphRoamHistoryExcludeKeys(
	history: readonly ParagraphRoamHistoryEntry[],
	extra?: readonly ParagraphRoamHistoryEntry[] | null,
): Set<string> {
	const keys = new Set<string>();
	for (const entry of history) {
		keys.add(paragraphRoamHistoryKey(entry));
	}
	if (extra) {
		for (const entry of extra) {
			keys.add(paragraphRoamHistoryKey(entry));
		}
	}
	return keys;
}
