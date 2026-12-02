import { beforeEach, describe, expect, it, vi } from "vitest";

const addCalendarCompletionMock = vi.fn();
const initializeMock = vi.fn();
const recomputeMock = vi.fn();
const scheduleCalendarReconcileMock = vi.fn();

vi.mock("../../IRStorageService", () => ({
	IRStorageService: class {
		initialize = initializeMock;
		addCalendarCompletion = addCalendarCompletionMock;
	},
}));

vi.mock("../../IRScheduleRefreshService", () => ({
	getLocalTodayDateKey: () => "2026-10-28",
	recomputeAndBroadcastIRData: (...args: unknown[]) => recomputeMock(...args),
}));

vi.mock("../../IRRefreshScheduler", () => ({
	getSharedIRRefreshScheduler: () => ({
		scheduleCalendarReconcile: scheduleCalendarReconcileMock,
	}),
}));

vi.mock("../../IRProjectionRuntime", () => ({
	getSharedIRProjectionRuntime: () => ({
		subscribe: () => () => undefined,
	}),
}));

vi.mock("../../IRCalendarProjectionUtils", () => ({
	mergePriorityDateKeys: (...keys: Array<string[] | undefined>) => {
		const out = new Set<string>();
		for (const group of keys) {
			for (const key of group || []) {
				const normalized = String(key || "").trim();
				if (normalized) out.add(normalized);
			}
		}
		return Array.from(out);
	},
}));

describe("IRWorkbenchScheduleRefreshBridge", () => {
	beforeEach(() => {
		addCalendarCompletionMock.mockReset();
		initializeMock.mockReset();
		recomputeMock.mockReset();
		scheduleCalendarReconcileMock.mockReset();
		initializeMock.mockResolvedValue(undefined);
		addCalendarCompletionMock.mockResolvedValue(undefined);
		recomputeMock.mockResolvedValue({ generatedAt: 1 });
	});

	it("marks calendar-progress completion before refreshing projection", async () => {
		const {
			refreshIRAfterWorkbenchScheduleMutation,
		} = await import("../IRWorkbenchScheduleRefreshBridge");

		await refreshIRAfterWorkbenchScheduleMutation(
			{} as any,
			"schedule_menu",
			{
				deckIds: ["deck-1"],
				markCompletedItemId: "chunk-abc",
				extraPriorityDateKeys: ["2026-11-01"],
			},
		);

		expect(initializeMock).toHaveBeenCalled();
		expect(addCalendarCompletionMock).toHaveBeenCalledWith(
			"2026-10-28",
			"chunk-abc",
		);
		expect(recomputeMock).toHaveBeenCalledWith(
			{},
			"schedule_menu",
			expect.objectContaining({
				deckIds: ["deck-1"],
				priorityDateKeys: expect.arrayContaining([
					"2026-10-28",
					"2026-11-01",
				]),
			}),
		);
		expect(addCalendarCompletionMock.mock.invocationCallOrder[0]).toBeLessThan(
			recomputeMock.mock.invocationCallOrder[0],
		);
	});

	it("skips calendar completion when item id is absent", async () => {
		const {
			refreshIRAfterWorkbenchScheduleMutation,
		} = await import("../IRWorkbenchScheduleRefreshBridge");

		await refreshIRAfterWorkbenchScheduleMutation({} as any, "complete_block", {
			deckIds: ["deck-1"],
		});

		expect(addCalendarCompletionMock).not.toHaveBeenCalled();
		expect(recomputeMock).toHaveBeenCalled();
	});
});
