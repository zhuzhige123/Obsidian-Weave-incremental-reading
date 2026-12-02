import {
	buildVisibleDayCountsByDate,
	mergeCalendarDayCountMaps,
	rebaseCalendarDayCountsForDeckFilter,
	replaceMonthCalendarDayCounts,
} from "../IRCalendarDayCountSync";
import type { ScheduleItem } from "../IRCalendarScheduleItem";

function item(id: string, deckId = "deck-a"): ScheduleItem {
	return {
		id,
		deckId,
		sourceType: "chunk-entry",
		sourceFile: "note.md",
		nextRepDate: 0,
		priority: 5,
	} as ScheduleItem;
}

describe("IRCalendarDayCountSync", () => {
	it("builds counts from materials and pinned maps with deck filter", () => {
		const materialsByDate = new Map<string, ScheduleItem[]>([
			["2026-06-18", [item("a"), item("b", "deck-b")]],
		]);
		const pinnedByDate = new Map<string, ScheduleItem[]>([
			["2026-06-18", [item("c")]],
		]);

		const counts = buildVisibleDayCountsByDate(
			materialsByDate,
			pinnedByDate,
			(material) => material.deckId === "deck-a",
		);

		expect(counts.get("2026-06-18")).toBe(2);
	});

	it("can ignore pinned for active days while counting history pinned", () => {
		const materialsByDate = new Map<string, ScheduleItem[]>([
			["2026-06-18", [item("a")]],
		]);
		const pinnedByDate = new Map<string, ScheduleItem[]>([
			["2026-06-18", [item("active-pinned-noise")]],
			["2026-06-17", [item("history-done")]],
		]);

		const counts = buildVisibleDayCountsByDate(
			materialsByDate,
			pinnedByDate,
			() => true,
			(dateKey) => dateKey === "2026-06-17",
		);

		expect(counts.get("2026-06-18")).toBe(1);
		expect(counts.get("2026-06-17")).toBe(1);
	});

	it("merges day count maps without dropping unrelated dates", () => {
		const merged = mergeCalendarDayCountMaps(
			new Map([
				["2026-06-17", 3],
				["2026-06-18", 5],
			]),
			new Map([["2026-06-18", 2]]),
		);

		expect(merged.get("2026-06-17")).toBe(3);
		expect(merged.get("2026-06-18")).toBe(2);
	});

	it("rebases all-deck heatmap down to visible deck counts on topic switch", () => {
		const rebased = rebaseCalendarDayCountsForDeckFilter({
			previousCounts: new Map([
				["2026-12-02", 20],
				["2026-12-03", 4],
			]),
			visibleCounts: new Map([["2026-12-02", 0]]),
			extraDateKeys: ["2026-12-02"],
		});
		expect(rebased.get("2026-12-02")).toBe(0);
		expect(rebased.get("2026-12-03")).toBe(0);
	});

	it("replaces one month of heatmap without touching other months", () => {
		const replaced = replaceMonthCalendarDayCounts({
			previousCounts: new Map([
				["2026-11-30", 9],
				["2026-12-02", 20],
			]),
			monthKey: "2026-12",
			monthCounts: { "2026-12-02": 2 },
		});
		expect(replaced.get("2026-11-30")).toBe(9);
		expect(replaced.get("2026-12-02")).toBe(2);
	});
});
