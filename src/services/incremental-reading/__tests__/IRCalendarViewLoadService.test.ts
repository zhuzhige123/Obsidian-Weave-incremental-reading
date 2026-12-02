import { beforeEach, describe, expect, it, vi } from "vitest";

const hydrateMonthMock = vi.fn();
const hydratePriorityMock = vi.fn();
const shouldSkipMock = vi.fn();
const getCalendarQueryResultMock = vi.fn();
const tryGetTier0Mock = vi.fn();
const runHeavyLoadMock = vi.fn();

const ensureReadyMock = vi.fn();

vi.mock("../IRProjectionRuntime", () => ({
	getSharedIRProjectionRuntime: () => ({
		ensureReady: ensureReadyMock,
		hydrateMonthHeatmapFromProjection: hydrateMonthMock,
		hydratePriorityDatesFromProjection: hydratePriorityMock,
		shouldSkipBackgroundReconcile: shouldSkipMock,
		preloadColdStartCaches: vi.fn().mockResolvedValue(undefined),
		markStale: vi.fn(),
	}),
}));

vi.mock("../IRCalendarQueryService", () => ({
	getSharedIRCalendarQueryService: () => ({
		tryGetTier0CalendarResult: tryGetTier0Mock,
		getCalendarQueryResult: getCalendarQueryResultMock,
	}),
}));

vi.mock("../IRCalendarBackgroundLoadCoordinator", () => ({
	getSharedIRCalendarBackgroundLoadCoordinator: () => ({
		runHeavyLoad: runHeavyLoadMock,
	}),
}));

import {
	hydrateIRCalendarMonthHeatmap,
	loadIRCalendarView,
} from "../IRCalendarViewLoadService";

describe("IRCalendarViewLoadService", () => {
	const app = {} as import("obsidian").App;

	beforeEach(() => {
		vi.clearAllMocks();
		ensureReadyMock.mockResolvedValue({
			level: "R2_month",
			monthHeatmap: new Map([["2026-06", { "2026-06-19": 3 }]]),
			projection: {
				materialsByDate: new Map([["2026-06-19", [{ id: "p1" } as never]]]),
				daySummaries: new Map([["2026-06-19", { totalCount: 1 }]]),
				source: "day_index",
			},
		});
		hydrateMonthMock.mockResolvedValue(
			new Map([["2026-06", { "2026-06-19": 3 }]]),
		);
		hydratePriorityMock.mockResolvedValue({
			materialsByDate: new Map([["2026-06-19", [{ id: "p1" } as never]]]),
			daySummaries: new Map([["2026-06-19", { totalCount: 1 }]]),
			source: "day_index",
		});
		shouldSkipMock.mockResolvedValue(true);
		tryGetTier0Mock.mockResolvedValue(null);
		runHeavyLoadMock.mockImplementation(
			async (_owner: string, task: () => Promise<unknown>) => task(),
		);
	});

	it("returns shell_only when projection exists without awaiting skip gate", async () => {
		shouldSkipMock.mockResolvedValue(false);

		const result = await loadIRCalendarView(app, {
			priorityDateKeys: ["2026-06-19"],
			monthKeys: ["2026-06"],
		});

		expect(result.phase).toBe("shell_only");
		expect(result.projectionHydrate?.source).toBe("day_index");
		// 壳路径禁止 await shouldSkip（会挡首屏）；对账交给侧栏后台。
		expect(shouldSkipMock).not.toHaveBeenCalled();
		expect(tryGetTier0Mock).not.toHaveBeenCalled();
		expect(getCalendarQueryResultMock).not.toHaveBeenCalled();
	});

	it("returns shell_only when projection is ready", async () => {
		const result = await loadIRCalendarView(app, {
			priorityDateKeys: ["2026-06-19"],
			monthKeys: ["2026-06"],
		});

		expect(result.phase).toBe("shell_only");
		expect(result.projectionHydrate?.source).toBe("day_index");
		expect(result.fastQuery).toBeNull();
		expect(result.tier0).toBeNull();
		expect(shouldSkipMock).not.toHaveBeenCalled();
		expect(tryGetTier0Mock).not.toHaveBeenCalled();
	});

	it("hydrates month heatmap via projection runtime", async () => {
		const heatmap = await hydrateIRCalendarMonthHeatmap(app, undefined, [
			"2026-06",
		]);
		expect(heatmap?.get("2026-06")).toEqual({ "2026-06-19": 3 });
		expect(hydrateMonthMock).toHaveBeenCalledWith(undefined, ["2026-06"]);
	});

	it("does not return shell_only with null projection", async () => {
		ensureReadyMock.mockResolvedValue({
			level: "R0_shell",
			monthHeatmap: new Map([["2026-06", { "2026-06-19": 3 }]]),
			projection: null,
		});
		tryGetTier0Mock.mockResolvedValue(null);

		const result = await loadIRCalendarView(app, {
			priorityDateKeys: ["2026-06-19"],
			monthKeys: ["2026-06"],
		});

		expect(result.phase).toBe("empty");
		expect(result.projectionHydrate).toBeNull();
		expect(tryGetTier0Mock).toHaveBeenCalled();
		expect(shouldSkipMock).not.toHaveBeenCalled();
	});
});
