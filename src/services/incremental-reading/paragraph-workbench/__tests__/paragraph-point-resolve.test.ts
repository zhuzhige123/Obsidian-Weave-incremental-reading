import { describe, expect, it } from "vitest";
import { createDefaultChunkFileData } from "../../../../types/ir-types";
import {
	PARAGRAPH_WORKBENCH_POSTPONE_DAYS,
	resolveDeckIdForBlock,
	resolveDeckIdForChunk,
	resolvePointBindingForSegment,
	resolvePointBindingFromChunks,
} from "../paragraph-point-resolve";
import type { ParagraphWorkbenchSegment } from "../types";

describe("paragraph-point-resolve", () => {
	it("exports workbench postpone days matching the +1 day UI", () => {
		expect(PARAGRAPH_WORKBENCH_POSTPONE_DAYS).toBe(1);
	});

	it("resolves deck from block.deckPath when the deck is live", () => {
		expect(
			resolveDeckIdForBlock(
				{ id: "ir-1", deckPath: "deck-a" },
				[
					{ id: "deck-a", name: "A", blockIds: ["ir-1"] },
					{ id: "deck-b", name: "B", blockIds: [] },
				],
			),
		).toBe("deck-a");
	});

	it("falls back to the unique deck that lists the block id", () => {
		expect(
			resolveDeckIdForBlock(
				{ id: "ir-1" },
				[
					{ id: "deck-a", name: "A", blockIds: ["ir-other"] },
					{ id: "deck-b", name: "B", blockIds: ["ir-1"] },
				],
			),
		).toBe("deck-b");
	});

	it("skips archived decks when resolving by blockIds", () => {
		expect(
			resolveDeckIdForBlock(
				{ id: "ir-1" },
				[
					{
						id: "deck-old",
						name: "Old",
						archivedAt: "2024-01-01",
						blockIds: ["ir-1"],
					},
					{ id: "deck-live", name: "Live", blockIds: ["ir-1"] },
				],
			),
		).toBe("deck-live");
	});

	it("binds a segment by Obsidian block id and returns the point deck", () => {
		const segment: ParagraphWorkbenchSegment = {
			id: "0",
			index: 0,
			text: "段落正文\n\n^IR-abc12345",
			metadata: { startLine: 10, endLine: 12, obsidianBlockId: "IR-abc12345" },
		};
		const binding = resolvePointBindingForSegment(
			[
				{
					id: "ir-point-1",
					deckPath: "deck-topic",
					notes: "![[Notes/demo.md#^IR-abc12345]]",
					startLine: 99,
					endLine: 99,
				},
			],
			segment,
			[{ id: "deck-topic", name: "专题甲", blockIds: ["ir-point-1"] }],
		);
		expect(binding).toEqual({
			pointId: "ir-point-1",
			deckId: "deck-topic",
			deckName: "专题甲",
		});
	});

	it("returns null when the segment is not an IR reading point", () => {
		const segment: ParagraphWorkbenchSegment = {
			id: "0",
			index: 0,
			text: "普通段落，没有块 ID",
			metadata: { startLine: 1, endLine: 1 },
		};
		expect(
			resolvePointBindingForSegment(
				[
					{
						id: "ir-point-1",
						deckPath: "deck-topic",
						notes: "![[Notes/demo.md#^IR-other]]",
						startLine: 40,
						endLine: 40,
					},
				],
				segment,
				[{ id: "deck-topic", name: "专题甲", blockIds: ["ir-point-1"] }],
			),
		).toBeNull();
	});

	it("binds inline ^IR- block ids via vault chunk resumeLink", () => {
		const segment: ParagraphWorkbenchSegment = {
			id: "0",
			index: 0,
			text: "微信读书现在有一套面向 Agent 的官方网关……弱在「把整本书正文交给第三方做 RAG」。 ^IR-fecm5005",
			metadata: { startLine: 12, endLine: 12, obsidianBlockId: "IR-fecm5005" },
		};
		const chunk = createDefaultChunkFileData(
			"chunk-weread",
			"vault-src",
			"Notes/demo.md",
		);
		chunk.deckIds = ["deck-topic"];
		chunk.topicIds = ["deck-topic"];
		chunk.meta = {
			...(chunk.meta || {}),
			externalDocument: true,
			resumeLink: "![[Notes/demo.md#^IR-fecm5005]]",
		};

		expect(resolveDeckIdForChunk(chunk, [
			{ id: "deck-topic", name: "专题甲", blockIds: [] },
		])).toBe("deck-topic");

		expect(
			resolvePointBindingFromChunks(
				[chunk],
				"Notes/demo.md",
				segment,
				[{ id: "deck-topic", name: "专题甲", blockIds: [] }],
			),
		).toEqual({
			pointId: "chunk-weread",
			deckId: "deck-topic",
			deckName: "专题甲",
		});
	});
});
