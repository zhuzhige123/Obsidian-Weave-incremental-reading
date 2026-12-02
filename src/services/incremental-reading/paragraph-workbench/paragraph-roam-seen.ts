import {
	normalizeParagraphRoamHistoryEntry,
	paragraphRoamHistoryKey,
	type ParagraphRoamHistoryEntry,
} from "./paragraph-roam-history";

/**
 * Session-scoped roam dedup: path#segment keys already shown this workbench roam.
 * Separate from {@link paragraph-roam-history} (back-stack for 「上一则」).
 */
export function addParagraphRoamSeenKey(
	seen: ReadonlySet<string>,
	entry: Partial<ParagraphRoamHistoryEntry> | null | undefined,
): Set<string> {
	const next = new Set(seen);
	const normalized = normalizeParagraphRoamHistoryEntry(entry);
	if (normalized) {
		next.add(paragraphRoamHistoryKey(normalized));
	}
	return next;
}

/**
 * Soft cycle: drop all seen stops except keepers (typically the current stop)
 * so the next pick can revisit the pool without immediately re-picking current.
 */
export function softResetParagraphRoamSeen(
	keepers?: readonly ParagraphRoamHistoryEntry[] | null,
): Set<string> {
	const next = new Set<string>();
	if (!keepers) {
		return next;
	}
	for (const entry of keepers) {
		const normalized = normalizeParagraphRoamHistoryEntry(entry);
		if (normalized) {
			next.add(paragraphRoamHistoryKey(normalized));
		}
	}
	return next;
}

export function listParagraphRoamSeenExcludeKeys(
	seen: ReadonlySet<string>,
	extra?: readonly ParagraphRoamHistoryEntry[] | null,
): Set<string> {
	const keys = new Set(seen);
	if (extra) {
		for (const entry of extra) {
			const normalized = normalizeParagraphRoamHistoryEntry(entry);
			if (normalized) {
				keys.add(paragraphRoamHistoryKey(normalized));
			}
		}
	}
	return keys;
}
