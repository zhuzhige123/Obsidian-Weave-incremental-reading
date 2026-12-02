import { afterEach, describe, expect, it, vi } from "vitest";

describe("paragraph-workbench-maturity", () => {
	afterEach(() => {
		vi.resetModules();
		vi.doUnmock("../../../../utils/i18n");
	});

	it("keeps surface labels plain while maturity is stable", async () => {
		vi.doMock("../../../../utils/i18n", () => ({
			i18n: {
				t: (key: string) =>
					key === "irParagraphWorkbench.experimentalBadge"
						? "Experimental"
						: key,
			},
		}));

		const {
			isParagraphWorkbenchExperimental,
			labelParagraphWorkbenchSurface,
			PARAGRAPH_WORKBENCH_MATURITY,
		} = await import("../paragraph-workbench-maturity");

		expect(PARAGRAPH_WORKBENCH_MATURITY).toBe("stable");
		expect(isParagraphWorkbenchExperimental()).toBe(false);
		expect(labelParagraphWorkbenchSurface("Paragraph workbench")).toBe(
			"Paragraph workbench",
		);
	});

	it("returns empty labels unchanged", async () => {
		vi.doMock("../../../../utils/i18n", () => ({
			i18n: {
				t: () => "Experimental",
			},
		}));

		const { labelParagraphWorkbenchSurface } = await import(
			"../paragraph-workbench-maturity"
		);
		expect(labelParagraphWorkbenchSurface("")).toBe("");
		expect(labelParagraphWorkbenchSurface("   ")).toBe("");
	});
});
