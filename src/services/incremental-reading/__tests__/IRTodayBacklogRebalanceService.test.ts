import { describe, expect, it } from "vitest";
import type { IRChunkFileData } from "../../../types/ir-types";
import { DEFAULT_IR_BLOCK_META, DEFAULT_IR_BLOCK_STATS } from "../../../types/ir-types";
import { FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE } from "../IRFolderSubscriptionAdmissionService";
import {
	addDaysToDateKey,
	applyTodayBacklogMoveToPending,
	applyTodayBacklogSpreadToDate,
	dateKeyToLocalStartMs,
	selectTodayBacklogRebalancePlan,
} from "../IRTodayBacklogRebalanceService";

function makeChunk(
	partial: Partial<IRChunkFileData> & { chunkId: string },
): IRChunkFileData {
	return {
		chunkId: partial.chunkId,
		sourceId: partial.sourceId || `source-${partial.chunkId}`,
		filePath: partial.filePath || `Inbox/${partial.chunkId}.md`,
		deckIds: partial.deckIds || ["deck-a"],
		topicIds: partial.topicIds || ["deck-a"],
		deckTag: partial.deckTag || "#IR_deck_A",
		topicTag: partial.topicTag || "#IR_deck_A",
		scheduleStatus: partial.scheduleStatus || "new",
		nextRepDate: partial.nextRepDate ?? Date.parse("2026-07-28T00:00:00"),
		intervalDays: partial.intervalDays ?? 1,
		priorityUi: partial.priorityUi ?? 5,
		priorityEff: partial.priorityEff ?? 5,
		createdAt: partial.createdAt ?? 1,
		updatedAt: partial.updatedAt ?? 1,
		stats: partial.stats || { ...DEFAULT_IR_BLOCK_STATS },
		meta: {
			...DEFAULT_IR_BLOCK_META,
			...(partial.meta || {}),
		},
	};
}

describe("IRTodayBacklogRebalanceService", () => {
	const todayStartMs = Date.parse("2026-07-28T00:00:00");
	const todayDateKey = "2026-07-28";

	it("无序列时：保留日容量内高优先级项，超额分散到未来日，并保护手动钉住", () => {
		const chunks = [
			makeChunk({
				chunkId: "pinned",
				priorityUi: 1,
				meta: { manualSchedulePinnedDateKey: todayDateKey },
			}),
			makeChunk({ chunkId: "high", priorityUi: 9, createdAt: 1 }),
			makeChunk({ chunkId: "mid", priorityUi: 5, createdAt: 2 }),
			makeChunk({ chunkId: "low", priorityUi: 2, createdAt: 3 }),
			makeChunk({
				chunkId: "pending-already",
				nextRepDate: FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE,
				meta: { pendingFolderAdmission: true },
			}),
		];

		// pinned 占 1 条/5 分钟；预算 15 分钟 → 还可放 2 条典型新材料；条数软顶 15
		const plan = selectTodayBacklogRebalancePlan({
			chunks,
			todayStartMs,
			todayDateKey,
			dailyTimeBudgetMinutes: 15,
			dailyReadingPointCap: 15,
			typicalNewItemMinutes: 5,
		});

		expect(plan.protectedPinned.map((c) => c.chunkId)).toEqual(["pinned"]);
		expect(plan.keep.map((c) => c.chunkId)).toEqual(["pinned", "high", "mid"]);
		expect(plan.spreadCount).toBe(1);
		expect(plan.spreadDayCount).toBe(1);
		expect(plan.spreadByDateKey.get(addDaysToDateKey(todayDateKey, 1))?.map((c) => c.chunkId)).toEqual([
			"low",
		]);
		expect(plan.moveToPending).toEqual([]);
		expect(plan.todayOccupiedBefore).toBe(4);
	});

	it("同批导入序列：优先保留靠前项，靠后项先分散到未来日", () => {
		const group = "md-batch:import-1";
		const chunks = [
			makeChunk({
				chunkId: "ch-01",
				priorityUi: 3,
				meta: {
					sourceSequenceGroup: group,
					sourceSequenceOrder: 1,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
				},
			}),
			makeChunk({
				chunkId: "ch-02",
				priorityUi: 4,
				meta: {
					sourceSequenceGroup: group,
					sourceSequenceOrder: 2,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
				},
			}),
			makeChunk({
				chunkId: "ch-09",
				priorityUi: 9,
				meta: {
					sourceSequenceGroup: group,
					sourceSequenceOrder: 9,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
				},
			}),
			makeChunk({
				chunkId: "ch-10",
				priorityUi: 8,
				meta: {
					sourceSequenceGroup: group,
					sourceSequenceOrder: 10,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
				},
			}),
		];

		const plan = selectTodayBacklogRebalancePlan({
			chunks,
			todayStartMs,
			todayDateKey,
			dailyTimeBudgetMinutes: 10,
			dailyReadingPointCap: 15,
			typicalNewItemMinutes: 5,
		});

		expect(plan.keep.map((c) => c.chunkId)).toEqual(["ch-01", "ch-02"]);
		expect(plan.spreadCount).toBe(2);
		expect(
			plan.spreadByDateKey.get(addDaysToDateKey(todayDateKey, 1))?.map((c) => c.chunkId),
		).toEqual(["ch-09", "ch-10"]);
		expect(plan.moveToPending).toEqual([]);
	});

	it("与月历同口径：序列锚在今天但 nextRepDate 已在未来的项仍计入今日积压", () => {
		const chunks = [
			makeChunk({
				chunkId: "due-today",
				priorityUi: 8,
				nextRepDate: todayStartMs,
			}),
			makeChunk({
				chunkId: "anchored-today-future-due",
				priorityUi: 3,
				nextRepDate: Date.parse("2026-08-05T00:00:00"),
				meta: {
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
				},
			}),
			makeChunk({
				chunkId: "future-only",
				priorityUi: 9,
				nextRepDate: Date.parse("2026-08-05T00:00:00"),
			}),
		];

		const plan = selectTodayBacklogRebalancePlan({
			chunks,
			todayStartMs,
			todayDateKey,
			dailyTimeBudgetMinutes: 5,
			dailyReadingPointCap: 1,
			typicalNewItemMinutes: 5,
		});

		expect(plan.todayOccupiedBefore).toBe(2);
		expect(plan.keep.map((c) => c.chunkId)).toEqual(["due-today"]);
		expect(plan.spreadCount).toBe(1);
		expect(
			plan.spreadByDateKey.get(addDaysToDateKey(todayDateKey, 1))?.map((c) => c.chunkId),
		).toEqual(["anchored-today-future-due"]);
	});

	it("超额按日容量填满多天，超过窗口进待放出", () => {
		const chunks = Array.from({ length: 10 }, (_, index) =>
			makeChunk({
				chunkId: `item-${index + 1}`,
				priorityUi: 10 - index,
				createdAt: index + 1,
			}),
		);

		const plan = selectTodayBacklogRebalancePlan({
			chunks,
			todayStartMs,
			todayDateKey,
			dailyTimeBudgetMinutes: 10,
			dailyReadingPointCap: 15,
			typicalNewItemMinutes: 5,
			maxSpreadHorizonDays: 2,
		});

		// fullDayQuota = min(15, floor(10/5)) = 2；今天可留 2，未来 2 天最多 4，其余进 pending
		expect(plan.keep.length).toBe(2);
		expect(plan.fullDayQuota).toBe(2);
		expect(plan.spreadCount).toBe(4);
		expect(plan.spreadDayCount).toBe(2);
		expect(plan.moveToPending.length).toBe(4);
		expect(
			plan.spreadByDateKey.get(addDaysToDateKey(todayDateKey, 1))?.map((c) => c.chunkId),
		).toEqual(["item-3", "item-4"]);
		expect(
			plan.spreadByDateKey.get(addDaysToDateKey(todayDateKey, 2))?.map((c) => c.chunkId),
		).toEqual(["item-5", "item-6"]);
		expect(plan.moveToPending.map((c) => c.chunkId)).toEqual([
			"item-7",
			"item-8",
			"item-9",
			"item-10",
		]);
	});

	it("分散到具体日时写入该日 due，并清除今日钉/锚与待放出标记", () => {
		const targetDateKey = addDaysToDateKey(todayDateKey, 3);
		const spread = applyTodayBacklogSpreadToDate(
			makeChunk({
				chunkId: "spread-me",
				scheduleStatus: "scheduled",
				meta: {
					sourceSequenceGroup: "md-batch:import-1",
					sourceSequenceOrder: 4,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
					manualSchedulePinnedDateKey: todayDateKey,
					pendingFolderAdmission: true,
				},
			}),
			{ dateStartMs: dateKeyToLocalStartMs(targetDateKey), nowMs: 123 },
		);

		expect(spread.nextRepDate).toBe(dateKeyToLocalStartMs(targetDateKey));
		expect(spread.updatedAt).toBe(123);
		expect(spread.meta.sourceSequenceGroup).toBe("md-batch:import-1");
		expect(spread.meta.sourceSequenceOrder).toBe(4);
		expect(spread.meta.sourceSequenceLocked).toBeUndefined();
		expect(spread.meta.sourceSequenceAnchorDateKey).toBeUndefined();
		expect(spread.meta.manualSchedulePinnedDateKey).toBeUndefined();
		expect(spread.meta.pendingFolderAdmission).toBeUndefined();
	});

	it("移入待放出时清除今日钉锁，但保留原导入序列元数据与调度状态", () => {
		const moved = applyTodayBacklogMoveToPending(
			makeChunk({
				chunkId: "overflow",
				scheduleStatus: "scheduled",
				priorityUi: 4,
				meta: {
					sourceSequenceGroup: "md-batch:import-1",
					sourceSequenceOrder: 7,
					sourceSequenceLocked: true,
					sourceSequenceAnchorDateKey: todayDateKey,
					manualSchedulePinnedDateKey: todayDateKey,
				},
			}),
		);

		expect(moved.meta.pendingFolderAdmission).toBe(true);
		expect(moved.meta.sourceSequenceGroup).toBe("md-batch:import-1");
		expect(moved.meta.sourceSequenceOrder).toBe(7);
		expect(moved.meta.sourceSequenceLocked).toBeUndefined();
		expect(moved.meta.sourceSequenceAnchorDateKey).toBeUndefined();
		expect(moved.meta.manualSchedulePinnedDateKey).toBeUndefined();
		expect(moved.scheduleStatus).toBe("scheduled");
		expect(moved.nextRepDate).toBe(
			FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE,
		);
	});
});
