import { describe, expect, it } from "vitest";
import {
	IR_CALENDAR_MATERIAL_LIST_INITIAL_VISIBLE,
	IR_CALENDAR_MATERIAL_LIST_VISIBLE_STEP,
} from "../ir-calendar-material-list-window";

describe("ir-calendar-material-list-window", () => {
	it("keeps a bounded first paint window", () => {
		expect(IR_CALENDAR_MATERIAL_LIST_INITIAL_VISIBLE).toBe(40);
		expect(IR_CALENDAR_MATERIAL_LIST_VISIBLE_STEP).toBe(40);
		expect(IR_CALENDAR_MATERIAL_LIST_INITIAL_VISIBLE).toBeGreaterThan(0);
		expect(IR_CALENDAR_MATERIAL_LIST_VISIBLE_STEP).toBeGreaterThan(0);
	});
});
