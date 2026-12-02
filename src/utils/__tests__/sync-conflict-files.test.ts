import { describe, expect, it } from "vitest";
import {
	isSyncConflictFileName,
	resolveCanonicalFileNameFromConflictName,
	resolveCanonicalPathFromConflictPath,
} from "../sync-conflict-files";

describe("sync-conflict-files", () => {
	it("detects common sync conflict naming patterns for .irdeck", () => {
		expect(
			isSyncConflictFileName(
				"五月份.sync-conflict-20261130-100942-ABC123.irdeck",
			),
		).toBe(true);
		expect(isSyncConflictFileName("五月份 (SyncConflict).irdeck")).toBe(true);
		expect(isSyncConflictFileName("五月份.irdeck")).toBe(false);
	});

	it("preserves .irdeck extension when resolving canonical names", () => {
		expect(
			resolveCanonicalFileNameFromConflictName(
				"心流.sync-conflict-20261130-100942-ABC123.irdeck",
			),
		).toBe("心流.irdeck");
		expect(
			resolveCanonicalPathFromConflictPath(
				"知识插件/weave/incremental-reading/points/心流.sync-conflict-20261130-100942-ABC123.irdeck",
			),
		).toBe("知识插件/weave/incremental-reading/points/心流.irdeck");
	});
});
