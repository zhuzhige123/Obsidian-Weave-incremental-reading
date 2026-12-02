/**
 * Local calendar YYYY-MM-DD keys for IR scheduling.
 * Never use UTC `toISOString().slice(0, 10)` for due / todayShown day boundaries.
 */

export function formatLocalDateKey(date: Date = new Date()): string {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
		2,
		"0",
	)}-${String(date.getDate()).padStart(2, "0")}`;
}

export function formatLocalDateKeyFromTimestamp(
	timestamp: number | undefined | null,
): string | null {
	if (!timestamp || !Number.isFinite(timestamp) || timestamp <= 0) {
		return null;
	}
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) {
		return null;
	}
	return formatLocalDateKey(date);
}

/** Start of local calendar day for `date`, or today when omitted. */
export function startOfLocalDay(date: Date = new Date()): Date {
	const normalized = new Date(date);
	normalized.setHours(0, 0, 0, 0);
	return normalized;
}

/**
 * Next appearance at local midnight of (today + intervalDays).
 * Interval is whole calendar days; minimum 1 day ahead of today's local midnight.
 */
export function calculateNextRepDateAtLocalMidnight(
	intervalDays: number,
	from: Date = new Date(),
): number {
	const days = Math.max(1, Math.round(Number(intervalDays) || 1));
	const target = startOfLocalDay(from);
	target.setDate(target.getDate() + days);
	return target.getTime();
}
