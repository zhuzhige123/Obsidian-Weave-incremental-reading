import { describe, expect, it } from "vitest";
import { resolveTopicQueueProgress } from "../paragraph-workbench-queue";

describe("resolveTopicQueueProgress", () => {
	it("returns null for empty topic id without touching storage", async () => {
		await expect(
			resolveTopicQueueProgress({} as any, "  "),
		).resolves.toBeNull();
	});
});
