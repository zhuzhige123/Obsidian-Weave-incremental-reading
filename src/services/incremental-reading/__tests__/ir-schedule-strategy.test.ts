import { describe, expect, it } from "vitest";
import {
	mapCompletionRatingToScheduleMode,
	resolveEffectiveFlowStretchPercent,
	resolveEffectiveMaxAppearancesPerDay,
	resolveScheduleMenuDefaultIntervals,
	resolveScheduleMenuIntervalMultipliers,
} from "../ir-schedule-strategy";

describe("ir-schedule-strategy", () => {
	it("uses universal seed intervals and multipliers", () => {
		const intervals = resolveScheduleMenuDefaultIntervals();
		const multipliers = resolveScheduleMenuIntervalMultipliers();
		expect(intervals).toEqual({ intensive: 1, normal: 3, slow: 7 });
		expect(multipliers.intensive).toBeLessThan(multipliers.normal);
		expect(multipliers.slow).toBeGreaterThan(multipliers.normal);
	});

	it("clamps max appearances from user settings", () => {
		expect(resolveEffectiveMaxAppearancesPerDay({ maxAppearancesPerDay: 4 })).toBe(
			4,
		);
		expect(resolveEffectiveMaxAppearancesPerDay({ maxAppearancesPerDay: 9 })).toBe(
			5,
		);
		expect(resolveEffectiveMaxAppearancesPerDay({})).toBe(2);
	});

	it("maps completion ratings onto menu modes", () => {
		expect(mapCompletionRatingToScheduleMode(1)).toBe("intensive");
		expect(mapCompletionRatingToScheduleMode(2)).toBe("intensive");
		expect(mapCompletionRatingToScheduleMode(3)).toBe("normal");
		expect(mapCompletionRatingToScheduleMode(4)).toBe("slow");
	});

	it("modulates flow stretch from autoPostpone strategy", () => {
		expect(resolveEffectiveFlowStretchPercent(20, "gentle")).toBe(20);
		expect(resolveEffectiveFlowStretchPercent(20, "aggressive")).toBe(10);
		expect(resolveEffectiveFlowStretchPercent(20, "off")).toBe(25);
	});
});
