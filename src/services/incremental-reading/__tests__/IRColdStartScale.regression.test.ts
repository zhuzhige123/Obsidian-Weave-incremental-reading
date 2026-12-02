import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	IR_OPEN_PATH_SNAPSHOT_READ_SLO,
	IR_SHELL_READY_SLO_MS,
	getIRColdStartMetrics,
	isOpenPathSnapshotReadWithinSlo,
	isShellReadyWithinSlo,
	resetIRColdStartMetrics,
} from "../IRColdStartMetrics";

const {
	listPointSnapshotsMock,
	mergeDueIndexMock,
	tryGetCalendarShellMock,
	tryHydrateMonthHeatmapMock,
	peekWarmLeanEntriesMock,
	warmDiskCacheForShellMock,
	warmDiskCacheStrictMock,
	peekScheduleFingerprintMock,
} = vi.hoisted(() => ({
	listPointSnapshotsMock: vi.fn(),
	mergeDueIndexMock: vi.fn(),
	tryGetCalendarShellMock: vi.fn(),
	tryHydrateMonthHeatmapMock: vi.fn(),
	peekWarmLeanEntriesMock: vi.fn(),
	warmDiskCacheForShellMock: vi.fn(),
	warmDiskCacheStrictMock: vi.fn(),
	peekScheduleFingerprintMock: vi.fn(),
}));

vi.mock("../IRCalendarBackgroundLoadCoordinator", () => ({
	getSharedIRCalendarBackgroundLoadCoordinator: () => ({
		runHeavyLoad: async (_owner: string, task: () => Promise<unknown>) =>
			task(),
	}),
}));

vi.mock("../IRCalendarDayIndexService", () => ({
	getSharedIRCalendarDayIndexService: () => ({
		warmDiskCache: vi.fn().mockResolvedValue(true),
		tryHydrateMonthHeatmap: tryHydrateMonthHeatmapMock,
		hasFreshProjectionForPriorityDates: vi.fn().mockResolvedValue(false),
		tryHydrateDateKeys: vi.fn().mockResolvedValue(null),
	}),
}));

vi.mock("../IRCalendarQueryService", () => ({
	getSharedIRCalendarQueryService: () => ({
		getSettingsFingerprint: () => "settings-fp",
		buildQueryCacheKeyForDeckIds: () => "__all__::__default__",
		tryGetCalendarShellFromDayIndex: tryGetCalendarShellMock,
		tryGetTier0CalendarResult: vi.fn().mockResolvedValue(null),
		tryGetStaleDiskCalendarResult: vi.fn().mockResolvedValue(null),
	}),
}));

vi.mock("../IRPointStorageService", () => ({
	getSharedIRPointStorageService: () => ({
		initialize: vi.fn().mockResolvedValue(undefined),
		listPointSnapshots: listPointSnapshotsMock,
		getPointFilesIndexRevision: vi.fn().mockResolvedValue("rev"),
		refreshPointFilesIndexFromVault: vi.fn().mockResolvedValue({
			scanned: 0,
			topicCount: 0,
			added: 0,
			updated: 0,
			removed: 0,
		}),
		normalizePointFileNamingForMaintenance: vi.fn().mockResolvedValue(undefined),
	}),
}));

vi.mock("../IRScheduleIndexService", () => ({
	getSharedIRScheduleIndexService: () => ({
		peekScheduleFingerprint: peekScheduleFingerprintMock,
		peekWarmLeanEntries: peekWarmLeanEntriesMock,
		peekWarmScheduleSources: vi.fn().mockResolvedValue(null),
		warmDiskCache: warmDiskCacheStrictMock,
		warmDiskCacheForShell: warmDiskCacheForShellMock,
		getScheduleSources: vi.fn(),
		reconcileStaleIndex: vi.fn().mockResolvedValue(false),
	}),
}));

vi.mock("../IRDueDateIndexService", () => ({
	getSharedIRDueDateIndexService: () => ({
		warmDiskCache: vi.fn().mockResolvedValue(true),
		isMemoryStoreEmpty: vi.fn().mockReturnValue(false),
		applyWarmLeanEntriesToMemory: vi.fn(),
		applyWarmScheduleSourcesToMemory: vi.fn(),
		rebuildFromWarmLeanEntries: vi.fn(),
		rebuildFromWarmScheduleSources: vi.fn(),
		getCalendarDuePointIdsForDate: vi.fn().mockResolvedValue([]),
	}),
}));

vi.mock("../IRDueDateDayHydrateService", async (importOriginal) => {
	const actual =
		await importOriginal<typeof import("../IRDueDateDayHydrateService")>();
	return {
		...actual,
		mergeDueIndexIntoPriorityProjection: mergeDueIndexMock,
	};
});

vi.mock("../IRStorageService", () => ({
	IRStorageService: class {
		initialize = vi.fn().mockResolvedValue(undefined);
		getCalendarProgress = vi.fn().mockResolvedValue({});
	},
}));

import { getSharedIRProjectionRuntime } from "../IRProjectionRuntime";

describe("IR cold-start scale regression", () => {
	const app = {} as import("obsidian").App;

	beforeEach(() => {
		vi.clearAllMocks();
		resetIRColdStartMetrics();
		getSharedIRProjectionRuntime(app).markStale();
		warmDiskCacheForShellMock.mockResolvedValue(true);
		warmDiskCacheStrictMock.mockResolvedValue(true);
		peekScheduleFingerprintMock.mockResolvedValue("schedule-fp");
		peekWarmLeanEntriesMock.mockResolvedValue(
			Array.from({ length: 3_000 }, (_, index) => ({
				id: `p-${index}`,
				kind: "chunk" as const,
				deckId: "deck-1",
				nextRepDate: 1,
				status: "new",
				title: `Point ${index}`,
				sourcePath: `Notes/${index}.md`,
				updatedAt: "2026-06-19T00:00:00.000Z",
				priority: 5,
				intervalDays: 1,
			})),
		);
		tryGetCalendarShellMock.mockResolvedValue({
			result: {
				materialsByDate: new Map([
					["2026-06-19", [{ id: "p-1" } as never]],
				]),
			},
			daySummaries: new Map([["2026-06-19", { totalCount: 1 }]]),
		});
		tryHydrateMonthHeatmapMock.mockResolvedValue(
			new Map([["2026-06", { "2026-06-19": 1 }]]),
		);
		mergeDueIndexMock.mockImplementation(
			async (
				_app: unknown,
				input: {
					materialsByDate: Map<string, unknown[]>;
					daySummaries: Map<string, unknown>;
				},
			) => ({
				materialsByDate: input.materialsByDate,
				daySummaries: input.daySummaries,
				filledDateKeys: [],
			}),
		);
		listPointSnapshotsMock.mockResolvedValue([]);
	});

	it("ensureReady with thousands of lean entries never scans snapshots", async () => {
		const runtime = getSharedIRProjectionRuntime(app);
		const startedAt = Date.now();
		const result = await runtime.ensureReady({
			minLevel: "R1_day",
			priorityDateKeys: ["2026-06-19"],
			monthKeys: ["2026-06"],
		});
		const elapsed = Date.now() - startedAt;

		expect(result.projection?.source).toBe("day_index");
		expect(listPointSnapshotsMock).not.toHaveBeenCalled();
		expect(mergeDueIndexMock).toHaveBeenCalledWith(
			app,
			expect.objectContaining({ allowPointSnapshotFallback: false }),
		);
		expect(getIRColdStartMetrics().snapshotReads).toBe(
			IR_OPEN_PATH_SNAPSHOT_READ_SLO,
		);
		expect(isOpenPathSnapshotReadWithinSlo()).toBe(true);
		expect(elapsed).toBeLessThan(IR_SHELL_READY_SLO_MS);
		expect(isShellReadyWithinSlo()).toBe(true);
	});
});
