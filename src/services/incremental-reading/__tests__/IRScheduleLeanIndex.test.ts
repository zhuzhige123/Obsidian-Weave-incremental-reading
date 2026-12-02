import { describe, expect, it } from "vitest";
import {
	buildScheduleFingerprintFromLeanEntries,
	leanEntriesFromFatSources,
	normalizeLeanEntry,
	scheduleSourcesFromLeanEntries,
} from "../IRScheduleLeanIndex";

describe("IRScheduleLeanIndex", () => {
	it("normalizes lean entries and builds stable fingerprints", () => {
		const entry = normalizeLeanEntry({
			id: "c1",
			kind: "chunk",
			deckId: "deck-1",
			nextRepDate: 100,
			status: "queued",
			title: "Title",
			sourcePath: "a.md",
			priority: 4,
			intervalDays: 2,
		});
		expect(entry?.id).toBe("c1");
		const fp = buildScheduleFingerprintFromLeanEntries([entry!]);
		expect(fp).toEqual(
			buildScheduleFingerprintFromLeanEntries([
				{ ...entry!, title: "ignored-for-fingerprint" },
			]),
		);
	});

	it("converts fat sources to lean stubs and back for due projection", () => {
		const lean = leanEntriesFromFatSources({
			chunks: [
				{
					chunkId: "chunk-1",
					filePath: "notes/a.md",
					topicIds: ["deck-a"],
					nextRepDate: 42,
					scheduleStatus: "review",
					priorityEff: 3,
					intervalDays: 2,
					meta: { pointTitle: "A" },
				} as any,
			],
			pdfTasks: [
				{
					id: "pdfbm-1",
					title: "PDF",
					pdfPath: "x.pdf",
					status: "new",
					nextRepDate: 50,
					priority: 5,
					intervalDays: 1,
					topicId: "deck-a",
				} as any,
			],
		});
		expect(lean).toHaveLength(2);
		const sources = scheduleSourcesFromLeanEntries(lean, {
			scheduleFingerprint: "fp",
			generatedAt: 1,
		});
		expect(sources.chunks[0]?.chunkId).toBe("chunk-1");
		expect(sources.pdfTasks[0]?.id).toBe("pdfbm-1");
		expect(sources.chunks[0]?.nextRepDate).toBe(42);
	});
});
