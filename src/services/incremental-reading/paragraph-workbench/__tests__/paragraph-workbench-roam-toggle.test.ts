import { describe, expect, it } from "vitest";
import type { App } from "obsidian";
import { ParagraphWorkbenchService } from "../ParagraphWorkbenchService";

describe("ParagraphWorkbenchService roam mode", () => {
	it("switches modes without clearing entry context", () => {
		const service = new ParagraphWorkbenchService({} as App);
		service.setRoamScope({
			includeFolders: ["notes/roam-pool"],
			excludeFolders: ["Templates"],
		});

		expect(service.getRoamMode()).toBe("off");
		service.setRoamMode("context");
		expect(service.getRoamMode()).toBe("context");
		expect(service.isRoamNavigationActive()).toBe(true);
		expect(service.getRoamScope()).toEqual({
			includeFolders: ["notes/roam-pool"],
			excludeFolders: ["Templates"],
		});
		expect(service.getRoamContextScope().includeFolders).toEqual([
			"notes/roam-pool",
		]);

		service.setRoamMode("vault");
		expect(service.getRoamMode()).toBe("vault");
		expect(service.getRoamScope()).toEqual({
			includeFolders: [],
			excludeFolders: ["Templates"],
		});
		expect(service.getRoamContextScope().includeFolders).toEqual([
			"notes/roam-pool",
		]);

		service.setRoamMode("off");
		expect(service.isRoamNavigationActive()).toBe(false);
		service.setRoamMode("context");
		expect(service.getRoamScope().includeFolders).toEqual(["notes/roam-pool"]);
	});

	it("is a no-op when setting the same mode", () => {
		const service = new ParagraphWorkbenchService({} as App);
		service.setRoamMode("off");
		expect(service.getRoamMode()).toBe("off");
		service.setRoamMode("context");
		service.setRoamMode("context");
		expect(service.getRoamMode()).toBe("context");
	});
});
