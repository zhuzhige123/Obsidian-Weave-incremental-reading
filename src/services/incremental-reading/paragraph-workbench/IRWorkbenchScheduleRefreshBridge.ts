import type { App } from "obsidian";
import { mergePriorityDateKeys } from "../IRCalendarProjectionUtils";
import { getSharedIRProjectionRuntime } from "../IRProjectionRuntime";
import { getSharedIRRefreshScheduler } from "../IRRefreshScheduler";
import type { ScheduleRecomputeReason } from "../IRScheduleKernel";
import {
	getLocalTodayDateKey,
	recomputeAndBroadcastIRData,
} from "../IRScheduleRefreshService";
import { IRStorageService } from "../IRStorageService";
import { logger } from "../../../utils/logger";

export type IRWorkbenchScheduleRefreshOptions = {
	deckIds?: string[];
	/** 改期目标日等额外优先日期（会与今日合并去重） */
	extraPriorityDateKeys?: string[];
	/**
	 * Mark this reading-point id as session-completed for today
	 * (same calendar-progress source the materials list uses).
	 */
	markCompletedItemId?: string;
	/** Override completion date key; defaults to local today. */
	completionDateKey?: string;
};

/**
 * Persist materials-list "completed for day" state before projection refresh.
 * Calendar sidebar reads this from calendar-progress.json via processedChunkIds.
 */
export async function markWorkbenchReadingPointCompletedForDay(
	app: App,
	itemId: string,
	dateKey: string = getLocalTodayDateKey(),
): Promise<string | null> {
	const normalizedId = String(itemId || "").trim();
	const normalizedDateKey = String(dateKey || "").trim() || getLocalTodayDateKey();
	if (!normalizedId) {
		return null;
	}
	try {
		const storage = new IRStorageService(app);
		await storage.initialize();
		await storage.addCalendarCompletion(normalizedDateKey, normalizedId);
		return normalizedDateKey;
	} catch (error) {
		logger.warn(
			"[IRWorkbenchScheduleRefreshBridge] mark calendar completion failed:",
			error,
		);
		return null;
	}
}

/**
 * 段落工作台调度/完成突变后的统一刷新入口。
 * 与月历材料列表共用 calendar-progress「当日已完成」真源。
 */
export async function refreshIRAfterWorkbenchScheduleMutation(
	app: App,
	reason: ScheduleRecomputeReason,
	options?: IRWorkbenchScheduleRefreshOptions,
): Promise<void> {
	const deckIds = options?.deckIds
		?.map((id) => String(id || "").trim())
		.filter(Boolean);
	const todayKey = getLocalTodayDateKey();
	const completionDateKey = String(options?.completionDateKey || "").trim() || todayKey;
	const markCompletedItemId = String(options?.markCompletedItemId || "").trim();

	if (markCompletedItemId) {
		await markWorkbenchReadingPointCompletedForDay(
			app,
			markCompletedItemId,
			completionDateKey,
		);
	}

	const priorityDateKeys = mergePriorityDateKeys(
		options?.extraPriorityDateKeys,
		[todayKey, completionDateKey],
	);

	await recomputeAndBroadcastIRData(app, reason, {
		deckIds,
		priorityDateKeys,
	});

	getSharedIRRefreshScheduler(app).scheduleCalendarReconcile({
		deckIds,
		priorityDateKeys,
		forceRecompute: false,
		reason: `workbench-${reason}`,
	});
}

export function dateToLocalDateKey(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/**
 * 工作台订阅投影 patch：月历/后台 reconcile 完成后刷新队列计数。
 * 不迁移 `resolveTopicQueueProgress` 读路径；仅在外部调度变更时同步 UI 数字。
 */
export function subscribeIRWorkbenchProjectionRefresh(
	app: App,
	onRefresh: () => void,
	getTopicId?: () => string | undefined,
): () => void {
	return getSharedIRProjectionRuntime(app).subscribe((patch) => {
		if (patch.reconcileFailed) {
			return;
		}

		const topicId = String(getTopicId?.() || "").trim();
		if (topicId && patch.deckIds?.length) {
			const deckIds = patch.deckIds
				.map((id) => String(id || "").trim())
				.filter(Boolean);
			if (deckIds.length > 0 && !deckIds.includes(topicId)) {
				return;
			}
		}

		onRefresh();
	});
}
