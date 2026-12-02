import { beforeEach, describe, expect, it } from "vitest";
import {
	IR_OPEN_PATH_SNAPSHOT_READ_SLO,
	IR_SHELL_READY_SLO_MS,
	getIRColdStartMetrics,
	isOpenPathSnapshotReadWithinSlo,
	isShellReadyWithinSlo,
	recordBackgroundRebuild,
	recordShellReady,
	recordSnapshotRead,
	resetIRColdStartMetrics,
} from "../IRColdStartMetrics";

describe("IRColdStartMetrics", () => {
	beforeEach(() => {
		resetIRColdStartMetrics();
	});

	it("records shell_ready_ms, bg_rebuild_ms, and snapshot_reads", () => {
		recordShellReady(42.6, "due_index");
		recordBackgroundRebuild(1200);
		recordSnapshotRead(3);

		expect(getIRColdStartMetrics()).toEqual({
			shellReadyMs: 43,
			bgRebuildMs: 1200,
			snapshotReads: 3,
			lastShellSource: "due_index",
		});
	});

	it("evaluates shell and snapshot SLOs", () => {
		expect(IR_SHELL_READY_SLO_MS).toBe(3_000);
		expect(IR_OPEN_PATH_SNAPSHOT_READ_SLO).toBe(0);
		expect(isShellReadyWithinSlo()).toBe(false);
		expect(isOpenPathSnapshotReadWithinSlo()).toBe(true);

		recordShellReady(2_500, "day_index");
		expect(isShellReadyWithinSlo()).toBe(true);
		recordShellReady(3_001, "day_index");
		expect(isShellReadyWithinSlo()).toBe(false);

		recordSnapshotRead(1);
		expect(isOpenPathSnapshotReadWithinSlo()).toBe(false);
	});
});
