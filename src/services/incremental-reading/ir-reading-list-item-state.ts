/**
 * Reading-list completion / archive classification (all point kinds).
 *
 * Schedule layer: `done` leaves the active plan (no re-queue).
 * Display layer: archived/done items may still appear as「已完成」via calendar progress,
 * filtered by hide toggles.
 */

export type ReadingListItemKind =
	| "active"
	| "session_completed"
	| "archived"
	| "suspended"
	| "removed";

export function normalizeScheduleStatus(status?: string | null): string {
	return String(status || "")
		.trim()
		.toLowerCase();
}

export function normalizeDoneReason(reason?: string | null): string {
	return String(reason || "")
		.trim()
		.toLowerCase();
}

/** Terminal statuses that leave the active IR schedule plan. */
export function isInactiveScheduleStatus(status?: string | null): boolean {
	const normalized = normalizeScheduleStatus(status);
	return (
		normalized === "done" ||
		normalized === "suspended" ||
		normalized === "archived" ||
		normalized === "removed"
	);
}

/** User「归档」→ schedule done + doneReason archived (completed is also treated as archived UI). */
export function isArchivedReadingPoint(input: {
	scheduleStatus?: string | null;
	doneReason?: string | null;
}): boolean {
	const status = normalizeScheduleStatus(input.scheduleStatus);
	if (status !== "done" && status !== "completed") {
		return false;
	}
	const reason = normalizeDoneReason(input.doneReason);
	return reason === "" || reason === "archived" || reason === "completed";
}

export function classifyReadingListItem(input: {
	id: string;
	scheduleStatus?: string | null;
	doneReason?: string | null;
	sessionCompletedIds?: ReadonlySet<string> | Iterable<string>;
}): ReadingListItemKind {
	const status = normalizeScheduleStatus(input.scheduleStatus);
	if (status === "removed") {
		return "removed";
	}
	if (status === "suspended" || status === "archived") {
		return "suspended";
	}
	if (isArchivedReadingPoint(input)) {
		return "archived";
	}
	const completed = toIdSet(input.sessionCompletedIds);
	if (completed.has(String(input.id || "").trim())) {
		return "session_completed";
	}
	return "active";
}

export interface ReadingListHideOptions {
	/** Hide schedule-archived / done reading points. */
	hideArchived: boolean;
	/** Hide today's session-completed reading points (existing calendar progress). */
	hideSessionCompleted: boolean;
	sessionCompletedIds?: ReadonlySet<string> | Iterable<string>;
}

/**
 * Whether a list row should be hidden under current toggles.
 * `removed` is always hidden from the active reading list.
 */
export function shouldHideReadingListItem(
	input: {
		id: string;
		scheduleStatus?: string | null;
		doneReason?: string | null;
	},
	options: ReadingListHideOptions,
): boolean {
	const kind = classifyReadingListItem({
		...input,
		sessionCompletedIds: options.sessionCompletedIds,
	});
	if (kind === "removed") {
		return true;
	}
	if (kind === "archived" && options.hideArchived) {
		return true;
	}
	if (kind === "session_completed" && options.hideSessionCompleted) {
		return true;
	}
	return false;
}

function toIdSet(
	ids?: ReadonlySet<string> | Iterable<string>,
): Set<string> {
	if (!ids) {
		return new Set();
	}
	if (ids instanceof Set) {
		return ids;
	}
	const next = new Set<string>();
	for (const id of ids) {
		const normalized = String(id || "").trim();
		if (normalized) {
			next.add(normalized);
		}
	}
	return next;
}
