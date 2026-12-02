import type { IRChunkFileData } from "../../../types/ir-types";
import { vaultChunkMatchesReadingTarget } from "../reading-target/IRReadingTargetVaultChunk";
import {
	extractObsidianBlockIdFromSegment,
	findDuplicateBlockForSegment,
} from "./paragraph-block-reference";
import type { ParagraphWorkbenchSegment } from "./types";

/** Minimal block shape needed to bind a workbench segment to an IR reading point. */
export type ParagraphPointResolveBlock = {
	id: string;
	deckPath?: string;
	startLine?: number;
	endLine?: number;
	notes?: string;
};

export type ParagraphPointResolveDeck = {
	id: string;
	name: string;
	archivedAt?: string | null;
	blockIds?: string[];
};

export type ParagraphPointBinding = {
	pointId: string;
	deckId: string | null;
	deckName: string | null;
};

/** Workbench 「延后」默认天数（与按钮文案「+1 天」一致）。 */
export const PARAGRAPH_WORKBENCH_POSTPONE_DAYS = 1;

function resolveDeckName(
	deckId: string | null,
	decks: ParagraphPointResolveDeck[],
): string | null {
	if (!deckId) {
		return null;
	}
	const deck = decks.find((item) => item.id === deckId && !item.archivedAt);
	return deck ? String(deck.name || "").trim() || null : null;
}

/**
 * Prefer block.deckPath when it names a live deck; otherwise the unique deck
 * that lists this block id. Multi-owner → prefer deckPath match, else first.
 */
export function resolveDeckIdForBlock(
	block: ParagraphPointResolveBlock,
	decks: ParagraphPointResolveDeck[],
): string | null {
	const liveDecks = decks.filter((deck) => !deck.archivedAt);
	const fromPath = String(block.deckPath || "").trim();
	if (fromPath) {
		const byPath = liveDecks.find((deck) => deck.id === fromPath);
		if (byPath) {
			return byPath.id;
		}
	}

	const owners = liveDecks.filter((deck) =>
		(deck.blockIds || []).includes(block.id),
	);
	if (owners.length === 0) {
		return fromPath || null;
	}
	if (fromPath) {
		const preferred = owners.find((deck) => deck.id === fromPath);
		if (preferred) {
			return preferred.id;
		}
	}
	return owners[0]?.id ?? null;
}

/** Resolve topic for a vault/chunk reading point (deckIds / topicIds / blockIds). */
export function resolveDeckIdForChunk(
	chunk: Pick<IRChunkFileData, "chunkId" | "deckIds" | "topicIds">,
	decks: ParagraphPointResolveDeck[],
): string | null {
	const liveDecks = decks.filter((deck) => !deck.archivedAt);
	const candidates = [
		...(Array.isArray(chunk.deckIds) ? chunk.deckIds : []),
		...(Array.isArray(chunk.topicIds) ? chunk.topicIds : []),
	]
		.map((id) => String(id || "").trim())
		.filter(Boolean);
	for (const candidate of candidates) {
		if (liveDecks.some((deck) => deck.id === candidate)) {
			return candidate;
		}
	}
	const owners = liveDecks.filter((deck) =>
		(deck.blockIds || []).includes(chunk.chunkId),
	);
	return owners[0]?.id ?? candidates[0] ?? null;
}

/**
 * Bind current segment → IR reading point by Obsidian/IR block id (then line range).
 * Does not require a pre-selected topic: deck comes from the matched block.
 */
export function resolvePointBindingForSegment(
	blocks: ParagraphPointResolveBlock[],
	segment: ParagraphWorkbenchSegment,
	decks: ParagraphPointResolveDeck[],
): ParagraphPointBinding | null {
	const obsidianBlockId = extractObsidianBlockIdFromSegment(segment);
	const matched = findDuplicateBlockForSegment(
		blocks,
		segment,
		obsidianBlockId,
	);
	if (!matched) {
		return null;
	}
	const matchedBlock =
		blocks.find((block) => block.id === matched.id) || matched;
	const deckId = resolveDeckIdForBlock(matchedBlock, decks);
	return {
		pointId: matched.id,
		deckId,
		deckName: resolveDeckName(deckId, decks),
	};
}

/**
 * Bind via modern vault chunk reading points (`meta.resumeLink` / `meta.notes`
 * containing `#^IR-…`). This is the path AddReadingTarget writes today.
 */
export function resolvePointBindingFromChunks(
	chunks: IRChunkFileData[],
	sourcePath: string,
	segment: ParagraphWorkbenchSegment,
	decks: ParagraphPointResolveDeck[],
): ParagraphPointBinding | null {
	const obsidianBlockId = extractObsidianBlockIdFromSegment(segment);
	if (!obsidianBlockId) {
		return null;
	}
	const matched = chunks.find((chunk) =>
		vaultChunkMatchesReadingTarget(chunk, {
			sourcePath,
			blockId: obsidianBlockId,
			resumeLink: "",
		}),
	);
	if (!matched) {
		return null;
	}
	const deckId = resolveDeckIdForChunk(matched, decks);
	return {
		pointId: matched.chunkId,
		deckId,
		deckName: resolveDeckName(deckId, decks),
	};
}
