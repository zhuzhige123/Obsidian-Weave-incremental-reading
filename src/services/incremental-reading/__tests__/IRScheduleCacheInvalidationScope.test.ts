import { beforeEach, describe, expect, it, vi } from "vitest";

const invalidateAllScopesMock = vi.fn().mockResolvedValue(undefined);
const invalidateDateKeysMock = vi.fn().mockResolvedValue(undefined);
const workspaceInvalidateMock = vi.fn();
const analyticsInvalidateMock = vi.fn();
const scheduleIndexInvalidateMock = vi.fn();
const impactInvalidateMock = vi.fn();
const markStaleMock = vi.fn();
const markBootstrapStaleMock = vi.fn();

vi.mock("../IRCalendarDayIndexService", () => ({
	getSharedIRCalendarDayIndexService: () => ({
		invalidateAllScopes: invalidateAllScopesMock,
		invalidateDateKeys: invalidateDateKeysMock,
	}),
}));

vi.mock("../IRWorkspaceSnapshotService", () => ({
	getSharedIRWorkspaceSnapshotService: () => ({
		invalidate: workspaceInvalidateMock,
	}),
}));

vi.mock("../IRAnalyticsService", () => ({
	getSharedIRAnalyticsService: () => ({
		invalidateSnapshotCache: analyticsInvalidateMock,
	}),
}));

vi.mock("../IRScheduleIndexService", () => ({
	getSharedIRScheduleIndexService: () => ({
		invalidate: scheduleIndexInvalidateMock,
	}),
}));

vi.mock("../IRScheduleImpactPreviewCoordinator", () => ({
	getSharedIRScheduleImpactPreviewCoordinator: () => ({
		invalidate: impactInvalidateMock,
	}),
}));

vi.mock("../IRProjectionRuntime", () => ({
	getSharedIRProjectionRuntime: () => ({
		markStale: markStaleMock,
	}),
}));

vi.mock("../IRRefreshScheduler", () => ({
	getSharedIRRefreshScheduler: () => ({
		markBootstrapStale: markBootstrapStaleMock,
	}),
}));

vi.mock("../IRPointStorageService", () => ({
	getSharedIRPointStorageService: () => ({
		initialize: vi.fn(),
	}),
}));

vi.mock("../../../utils/logger", () => ({
	logger: {
		debug: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		info: vi.fn(),
	},
}));

import { IRCalendarQueryService } from "../IRCalendarQueryService";
import { IRStorageService } from "../IRStorageService";

describe("IRCalendarQueryService.invalidate dayIndex modes", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("defaults to wiping all day-index scopes", () => {
		const service = new IRCalendarQueryService({} as any);
		service.invalidate();
		expect(invalidateAllScopesMock).toHaveBeenCalledTimes(1);
		expect(invalidateDateKeysMock).not.toHaveBeenCalled();
	});

	it("invalidates only priority date keys when provided", () => {
		const service = new IRCalendarQueryService({} as any);
		service.invalidate({
			priorityDateKeys: ["2026-05-29", "2026-05-30"],
			cacheKey: "deck-a",
		});
		expect(invalidateAllScopesMock).not.toHaveBeenCalled();
		expect(invalidateDateKeysMock).toHaveBeenCalledWith("deck-a", [
			"2026-05-29",
			"2026-05-30",
		]);
	});

	it("can skip day-index mutation entirely", () => {
		const service = new IRCalendarQueryService({} as any);
		service.invalidate({ dayIndex: "none" });
		expect(invalidateAllScopesMock).not.toHaveBeenCalled();
		expect(invalidateDateKeysMock).not.toHaveBeenCalled();
	});
});

describe("IRStorageService.invalidateScheduleRuntimeCaches scopes", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("full scope marks projection/bootstrap stale and wipes day index via query", () => {
		const service = new IRStorageService({} as any);
		service.invalidateScheduleRuntimeCaches();
		expect(scheduleIndexInvalidateMock).toHaveBeenCalledTimes(1);
		expect(workspaceInvalidateMock).toHaveBeenCalledTimes(1);
		expect(analyticsInvalidateMock).toHaveBeenCalledTimes(1);
		expect(impactInvalidateMock).toHaveBeenCalledTimes(1);
		expect(markStaleMock).toHaveBeenCalledTimes(1);
		expect(markBootstrapStaleMock).toHaveBeenCalledTimes(1);
		expect(invalidateAllScopesMock).toHaveBeenCalledTimes(1);
	});

	it("content scope skips bootstrap/day wipe unless date keys given", () => {
		const service = new IRStorageService({} as any);
		service.invalidateScheduleRuntimeCaches({ scope: "content" });
		expect(scheduleIndexInvalidateMock).toHaveBeenCalledTimes(1);
		expect(markStaleMock).not.toHaveBeenCalled();
		expect(markBootstrapStaleMock).not.toHaveBeenCalled();
		expect(invalidateAllScopesMock).not.toHaveBeenCalled();
		expect(invalidateDateKeysMock).not.toHaveBeenCalled();
	});

	it("soft scope skips schedule index and can target day keys", () => {
		const service = new IRStorageService({} as any);
		service.invalidateScheduleRuntimeCaches({
			scope: "soft",
			priorityDateKeys: ["2026-05-29"],
		});
		expect(scheduleIndexInvalidateMock).not.toHaveBeenCalled();
		expect(markStaleMock).not.toHaveBeenCalled();
		expect(invalidateDateKeysMock).toHaveBeenCalled();
		expect(invalidateAllScopesMock).not.toHaveBeenCalled();
	});
});
