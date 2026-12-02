import { describe, expect, it } from "vitest";
import {
	formatParagraphScheduleDueLabel,
	sortParagraphScheduleActionsByDueDate,
} from "../paragraph-workbench-schedule-menu";

describe("paragraph-workbench-schedule-menu", () => {
	it("formats due labels like the calendar materials menu", () => {
		const now = new Date(2026, 9, 28, 12, 0, 0).getTime();
		const todayStart = new Date(2026, 9, 28).getTime();
		const tomorrowStart = new Date(2026, 9, 29).getTime();
		const inElevenDays = new Date(2026, 10, 8).getTime();

		expect(formatParagraphScheduleDueLabel(0, now)).toBeTruthy();
		expect(formatParagraphScheduleDueLabel(todayStart, now)).toBeTruthy();
		expect(formatParagraphScheduleDueLabel(tomorrowStart, now)).toBeTruthy();
		expect(formatParagraphScheduleDueLabel(inElevenDays, now)).toContain("11");
	});

	it("sorts arrange actions by due date and keeps postpone last", () => {
		const now = new Date(2026, 9, 28, 12, 0, 0).getTime();
		const day = 86_400_000;
		expect(
			sortParagraphScheduleActionsByDueDate({
				intensive: now + 30 * day,
				normal: now + 10 * day,
				slow: now + 20 * day,
				postpone: now + 2 * day,
			}),
		).toEqual(["normal", "slow", "intensive", "postpone"]);
	});

	it("keeps postpone last even when its due date is earliest", () => {
		const now = new Date(2026, 9, 28, 12, 0, 0).getTime();
		const day = 86_400_000;
		const ordered = sortParagraphScheduleActionsByDueDate({
			intensive: now + 100 * day,
			normal: now + 90 * day,
			slow: now + 80 * day,
			postpone: now + day,
		});
		expect(ordered[ordered.length - 1]).toBe("postpone");
		expect(ordered.slice(0, 3)).toEqual(["slow", "normal", "intensive"]);
	});
});
