import type { ScheduleItem } from "./IRCalendarScheduleItem";

/**
 * 从已加载的当日队列材料构建热力图计数（与列表同一投影源）。
 *
 * @param shouldIncludePinnedDate 返回 false 时该日不把 pinned 计入（活跃日全日队列只在 materials）。
 */
export function buildVisibleDayCountsByDate(
	materialsByDate: Map<string, ScheduleItem[]>,
	pinnedByDate: Map<string, ScheduleItem[]>,
	shouldIncludeItem: (item: ScheduleItem) => boolean,
	shouldIncludePinnedDate?: (dateKey: string) => boolean,
): Map<string, number> {
	const counts = new Map<string, number>();
	const dateKeys = new Set<string>([
		...materialsByDate.keys(),
		...pinnedByDate.keys(),
	]);

	for (const dateKey of dateKeys) {
		const ids = new Set<string>();
		for (const item of materialsByDate.get(dateKey) || []) {
			if (shouldIncludeItem(item)) {
				ids.add(item.id);
			}
		}
		const includePinned =
			!shouldIncludePinnedDate || shouldIncludePinnedDate(dateKey);
		if (includePinned) {
			for (const item of pinnedByDate.get(dateKey) || []) {
				if (shouldIncludeItem(item)) {
					ids.add(item.id);
				}
			}
		}
		counts.set(dateKey, ids.size);
	}

	return counts;
}

export function mergeCalendarDayCountMaps(
	base: Map<string, number>,
	updates: Map<string, number>,
): Map<string, number> {
	const merged = new Map(base);
	for (const [dateKey, count] of updates.entries()) {
		merged.set(dateKey, Math.max(0, Number(count) || 0));
	}
	return merged;
}

/**
 * 专题切换时重算热力：用当前过滤后的可见材料替换已跟踪日期的计数。
 * 禁止沿用「全部」热力，否则空专题会被 expectedMaterialSignal 钉在 preparing。
 */
export function rebaseCalendarDayCountsForDeckFilter(input: {
	previousCounts: Map<string, number>;
	visibleCounts: Map<string, number>;
	/** 额外纳入重算的日期（如选中日、当月键）。 */
	extraDateKeys?: Iterable<string>;
}): Map<string, number> {
	const keys = new Set<string>([
		...input.previousCounts.keys(),
		...input.visibleCounts.keys(),
	]);
	for (const raw of input.extraDateKeys || []) {
		const dateKey = String(raw || "").trim();
		if (dateKey) {
			keys.add(dateKey);
		}
	}
	const next = new Map<string, number>();
	for (const dateKey of keys) {
		next.set(dateKey, Math.max(0, Number(input.visibleCounts.get(dateKey) || 0)));
	}
	return next;
}

/**
 * 用某月热力字典替换该月日期计数，保留其它月份。
 */
export function replaceMonthCalendarDayCounts(input: {
	previousCounts: Map<string, number>;
	monthKey: string;
	monthCounts: Record<string, number>;
}): Map<string, number> {
	const monthKey = String(input.monthKey || "").trim();
	const next = new Map<string, number>();
	for (const [dateKey, count] of input.previousCounts.entries()) {
		if (monthKey && dateKey.startsWith(`${monthKey}-`)) {
			continue;
		}
		next.set(dateKey, count);
	}
	for (const [dateKey, count] of Object.entries(input.monthCounts || {})) {
		const normalized = String(dateKey || "").trim();
		if (!normalized) {
			continue;
		}
		if (monthKey && !normalized.startsWith(`${monthKey}-`)) {
			continue;
		}
		next.set(normalized, Math.max(0, Number(count) || 0));
	}
	return next;
}

export function mergeCalendarDaySummariesFromCounts(
	daySummaries: Map<string, { totalCount: number }>,
	counts: Map<string, number>,
): Map<string, { totalCount: number }> {
	const merged = new Map(daySummaries);
	for (const [dateKey, count] of counts.entries()) {
		merged.set(dateKey, { totalCount: Math.max(0, Number(count) || 0) });
	}
	return merged;
}
