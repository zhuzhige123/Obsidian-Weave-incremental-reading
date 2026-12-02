import { describe, expect, it, vi } from "vitest";
import {
	findSegmentIndexByObsidianBlockId,
	isScheduleItemParagraphWorkbenchEligible,
	resolveScheduleItemMarkdownBlockId,
	shouldOpenMaterialsInParagraphWorkbench,
} from "../paragraph-workbench-from-schedule";
import type { ParagraphWorkbenchSegment } from "../types";

vi.mock("../../reading-target/IRReadingTargetParser", () => ({
	parseReadingTargetInput: (
		_app: unknown,
		raw: string,
	): { blockId?: string; fragment?: string } => {
		const match = String(raw || "").match(/#\^([A-Za-z0-9_-]+)/);
		return match?.[1] ? { blockId: match[1] } : {};
	},
}));

function segment(
	partial: Partial<ParagraphWorkbenchSegment> & { text: string },
): ParagraphWorkbenchSegment {
	return {
		id: partial.id || "s",
		index: partial.index ?? 0,
		text: partial.text,
		...partial,
	};
}

function material(
	partial: Partial<{
		id: string;
		sourceFile: string;
		resumeLink: string;
		sourceType: "chunk" | "pdf" | "epub";
	}>,
) {
	return {
		id: partial.id || "c1",
		title: "t",
		sourceFile: partial.sourceFile || "",
		resumeLink: partial.resumeLink,
		sourceType: partial.sourceType,
		priority: 5,
		intervalDays: 1,
		scheduleStatus: "active",
		nextRepDate: 0,
		nextReviewDate: null,
	};
}

describe("paragraph-workbench-from-schedule", () => {
	it("finds segment index by inline ^IR- block id", () => {
		const segments = [
			segment({ index: 0, text: "first paragraph" }),
			segment({ index: 1, text: "bound paragraph ^IR-fecm5005" }),
			segment({ index: 2, text: "third" }),
		];
		expect(findSegmentIndexByObsidianBlockId(segments, "IR-fecm5005")).toBe(
			1,
		);
		expect(findSegmentIndexByObsidianBlockId(segments, "^IR-fecm5005")).toBe(
			1,
		);
		expect(findSegmentIndexByObsidianBlockId(segments, "missing")).toBe(-1);
	});

	it("only treats markdown + block id as workbench-eligible", () => {
		const app = {} as any;
		expect(
			isScheduleItemParagraphWorkbenchEligible(
				app,
				material({
					sourceFile: "Notes/a.md",
					resumeLink: "![[Notes/a.md#^IR-abc123]]",
				}),
			),
		).toBe(true);
		expect(
			resolveScheduleItemMarkdownBlockId(
				app,
				material({
					sourceFile: "Notes/a.md",
					resumeLink: "![[Notes/a.md#^IR-abc123]]",
				}),
			),
		).toBe("IR-abc123");

		expect(
			isScheduleItemParagraphWorkbenchEligible(
				app,
				material({
					sourceFile: "Notes/a.md",
					resumeLink: "[[Notes/a.md]]",
				}),
			),
		).toBe(false);

		expect(
			isScheduleItemParagraphWorkbenchEligible(
				app,
				material({
					sourceFile: "Boards/b.canvas",
					resumeLink: "[[Boards/b.canvas]]",
				}),
			),
		).toBe(false);

		expect(
			isScheduleItemParagraphWorkbenchEligible(
				app,
				material({
					id: "pdfbm-1",
					sourceFile: "Docs/a.pdf",
					sourceType: "pdf",
				}),
			),
		).toBe(false);
	});

	it("respects the materials-list open setting (default on)", () => {
		expect(shouldOpenMaterialsInParagraphWorkbench(undefined)).toBe(true);
		expect(
			shouldOpenMaterialsInParagraphWorkbench({
				openMarkdownBlockPointsInWorkbench: false,
			}),
		).toBe(false);
		expect(
			shouldOpenMaterialsInParagraphWorkbench({
				openMarkdownBlockPointsInWorkbench: true,
			}),
		).toBe(true);
	});
});
