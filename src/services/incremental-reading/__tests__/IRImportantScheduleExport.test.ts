import { describe, expect, it } from "vitest";
import {
	IR_SCHEDULE_HIGH_PRIORITY_MIN,
	accumulateIrScheduleDaySummaries,
} from "../IRImportantScheduleExport";

function atLocal(dateKey: string, hour = 9): number {
	const [y, m, d] = dateKey.split("-").map(Number);
	return new Date(y, (m || 1) - 1, d || 1, hour).getTime();
}

describe("accumulateIrScheduleDaySummaries", () => {
	it("rolls overdue items into today and counts future days separately", () => {
		const todayKey = "2026-10-03";
		const summaries = accumulateIrScheduleDaySummaries(
			[
				{ nextRepDate: atLocal("2026-10-01"), priority: 5 },
				{ nextRepDate: atLocal("2026-10-03"), priority: IR_SCHEDULE_HIGH_PRIORITY_MIN },
				{ nextRepDate: atLocal("2026-10-05"), priority: 4 },
				{ nextRepDate: atLocal("2026-10-03"), priority: 9, status: "suspended" },
			],
			{
				fromMs: atLocal("2026-09-28", 0),
				toMs: atLocal("2026-10-08", 23),
				todayKey,
			}
		);

		const today = summaries.find((row) => row.dateKey === todayKey);
		const future = summaries.find((row) => row.dateKey === "2026-10-05");
		expect(today).toEqual({
			dateKey: todayKey,
			totalCount: 2,
			highPriorityCount: 1,
			overdueCount: 1,
		});
		expect(future).toEqual({
			dateKey: "2026-10-05",
			totalCount: 1,
			highPriorityCount: 0,
			overdueCount: 0,
		});
		expect(summaries.some((row) => row.dateKey === "2026-10-01")).toBe(false);
	});

	it("counts unscheduled active items as today", () => {
		const todayKey = "2026-10-03";
		const summaries = accumulateIrScheduleDaySummaries(
			[{ nextRepDate: 0, priority: 5, status: "new" }],
			{
				fromMs: atLocal("2026-09-28", 0),
				toMs: atLocal("2026-10-08", 23),
				todayKey,
			}
		);
		expect(summaries).toEqual([
			{
				dateKey: todayKey,
				totalCount: 1,
				highPriorityCount: 0,
				overdueCount: 0,
			},
		]);
	});
});
