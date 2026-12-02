import type { App } from "obsidian";
import type { IRBlockStatus } from "../../types/ir-types";
import { getSharedIRScheduleIndexService } from "./IRScheduleIndexService";

/** IR 1–10 轴：数值越大越优先；8 及以上视为高优先提醒 */
export const IR_SCHEDULE_HIGH_PRIORITY_MIN = 8;

const INACTIVE_STATUSES = new Set<IRBlockStatus>(["suspended", "done", "removed"]);

export interface IrImportantScheduleDaySummary {
	dateKey: string;
	totalCount: number;
	highPriorityCount: number;
	overdueCount: number;
}

export interface IrScheduleDigestItem {
	nextRepDate: number;
	priority: number;
	status?: string;
}

function toDateKey(ms: number): string {
	const date = new Date(ms);
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

function isInactiveStatus(status: string | undefined): boolean {
	if (!status) return false;
	return INACTIVE_STATUSES.has(status as IRBlockStatus);
}

function emptySummary(dateKey: string): IrImportantScheduleDaySummary {
	return {
		dateKey,
		totalCount: 0,
		highPriorityCount: 0,
		overdueCount: 0,
	};
}

function addToSummary(
	summary: IrImportantScheduleDaySummary,
	item: IrScheduleDigestItem,
	overdue: boolean
): void {
	summary.totalCount += 1;
	if (item.priority >= IR_SCHEDULE_HIGH_PRIORITY_MIN) {
		summary.highPriorityCount += 1;
	}
	if (overdue) {
		summary.overdueCount += 1;
	}
}

function toRangeDateKey(ms: number, fallback: string): string {
	if (!Number.isFinite(ms)) return fallback;
	const date = new Date(ms);
	if (Number.isNaN(date.getTime())) return fallback;
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

/**
 * 将阅读点压成按日汇总：过去未读并入今天（逾期），未来按预定日计数。
 * 不展开单条标题；不替代 IR 月历工作台。
 */
export function accumulateIrScheduleDaySummaries(
	items: readonly IrScheduleDigestItem[],
	options: {
		fromMs: number;
		toMs: number;
		todayKey: string;
	}
): IrImportantScheduleDaySummary[] {
	const rangeFromKey = toRangeDateKey(options.fromMs, "0000-01-01");
	const rangeToKey = toRangeDateKey(options.toMs, "9999-12-31");
	const todayInRange =
		options.todayKey >= rangeFromKey && options.todayKey <= rangeToKey;

	const byDay = new Map<string, IrImportantScheduleDaySummary>();

	for (const item of items) {
		if (isInactiveStatus(item.status)) continue;
		const nextRepDate = Number(item.nextRepDate);
		const hasScheduledDate = Number.isFinite(nextRepDate) && nextRepDate > 0;
		const dateKey = hasScheduledDate ? toDateKey(nextRepDate) : options.todayKey;
		const overdue = hasScheduledDate && dateKey < options.todayKey;
		const targetKey = overdue ? options.todayKey : dateKey;
		if (overdue && !todayInRange) continue;
		if (targetKey < rangeFromKey || targetKey > rangeToKey) continue;

		const summary = byDay.get(targetKey) ?? emptySummary(targetKey);
		addToSummary(summary, item, overdue);
		byDay.set(targetKey, summary);
	}

	return [...byDay.values()]
		.filter((summary) => summary.totalCount > 0)
		.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

function toTimestamp(value: unknown): number {
	if (typeof value === "number" && Number.isFinite(value) && value > 0) {
		return value;
	}
	if (typeof value === "string" && value.trim()) {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed) && parsed > 0) {
			return parsed;
		}
	}
	return 0;
}

function collectDigestItemsFromSources(sources: {
	chunks: Array<{
		nextRepDate?: number | string | null;
		priorityEff?: number;
		priorityUi?: number;
		scheduleStatus?: string;
	}>;
	pdfTasks: Array<{
		nextRepDate?: number | string | null;
		priorityEff?: number;
		priorityUi?: number;
		status?: string;
	}>;
	epubTasks: Array<{
		nextRepDate?: number | string | null;
		priorityEff?: number;
		priorityUi?: number;
		status?: string;
	}>;
}): IrScheduleDigestItem[] {
	const items: IrScheduleDigestItem[] = [];

	for (const chunk of sources.chunks) {
		items.push({
			nextRepDate: toTimestamp(chunk.nextRepDate),
			priority: Number(chunk.priorityEff ?? chunk.priorityUi ?? 5),
			status: chunk.scheduleStatus,
		});
	}
	for (const task of sources.pdfTasks) {
		items.push({
			nextRepDate: toTimestamp(task.nextRepDate),
			priority: Number(task.priorityEff ?? task.priorityUi ?? 5),
			status: task.status,
		});
	}
	for (const task of sources.epubTasks) {
		items.push({
			nextRepDate: toTimestamp(task.nextRepDate),
			priority: Number(task.priorityEff ?? task.priorityUi ?? 5),
			status: task.status,
		});
	}

	return items;
}

/**
 * 向 Weave 主插件导出增量阅读按日负荷。
 * 重要日程只做提醒；点进去仍打开 IR 月历。
 */
export async function listIrImportantScheduleDaySummaries(
	app: App,
	options?: { fromMs?: number; toMs?: number; todayKey?: string }
): Promise<IrImportantScheduleDaySummary[]> {
	const sources = await getSharedIRScheduleIndexService(app).getScheduleSources();
	const now = new Date();
	const todayKey =
		typeof options?.todayKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(options.todayKey)
			? options.todayKey
			: toDateKey(now.getTime());
	return accumulateIrScheduleDaySummaries(collectDigestItemsFromSources(sources), {
		fromMs: typeof options?.fromMs === "number" ? options.fromMs : Number.NEGATIVE_INFINITY,
		toMs: typeof options?.toMs === "number" ? options.toMs : Number.POSITIVE_INFINITY,
		todayKey,
	});
}
