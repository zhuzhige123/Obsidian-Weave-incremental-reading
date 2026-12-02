import { describe, expect, it } from "vitest";
import {
	buildParagraphWorkbenchDisplay,
	clampParagraphPriorityUi,
} from "../paragraph-reading-shell";

describe("paragraph-reading-shell", () => {
	it("builds incremental display with segment and book estimates", () => {
		const display = buildParagraphWorkbenchDisplay({
			bookPercent: 42,
			segmentIndex: 2,
			segmentTotal: 10,
			remainingMs: 120_000,
			topicName: "Topic A",
			queueDone: 3,
			queueTotal: 8,
		});

		expect(display.segmentIndex).toBe(3);
		expect(display.segmentTotal).toBe(10);
		expect(display.bookPercent).toBe(42);
		expect(display.estimatedBookMinutes).toBe(2);
		expect(display.estimatedBlockMinutes).toBeGreaterThan(0);
		expect(display.topicName).toBe("Topic A");
		expect(display.queueDone).toBe(3);
		expect(display.queueTotal).toBe(8);
	});

	it("clamps priority UI values", () => {
		expect(clampParagraphPriorityUi(7.5)).toBe(7.5);
		expect(clampParagraphPriorityUi("bad")).toBe(5);
		expect(clampParagraphPriorityUi(12)).toBe(10);
	});
});
