import { describe, expect, it } from "vitest";
import {
	classifyReadingListItem,
	isArchivedReadingPoint,
	shouldHideReadingListItem,
} from "../ir-reading-list-item-state";

describe("ir-reading-list-item-state", () => {
	it("treats done + archived as archived for all kinds", () => {
		expect(
			isArchivedReadingPoint({
				scheduleStatus: "done",
				doneReason: "archived",
			}),
		).toBe(true);
		expect(
			isArchivedReadingPoint({
				scheduleStatus: "done",
				doneReason: null,
			}),
		).toBe(true);
		expect(
			isArchivedReadingPoint({
				scheduleStatus: "queued",
				doneReason: "archived",
			}),
		).toBe(false);
	});

	it("classifies session completed separately from archived", () => {
		expect(
			classifyReadingListItem({
				id: "epubbm-1",
				scheduleStatus: "queued",
				sessionCompletedIds: new Set(["epubbm-1"]),
			}),
		).toBe("session_completed");

		expect(
			classifyReadingListItem({
				id: "pdfbm-1",
				scheduleStatus: "done",
				doneReason: "archived",
				sessionCompletedIds: new Set(["pdfbm-1"]),
			}),
		).toBe("archived");
	});

	it("hides archived / session-completed independently", () => {
		const archived = {
			id: "chunk-canvas-1",
			scheduleStatus: "done",
			doneReason: "archived" as const,
		};
		expect(
			shouldHideReadingListItem(archived, {
				hideArchived: true,
				hideSessionCompleted: false,
				sessionCompletedIds: new Set(["chunk-canvas-1"]),
			}),
		).toBe(true);
		expect(
			shouldHideReadingListItem(archived, {
				hideArchived: false,
				hideSessionCompleted: true,
				sessionCompletedIds: new Set(["chunk-canvas-1"]),
			}),
		).toBe(false);

		const sessionDone = {
			id: "web-1",
			scheduleStatus: "queued",
		};
		expect(
			shouldHideReadingListItem(sessionDone, {
				hideArchived: true,
				hideSessionCompleted: true,
				sessionCompletedIds: new Set(["web-1"]),
			}),
		).toBe(true);
	});
});
