import type { App } from "obsidian";
import { normalizePath } from "obsidian";
import type { ScheduleItem } from "../IRCalendarScheduleItem";
import { parseReadingTargetInput } from "../reading-target/IRReadingTargetParser";
import {
	extractObsidianBlockIdFromSegment,
	normalizeObsidianBlockId,
} from "./paragraph-block-reference";
import { loadMarkdownSegments } from "./paragraph-content-providers";
import { resolveParagraphWorkbenchDisplaySettings } from "./paragraph-reading-shell";
import type {
	IRParagraphWorkbenchDisplaySettings,
} from "../../../types/plugin-settings.d";
import type {
	ParagraphWorkbenchOpenInput,
	ParagraphWorkbenchSegment,
} from "./types";

function isMarkdownSourcePath(sourceFile: string): boolean {
	const path = String(sourceFile || "")
		.trim()
		.toLowerCase();
	return path.endsWith(".md") || path.endsWith(".markdown");
}

/** Extract `#^blockId` from a materials-list resume link when source is Markdown. */
export function resolveScheduleItemMarkdownBlockId(
	app: App,
	material: ScheduleItem,
): string | null {
	if (material.sourceType === "pdf" || material.sourceType === "epub") {
		return null;
	}
	const sourcePath = String(material.sourceFile || "").trim();
	if (!isMarkdownSourcePath(sourcePath)) {
		return null;
	}
	const resumeLink = String(material.resumeLink || "").trim();
	if (!resumeLink) {
		return null;
	}
	const parsed = parseReadingTargetInput(app, resumeLink, sourcePath);
	return normalizeObsidianBlockId(parsed?.blockId);
}

/**
 * Structural eligibility: Markdown vault file + resolvable Obsidian block id.
 * Does not consult the settings toggle (caller checks that separately).
 */
export function isScheduleItemParagraphWorkbenchEligible(
	app: App,
	material: ScheduleItem,
): boolean {
	return Boolean(resolveScheduleItemMarkdownBlockId(app, material));
}

export function shouldOpenMaterialsInParagraphWorkbench(
	settings?: IRParagraphWorkbenchDisplaySettings | null,
): boolean {
	return resolveParagraphWorkbenchDisplaySettings(settings)
		.openMarkdownBlockPointsInWorkbench;
}

export function findSegmentIndexByObsidianBlockId(
	segments: readonly ParagraphWorkbenchSegment[],
	blockId: string | null | undefined,
): number {
	const normalized = normalizeObsidianBlockId(blockId);
	if (!normalized) {
		return -1;
	}
	return segments.findIndex(
		(segment) => extractObsidianBlockIdFromSegment(segment) === normalized,
	);
}

/**
 * Build workbench open input for a Markdown `#^blockId` reading point.
 * Returns null when block id is missing or the segment cannot be located
 * (caller should fall back to native resume open).
 */
export async function buildParagraphWorkbenchOpenInputFromScheduleItem(
	app: App,
	material: ScheduleItem,
): Promise<ParagraphWorkbenchOpenInput | null> {
	const blockId = resolveScheduleItemMarkdownBlockId(app, material);
	if (!blockId) {
		return null;
	}

	const sourcePath = normalizePath(String(material.sourceFile || "").trim());
	if (!sourcePath) {
		return null;
	}

	const segments = await loadMarkdownSegments(app, sourcePath);
	if (segments.length === 0) {
		return null;
	}

	const matched = findSegmentIndexByObsidianBlockId(segments, blockId);
	if (matched < 0) {
		return null;
	}

	const topicId = String(material.deckId || "").trim() || undefined;

	return {
		sourceType: "markdown",
		sourcePath,
		segmentIndex: matched,
		topicId,
		pointId: String(material.id || "").trim() || undefined,
		roamMode: "off",
	};
}
