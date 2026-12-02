import type { App } from "obsidian";
import type { IRBlockMeta, IRChunkFileData } from "../../types/ir-types";
import { normalizeChunkForRuntime } from "../../utils/ir-topic-compat";
import { logger } from "../../utils/logger";
import { resolveCalendarDisplayDateKey } from "./IRCalendarCommittedDueMaterials";
import {
	DEFAULT_DAILY_TIME_BUDGET_MINUTES,
	DEFAULT_TYPICAL_NEW_ITEM_MINUTES,
	estimateLoadMinutesFromReadingStats,
	resolveRemainingDailyAdmissionQuota,
} from "./IRDailyLoadAllocator";
import {
	formatDueDateKeyFromTimestamp,
	getSharedIRDueDateIndexService,
} from "./IRDueDateIndexService";
import {
	FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE,
	isFolderSubscriptionChunkPendingAdmission,
} from "./IRFolderSubscriptionAdmissionService";
import { IREpubBookmarkTaskService } from "./IREpubBookmarkTaskService";
import {
	buildLegacyChunkFromPointSnapshot,
	getStoredPointKind,
	isLegacyBlockPointSnapshot,
} from "./IRLegacyTaskCompatAdapter";
import { IRPdfBookmarkTaskService } from "./IRPdfBookmarkTaskService";
import { IRPointStorageService } from "./IRPointStorageService";
import { IRStorageService } from "./IRStorageService";

/** 超额项分散到未来日历的最大天数；超出部分进待放出安全阀。 */
export const MAX_TODAY_BACKLOG_SPREAD_HORIZON_DAYS = 30;

function isInactiveScheduleStatus(status: string): boolean {
	const normalized = String(status || "")
		.trim()
		.toLowerCase();
	return (
		normalized === "removed" ||
		normalized === "done" ||
		normalized === "suspended" ||
		normalized === "archived"
	);
}

function formatDateKey(date: Date): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
		2,
		"0",
	)}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseDateKeyToLocalDate(dateKey: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || "").trim());
	if (!match) {
		return null;
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
		return null;
	}
	const date = new Date(year, month - 1, day);
	date.setHours(0, 0, 0, 0);
	return date;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
	const base = parseDateKeyToLocalDate(dateKey);
	if (!base) {
		return dateKey;
	}
	base.setDate(base.getDate() + days);
	return formatDateKey(base);
}

export function dateKeyToLocalStartMs(dateKey: string): number {
	const date = parseDateKeyToLocalDate(dateKey);
	return date ? date.getTime() : 0;
}

function readSequenceGroup(chunk: IRChunkFileData): string {
	return String(chunk.meta?.sourceSequenceGroup || "").trim();
}

function readSequenceOrder(chunk: IRChunkFileData): number {
	const order = Number(chunk.meta?.sourceSequenceOrder || 0);
	return Number.isFinite(order) && order > 0 ? order : 0;
}

/**
 * 与月历「今日列表」同口径：钉日 / 序列锚点 / 承诺 due / 逾期滚入今天。
 * 仅看 nextRepDate<=今天会漏掉「仍挂在今日列表、但磁盘 due 已挪到未来」的项。
 */
export function chunkAppearsOnTodayCalendar(
	chunk: IRChunkFileData,
	todayDateKey: string,
): boolean {
	if (isFolderSubscriptionChunkPendingAdmission(chunk)) {
		return false;
	}
	if (isInactiveScheduleStatus(String(chunk.scheduleStatus || ""))) {
		return false;
	}
	const meta = chunk.meta || {};
	const nextRepDate = Number(chunk.nextRepDate || 0);
	const displayDateKey = resolveCalendarDisplayDateKey(
		{
			manualSchedulePinnedDateKey: String(
				meta.manualSchedulePinnedDateKey || "",
			).trim() || undefined,
			sourceSequenceLocked: meta.sourceSequenceLocked === true,
			sourceSequenceAnchorDateKey: String(
				meta.sourceSequenceAnchorDateKey || "",
			).trim() || undefined,
			committedNextRepDate: nextRepDate > 0 ? nextRepDate : undefined,
			nextRepDate,
			scheduleStatus: String(chunk.scheduleStatus || ""),
		},
		todayDateKey,
	);
	return displayDateKey === todayDateKey;
}

function isManuallyPinnedToToday(
	chunk: IRChunkFileData,
	todayDateKey: string,
): boolean {
	return (
		String(chunk.meta?.manualSchedulePinnedDateKey || "").trim() ===
		todayDateKey
	);
}

/**
 * 今日积压「保留优先」排序：越靠前越应留在今天。
 *
 * - 同一导入/源序列组内：按 sourceSequenceOrder 升序（保住阅读进度前沿）
 * - 跨组或无序列：再按优先级、due、创建时间
 */
export function compareTodayBacklogChunksForKeep(
	left: IRChunkFileData,
	right: IRChunkFileData,
): number {
	const leftGroup = readSequenceGroup(left);
	const rightGroup = readSequenceGroup(right);
	const leftOrder = readSequenceOrder(left);
	const rightOrder = readSequenceOrder(right);

	if (leftGroup && leftGroup === rightGroup && leftOrder > 0 && rightOrder > 0) {
		if (leftOrder !== rightOrder) {
			return leftOrder - rightOrder;
		}
	}

	const leftPriority = Number(left.priorityUi ?? left.priorityEff ?? 0);
	const rightPriority = Number(right.priorityUi ?? right.priorityEff ?? 0);
	if (rightPriority !== leftPriority) {
		return rightPriority - leftPriority;
	}

	if (leftOrder !== rightOrder && leftOrder > 0 && rightOrder > 0) {
		return leftOrder - rightOrder;
	}

	const nextRepDiff =
		Number(left.nextRepDate || 0) - Number(right.nextRepDate || 0);
	if (nextRepDiff !== 0) {
		return nextRepDiff;
	}

	const createdDiff = Number(left.createdAt || 0) - Number(right.createdAt || 0);
	if (createdDiff !== 0) {
		return createdDiff;
	}

	return String(left.chunkId || "").localeCompare(
		String(right.chunkId || ""),
		"zh-CN",
	);
}

export type TodayBacklogSpreadByDate = Map<string, IRChunkFileData[]>;

export interface TodayBacklogRebalancePlan {
	keep: IRChunkFileData[];
	/** 按目标日分散的超额项（不含待放出）。 */
	spreadByDateKey: TodayBacklogSpreadByDate;
	/** 超过最大分散窗口后的安全阀。 */
	moveToPending: IRChunkFileData[];
	protectedPinned: IRChunkFileData[];
	todayOccupiedBefore: number;
	keepQuota: number;
	/** 未来分散占用的天数（不含今天）。 */
	spreadDayCount: number;
	/** 分散到未来日期的条数合计。 */
	spreadCount: number;
	fullDayQuota: number;
}

function resolveFullDayAdmitQuota(options: {
	dailyTimeBudgetMinutes: number;
	dailyReadingPointCap: number;
	maxEstimatedMinutesPerItem?: number;
	typicalNewItemMinutes?: number;
}): number {
	return resolveRemainingDailyAdmissionQuota({
		dailyTimeBudgetMinutes: options.dailyTimeBudgetMinutes,
		dailyReadingPointCap: options.dailyReadingPointCap,
		todayOccupiedCount: 0,
		todayOccupiedMinutes: 0,
		maxEstimatedMinutesPerItem: options.maxEstimatedMinutesPerItem,
		typicalNewItemMinutes:
			options.typicalNewItemMinutes ?? DEFAULT_TYPICAL_NEW_ITEM_MINUTES,
	}).admitCount;
}

export function selectTodayBacklogRebalancePlan(options: {
	chunks: IRChunkFileData[];
	todayStartMs: number;
	todayDateKey: string;
	dailyTimeBudgetMinutes: number;
	dailyReadingPointCap: number;
	maxEstimatedMinutesPerItem?: number;
	typicalNewItemMinutes?: number;
	maxSpreadHorizonDays?: number;
}): TodayBacklogRebalancePlan {
	const maxSpreadHorizonDays = Math.max(
		1,
		Math.round(
			Number(options.maxSpreadHorizonDays) || MAX_TODAY_BACKLOG_SPREAD_HORIZON_DAYS,
		),
	);

	const todayItems = options.chunks
		.filter((chunk) =>
			chunkAppearsOnTodayCalendar(chunk, options.todayDateKey),
		)
		.sort(compareTodayBacklogChunksForKeep);

	const protectedPinned = todayItems.filter((chunk) =>
		isManuallyPinnedToToday(chunk, options.todayDateKey),
	);
	const movable = todayItems.filter(
		(chunk) => !isManuallyPinnedToToday(chunk, options.todayDateKey),
	);

	const protectedMinutes = protectedPinned.reduce(
		(sum, chunk) =>
			sum +
			estimateLoadMinutesFromReadingStats(
				chunk.stats,
				options.maxEstimatedMinutesPerItem,
			),
		0,
	);

	const todayQuota = resolveRemainingDailyAdmissionQuota({
		dailyTimeBudgetMinutes: options.dailyTimeBudgetMinutes,
		dailyReadingPointCap: options.dailyReadingPointCap,
		todayOccupiedCount: protectedPinned.length,
		todayOccupiedMinutes: protectedMinutes,
		maxEstimatedMinutesPerItem: options.maxEstimatedMinutesPerItem,
		typicalNewItemMinutes:
			options.typicalNewItemMinutes ?? DEFAULT_TYPICAL_NEW_ITEM_MINUTES,
	});

	const keepFromMovable = movable.slice(0, todayQuota.admitCount);
	const excess = movable.slice(todayQuota.admitCount);

	const fullDayQuota = Math.max(
		1,
		resolveFullDayAdmitQuota({
			dailyTimeBudgetMinutes: options.dailyTimeBudgetMinutes,
			dailyReadingPointCap: options.dailyReadingPointCap,
			maxEstimatedMinutesPerItem: options.maxEstimatedMinutesPerItem,
			typicalNewItemMinutes: options.typicalNewItemMinutes,
		}),
	);
	const maxSpreadSlots = fullDayQuota * maxSpreadHorizonDays;
	const toSpread = excess.slice(0, maxSpreadSlots);
	const moveToPending = excess.slice(maxSpreadSlots);

	const spreadByDateKey: TodayBacklogSpreadByDate = new Map();
	let dayOffset = 1;
	let slotsLeftInDay = fullDayQuota;
	let currentDateKey = addDaysToDateKey(options.todayDateKey, dayOffset);

	for (const chunk of toSpread) {
		if (slotsLeftInDay <= 0) {
			dayOffset += 1;
			currentDateKey = addDaysToDateKey(options.todayDateKey, dayOffset);
			slotsLeftInDay = fullDayQuota;
		}
		const bucket = spreadByDateKey.get(currentDateKey) || [];
		bucket.push(chunk);
		spreadByDateKey.set(currentDateKey, bucket);
		slotsLeftInDay -= 1;
	}

	return {
		keep: [...protectedPinned, ...keepFromMovable],
		spreadByDateKey,
		moveToPending,
		protectedPinned,
		todayOccupiedBefore: todayItems.length,
		keepQuota: protectedPinned.length + todayQuota.admitCount,
		spreadDayCount: spreadByDateKey.size,
		spreadCount: toSpread.length,
		fullDayQuota,
	};
}

/**
 * 超额项移入待放出：只清「今日钉/锚」，保留原导入序列元数据，供后续按序放出。
 */
export function applyTodayBacklogMoveToPending(
	chunk: IRChunkFileData,
	options: { nowMs?: number } = {},
): IRChunkFileData {
	const nowMs = options.nowMs ?? Date.now();
	const previousMeta = { ...(chunk.meta || {}) };
	delete previousMeta.sourceSequenceLocked;
	delete previousMeta.sourceSequenceAnchorDateKey;
	delete previousMeta.manualSchedulePinnedDateKey;
	const meta = {
		...previousMeta,
		pendingFolderAdmission: true,
	};

	return {
		...chunk,
		nextRepDate: FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE,
		updatedAt: nowMs,
		meta,
	};
}

/**
 * 超额项分散到具体未来日：写入该日 due，清今日钉/锚与待放出标记。
 */
export function applyTodayBacklogSpreadToDate(
	chunk: IRChunkFileData,
	options: { dateStartMs: number; nowMs?: number },
): IRChunkFileData {
	const nowMs = options.nowMs ?? Date.now();
	const previousMeta = { ...(chunk.meta || {}) };
	delete previousMeta.sourceSequenceLocked;
	delete previousMeta.sourceSequenceAnchorDateKey;
	delete previousMeta.manualSchedulePinnedDateKey;
	delete previousMeta.pendingFolderAdmission;

	return {
		...chunk,
		nextRepDate: options.dateStartMs,
		updatedAt: nowMs,
		meta: previousMeta,
	};
}

/**
 * 收集与月历同口径的可调度阅读点（chunk / pdf / epub / legacy-block）。
 * 避免只扫 chunk 投影导致「可整理 13 / 月历 246」的口径断裂。
 */
export async function collectTodayBacklogRebalanceCandidates(
	app: App,
): Promise<IRChunkFileData[]> {
	const pointStorage = new IRPointStorageService(app);
	await pointStorage.initialize();
	const snapshots = await pointStorage.listPointSnapshots();
	const byId = new Map<string, IRChunkFileData>();

	for (const snapshot of snapshots) {
		const kind = getStoredPointKind(snapshot);
		if (!kind && !isLegacyBlockPointSnapshot(snapshot)) {
			continue;
		}
		try {
			const { chunk } = buildLegacyChunkFromPointSnapshot(snapshot);
			const normalized = normalizeChunkForRuntime(chunk);
			const id = String(normalized.chunkId || "").trim();
			if (!id) {
				continue;
			}
			byId.set(id, normalized);
		} catch (error) {
			logger.debug(
				"[IRTodayBacklogRebalanceService] skip snapshot for backlog plan",
				{ pointId: snapshot?.point?.id, error },
			);
		}
	}

	return Array.from(byId.values());
}

/**
 * 将积压整理后的 chunk.meta 落到 PDF/EPUB 任务：
 * updateTask 是浅合并，删 key 无效；必须整份 meta 替换（updateTaskFromBlock）。
 */
function mergeBacklogMetaOntoBookmarkTask(
	existingMeta: IRBlockMeta,
	chunkMeta: IRBlockMeta,
): IRBlockMeta {
	const next: IRBlockMeta = {
		...existingMeta,
		...chunkMeta,
	};
	if (chunkMeta.sourceSequenceLocked !== true) {
		delete next.sourceSequenceLocked;
	}
	if (!String(chunkMeta.sourceSequenceAnchorDateKey || "").trim()) {
		delete next.sourceSequenceAnchorDateKey;
	}
	if (!String(chunkMeta.manualSchedulePinnedDateKey || "").trim()) {
		delete next.manualSchedulePinnedDateKey;
	}
	if (chunkMeta.pendingFolderAdmission === true) {
		next.pendingFolderAdmission = true;
	} else {
		delete next.pendingFolderAdmission;
	}
	return next;
}

async function persistBacklogScheduleUpdates(
	app: App,
	storage: IRStorageService,
	updated: IRChunkFileData[],
): Promise<void> {
	if (updated.length === 0) {
		return;
	}

	const pointStorage = new IRPointStorageService(app);
	await pointStorage.initialize();
	const kindById = new Map<string, "chunk" | "pdf" | "epub" | "legacy" | "unknown">();
	for (const snapshot of await pointStorage.listPointSnapshots()) {
		const id = String(snapshot?.point?.id || "").trim();
		if (!id) {
			continue;
		}
		const kind = getStoredPointKind(snapshot);
		if (kind === "chunk" || kind === "pdf" || kind === "epub") {
			kindById.set(id, kind);
		} else if (isLegacyBlockPointSnapshot(snapshot)) {
			kindById.set(id, "legacy");
		} else {
			kindById.set(id, "unknown");
		}
	}

	const chunkUpdates: IRChunkFileData[] = [];
	const pdfUpdates: IRChunkFileData[] = [];
	const epubUpdates: IRChunkFileData[] = [];
	const fallbackChunkUpdates: IRChunkFileData[] = [];
	const dueMoves: Array<{
		pointId: string;
		previousNextRepDate: number;
		nextRepDate: number;
	}> = [];

	for (const chunk of updated) {
		const id = String(chunk.chunkId || "").trim();
		const kind = kindById.get(id) || "chunk";
		if (kind === "pdf") {
			pdfUpdates.push(chunk);
		} else if (kind === "epub") {
			epubUpdates.push(chunk);
		} else if (kind === "chunk" || kind === "legacy" || kind === "unknown") {
			chunkUpdates.push(chunk);
		} else {
			fallbackChunkUpdates.push(chunk);
		}
	}

	const markdownUpdates = [...chunkUpdates, ...fallbackChunkUpdates];
	if (markdownUpdates.length > 0) {
		const existingChunks = await storage.getAllChunkData();
		for (const chunk of markdownUpdates) {
			const id = String(chunk.chunkId || "").trim();
			if (!id) {
				continue;
			}
			dueMoves.push({
				pointId: id,
				previousNextRepDate: Number(existingChunks[id]?.nextRepDate || 0),
				nextRepDate: Number(chunk.nextRepDate || 0),
			});
		}
		// 侧栏/调用方写后会 recompute；跳过全量失效，结束时用 content scope 定点刷新。
		await storage.saveChunkDataBatch(markdownUpdates, {
			skipScheduleCacheInvalidate: true,
		});
	}

	if (pdfUpdates.length > 0) {
		const pdfService = new IRPdfBookmarkTaskService(app);
		await pdfService.initialize();
		for (const chunk of pdfUpdates) {
			const existing = await pdfService.getTask(chunk.chunkId);
			if (!existing) {
				logger.warn(
					`[IRTodayBacklogRebalanceService] skip missing PDF task ${chunk.chunkId}`,
				);
				continue;
			}
			dueMoves.push({
				pointId: chunk.chunkId,
				previousNextRepDate: Number(existing.nextRepDate || 0),
				nextRepDate: Number(chunk.nextRepDate || 0),
			});
			await pdfService.updateTaskFromBlock({
				...pdfService.toBlockV4(existing),
				nextRepDate: Number(chunk.nextRepDate || 0),
				status: chunk.scheduleStatus,
				meta: mergeBacklogMetaOntoBookmarkTask(existing.meta, chunk.meta),
			});
		}
	}

	if (epubUpdates.length > 0) {
		const epubService = new IREpubBookmarkTaskService(app);
		await epubService.initialize();
		for (const chunk of epubUpdates) {
			const existing = await epubService.getTask(chunk.chunkId);
			if (!existing) {
				logger.warn(
					`[IRTodayBacklogRebalanceService] skip missing EPUB task ${chunk.chunkId}`,
				);
				continue;
			}
			dueMoves.push({
				pointId: chunk.chunkId,
				previousNextRepDate: Number(existing.nextRepDate || 0),
				nextRepDate: Number(chunk.nextRepDate || 0),
			});
			await epubService.updateTaskFromBlock({
				...epubService.toBlockV4(existing),
				nextRepDate: Number(chunk.nextRepDate || 0),
				status: chunk.scheduleStatus,
				meta: mergeBacklogMetaOntoBookmarkTask(existing.meta, chunk.meta),
			});
		}
	}

	if (dueMoves.length > 0) {
		const dueIndex = getSharedIRDueDateIndexService(app);
		for (const move of dueMoves) {
			if (move.previousNextRepDate === move.nextRepDate) {
				continue;
			}
			await dueIndex.updatePointDueDate(
				move.pointId,
				move.previousNextRepDate,
				move.nextRepDate,
			);
		}
		await dueIndex.flushPendingWrites();
	}

	const affectedDateKeys = Array.from(
		new Set(
			dueMoves.flatMap((move) =>
				[move.previousNextRepDate, move.nextRepDate]
					.map((value) => formatDueDateKeyFromTimestamp(value))
					.filter((key): key is string => Boolean(key)),
			),
		),
	);
	storage.invalidateScheduleRuntimeCaches({
		scope: "content",
		priorityDateKeys: affectedDateKeys,
	});
}

export async function rebalanceTodayReadingPointBacklog(options: {
	app: App;
	todayStartMs: number;
	dailyTimeBudgetMinutes?: number;
	dailyReadingPointCap: number;
	maxEstimatedMinutesPerItem?: number;
	storage?: IRStorageService;
	chunks?: IRChunkFileData[];
}): Promise<{
	todayOccupiedBefore: number;
	keptToday: number;
	movedToPending: number;
	spreadCount: number;
	spreadDayCount: number;
	protectedPinned: number;
	affectedDateKeys: string[];
}> {
	const storage = options.storage ?? new IRStorageService(options.app);
	await storage.initialize();
	const todayDateKey = formatDateKey(new Date(options.todayStartMs));
	const chunks =
		options.chunks ?? (await collectTodayBacklogRebalanceCandidates(options.app));

	const plan = selectTodayBacklogRebalancePlan({
		chunks,
		todayStartMs: options.todayStartMs,
		todayDateKey,
		dailyTimeBudgetMinutes:
			options.dailyTimeBudgetMinutes ?? DEFAULT_DAILY_TIME_BUDGET_MINUTES,
		dailyReadingPointCap: options.dailyReadingPointCap,
		maxEstimatedMinutesPerItem: options.maxEstimatedMinutesPerItem,
	});

	const nowMs = Date.now();
	const updated: IRChunkFileData[] = [];
	const affectedDateKeys = new Set<string>([todayDateKey]);

	for (const [dateKey, dayChunks] of plan.spreadByDateKey.entries()) {
		const dateStartMs = dateKeyToLocalStartMs(dateKey);
		affectedDateKeys.add(dateKey);
		for (const chunk of dayChunks) {
			updated.push(
				applyTodayBacklogSpreadToDate(chunk, { dateStartMs, nowMs }),
			);
		}
	}

	for (const chunk of plan.moveToPending) {
		updated.push(applyTodayBacklogMoveToPending(chunk, { nowMs }));
	}

	if (updated.length > 0) {
		await persistBacklogScheduleUpdates(options.app, storage, updated);
	}

	return {
		todayOccupiedBefore: plan.todayOccupiedBefore,
		keptToday: plan.keep.length,
		movedToPending: plan.moveToPending.length,
		spreadCount: plan.spreadCount,
		spreadDayCount: plan.spreadDayCount,
		protectedPinned: plan.protectedPinned.length,
		affectedDateKeys: Array.from(affectedDateKeys),
	};
}
