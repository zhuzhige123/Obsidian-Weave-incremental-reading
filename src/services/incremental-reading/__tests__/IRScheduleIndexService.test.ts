import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStandaloneIRTestApp } from "./standalone-ir-test-app";
import {
	buildExternalBookmarkTasksRevision,
	buildPointFilesIndexRevision,
} from "../IRScheduleFingerprint";
import {
	IRScheduleIndexService,
	IR_SCHEDULE_INDEX_VERSION,
} from "../IRScheduleIndexService";
import { IR_SCHEDULE_INDEX_LEAN_VERSION } from "../IRScheduleLeanIndex";

const getPointFilesIndexRevisionMock = vi.fn();
const listPointSnapshotsMock = vi.fn();

vi.mock("../IRPointStorageService", () => ({
	getSharedIRPointStorageService: () => ({
		initialize: vi.fn().mockResolvedValue(undefined),
		getPointFilesIndexRevision: getPointFilesIndexRevisionMock,
		listPointSnapshots: listPointSnapshotsMock,
	}),
}));

vi.mock("../IRPdfBookmarkTaskService", () => ({
	IRPdfBookmarkTaskService: class {
		initialize = vi.fn().mockResolvedValue(undefined);
		getAllTasks = vi.fn().mockResolvedValue([]);
	},
}));

vi.mock("../IREpubBookmarkTaskService", () => ({
	IREpubBookmarkTaskService: class {
		initialize = vi.fn().mockResolvedValue(undefined);
		getAllTasks = vi.fn().mockResolvedValue([]);
	},
}));

function createIndexService(): IRScheduleIndexService {
	return new IRScheduleIndexService(createStandaloneIRTestApp() as any);
}

function leanEntry(id = "c1") {
	return {
		id,
		kind: "chunk" as const,
		deckId: "deck-1",
		nextRepDate: 1,
		status: "new",
		title: "Point",
		sourcePath: "Notes/a.md",
		updatedAt: "2026-06-19T00:00:00.000Z",
		priority: 5,
		intervalDays: 1,
	};
}

describe("IRScheduleIndexService", () => {
	const sampleRevision = buildPointFilesIndexRevision({
		schemaVersion: 1,
		updatedAt: "2026-06-19T00:00:00.000Z",
		files: [],
	});

	beforeEach(() => {
		vi.clearAllMocks();
		getPointFilesIndexRevisionMock.mockResolvedValue(sampleRevision);
		listPointSnapshotsMock.mockResolvedValue([]);
	});

	it("normalizes unsupported index versions to null", () => {
		const service = createIndexService();
		const normalized = (service as any).normalizeStore({
			version: "0.9.0",
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: "x",
			scheduleFingerprint: "y",
			entries: [],
		});

		expect(normalized).toBeNull();
	});

	it("accepts lean schedule index 1.2.0 entries", () => {
		const service = createIndexService();
		const normalized = (service as any).normalizeStore({
			version: IR_SCHEDULE_INDEX_LEAN_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: "x",
			scheduleFingerprint: "y",
			entries: [leanEntry()],
		});

		expect(normalized?.version).toBe(IR_SCHEDULE_INDEX_VERSION);
		expect(normalized?.entries).toHaveLength(1);
		expect(normalized?.entries[0]?.id).toBe("c1");
	});

	it("converts legacy fat 1.1.0 stores to lean entries in memory", () => {
		const service = createIndexService();
		const normalized = (service as any).normalizeStore({
			version: "1.1.0",
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: "x",
			scheduleFingerprint: "legacy-fp",
			chunks: [
				{
					chunkId: "chunk-legacy",
					filePath: "Notes/legacy.md",
					topicIds: ["deck-a"],
					nextRepDate: 42,
					scheduleStatus: "review",
					priorityEff: 3,
					intervalDays: 2,
					meta: { pointTitle: "Legacy" },
				},
			],
			blocks: [],
			pdfTasks: [],
			epubTasks: [],
		});

		expect(normalized?.version).toBe(IR_SCHEDULE_INDEX_LEAN_VERSION);
		expect(normalized?.entries).toHaveLength(1);
		expect(normalized?.entries[0]).toMatchObject({
			id: "chunk-legacy",
			kind: "chunk",
			deckId: "deck-a",
			nextRepDate: 42,
			status: "review",
			title: "Legacy",
			sourcePath: "Notes/legacy.md",
		});
	});

	it("migrates legacy 1.0.0 stores without pointFilesRevision as stale", async () => {
		const service = createIndexService();
		const legacyStore = {
			version: "1.0.0",
			updatedAt: new Date().toISOString(),
			snapshotCacheVersion: 3,
			externalTasksRevision: "",
			scheduleFingerprint: "legacy-fp",
			entries: [],
		};

		await expect((service as any).isStoreFresh(legacyStore)).resolves.toBe(
			false,
		);
	});

	it("treats disk store as fresh when pointFilesRevision matches across restart", async () => {
		const service = createIndexService();
		const store = {
			version: IR_SCHEDULE_INDEX_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: buildExternalBookmarkTasksRevision([]),
			scheduleFingerprint: "schedule-fp",
			entries: [],
		};

		await expect((service as any).isStoreFresh(store)).resolves.toBe(true);
	});

	it("warmDiskCache uses point-files revision only and does not require external task scan", async () => {
		const service = createIndexService();
		const store = {
			version: IR_SCHEDULE_INDEX_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: "stale-external-revision",
			scheduleFingerprint: "schedule-fp",
			entries: [],
		};

		vi.spyOn(service as any, "readDiskStore").mockResolvedValue(store);

		await expect(service.warmDiskCache()).resolves.toBe(true);
		await expect(service.peekScheduleFingerprint()).resolves.toBe(
			"schedule-fp",
		);
	});

	it("warmDiskCacheForShell loads disk store even when pointFilesRevision mismatches", async () => {
		const service = createIndexService();
		getPointFilesIndexRevisionMock.mockResolvedValue("other-revision");
		const store = {
			version: IR_SCHEDULE_INDEX_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: "x",
			scheduleFingerprint: "stale-but-usable-fp",
			entries: [leanEntry()],
		};
		vi.spyOn(service as any, "readDiskStore").mockResolvedValue(store);

		await expect(service.warmDiskCache()).resolves.toBe(false);
		await expect(service.warmDiskCacheForShell()).resolves.toBe(true);
		await expect(service.peekScheduleFingerprint()).resolves.toBe(
			"stale-but-usable-fp",
		);
		const warm = await service.peekWarmScheduleSources();
		expect(warm?.chunks).toHaveLength(1);
		expect(warm?.chunks[0]?.chunkId).toBe("c1");
		expect(warm?.scheduleFingerprint).toBe("stale-but-usable-fp");
	});

	it("peekScheduleFingerprint returns null without throwing when cache is empty", async () => {
		const service = createIndexService();
		await expect(service.peekScheduleFingerprint()).resolves.toBeNull();
	});

	it("writes lean entries when rebuilding schedule index", async () => {
		const service = createIndexService();
		listPointSnapshotsMock.mockResolvedValue([
			{
				point: {
					id: "point-1",
					pointType: "chunk-entry",
					title: "Hello",
					source: { type: "markdown", path: "a.md" },
					trace: { locatorType: "markdown-chunk", locator: {} },
					schedule: {
						nextRepDate: 100,
						status: "new",
						priority: 4,
						intervalDays: 3,
					},
					relations: { topicIds: ["deck-1"] },
					audit: { origin: { type: "ir-chunk" } },
					userData: {},
					metadata: {},
					stats: {},
					timestamps: {},
				},
				material: null,
				topicId: "deck-1",
				topicName: "Deck",
			},
		]);

		const writeSpy = vi
			.spyOn(service as any, "writeDiskStore")
			.mockResolvedValue(undefined);
		vi.spyOn(service as any, "readDiskStore").mockResolvedValue(null);

		const sources = await service.getScheduleSources();
		expect(sources.chunks).toHaveLength(1);
		expect(sources.chunks[0]?.chunkId).toBe("point-1");
		expect(writeSpy).toHaveBeenCalled();
		const written = writeSpy.mock.calls[0]?.[0];
		expect(written?.version).toBe(IR_SCHEDULE_INDEX_LEAN_VERSION);
		expect(written?.entries?.[0]?.id).toBe("point-1");
		expect(written?.chunks).toBeUndefined();
		expect(listPointSnapshotsMock).toHaveBeenCalledWith({
			reason: "schedule-index-maintenance",
		});
	});

	it("patches lean entries without listPointSnapshots even at thousands scale", async () => {
		const service = createIndexService();
		const entries = Array.from({ length: 3_000 }, (_, index) =>
			leanEntry(`p-${index}`),
		);
		const store = {
			version: IR_SCHEDULE_INDEX_LEAN_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision: sampleRevision,
			externalTasksRevision: buildExternalBookmarkTasksRevision([]),
			scheduleFingerprint: "bulk-fp",
			entries,
		};
		vi.spyOn(service as any, "readDiskStore").mockResolvedValue(store);
		const writeSpy = vi
			.spyOn(service as any, "writeDiskStore")
			.mockResolvedValue(undefined);

		await expect(service.warmDiskCacheForShell()).resolves.toBe(true);
		const fingerprint = await service.patchLeanEntryFields("p-42", {
			nextRepDate: 999,
			status: "review",
		});

		expect(fingerprint).toBeTruthy();
		expect(listPointSnapshotsMock).not.toHaveBeenCalled();
		expect(writeSpy).toHaveBeenCalled();
		const written = writeSpy.mock.calls[0]?.[0];
		expect(written?.entries).toHaveLength(3_000);
		expect(
			written?.entries?.find((entry: { id: string }) => entry.id === "p-42"),
		).toMatchObject({
			id: "p-42",
			nextRepDate: 999,
			status: "review",
		});

		const warm = await service.peekWarmLeanEntries();
		expect(warm).toHaveLength(3_000);
	});

	it("rebuildScheduleIndexForMaintenance is the explicit full-scan entry", async () => {
		const service = createIndexService();
		listPointSnapshotsMock.mockResolvedValue([]);
		vi.spyOn(service as any, "writeDiskStore").mockResolvedValue(undefined);
		vi.spyOn(service as any, "readDiskStore").mockResolvedValue(null);

		await service.rebuildScheduleIndexForMaintenance();
		expect(listPointSnapshotsMock).toHaveBeenCalledWith({
			reason: "schedule-index-maintenance",
		});
	});
});
