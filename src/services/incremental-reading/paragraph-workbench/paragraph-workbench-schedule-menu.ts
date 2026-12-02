import type { App } from "obsidian";
import type { IRBlockV4 } from "../../../types/ir-types";
import { i18n } from "../../../utils/i18n";
import { buildScheduleModePreviewInput } from "../IRScheduleModeMutationService";
import {
	POSTPONE_MAX_COUNT,
	canPostponeBlock,
	computeAllScheduleMenuBlocks,
	getManualPostponeCount,
	type IRScheduleMenuAction,
} from "../IRScheduleModePreviewService";

export const PARAGRAPH_SCHEDULE_MENU_ACTIONS: readonly IRScheduleMenuAction[] = [
	"intensive",
	"normal",
	"slow",
	"postpone",
] as const;

export type ParagraphWorkbenchScheduleDateByAction = Record<
	IRScheduleMenuAction,
	string
>;

export type ParagraphWorkbenchSchedulePreview = {
	dateByAction: ParagraphWorkbenchScheduleDateByAction;
	blocksByAction: Record<IRScheduleMenuAction, IRBlockV4>;
	postponeCount: number;
	canPostpone: boolean;
	/** Arrange actions sorted by due date (near → far); postpone always last. */
	orderedActions: IRScheduleMenuAction[];
};

/** Format next-rep like the calendar materials scheduling menu. */
export function formatParagraphScheduleDueLabel(
	nextRepDate: number,
	nowMs: number = Date.now(),
): string {
	if (!(nextRepDate > 0)) {
		return i18n.t("irSidebar.controls.unscheduled");
	}
	const due = new Date(nextRepDate);
	const now = new Date(nowMs);
	now.setHours(0, 0, 0, 0);
	const diffDays = Math.floor((due.getTime() - now.getTime()) / 86_400_000);
	if (diffDays < 0) {
		return i18n.t("irSidebar.controls.overdueDays", {
			count: Math.abs(diffDays),
		});
	}
	if (diffDays === 0) {
		return i18n.t("irSidebar.controls.dueToday");
	}
	if (diffDays === 1) {
		return i18n.t("irSidebar.controls.dueTomorrow");
	}
	return i18n.t("irSidebar.controls.dueInDays", { count: diffDays });
}

export function sortParagraphScheduleActionsByDueDate(
	nextRepDateByAction: Partial<Record<IRScheduleMenuAction, number>>,
): IRScheduleMenuAction[] {
	const arrange = (["intensive", "normal", "slow"] as const).slice().sort((a, b) => {
		const dateA = nextRepDateByAction[a] ?? Number.MAX_SAFE_INTEGER;
		const dateB = nextRepDateByAction[b] ?? Number.MAX_SAFE_INTEGER;
		return dateA - dateB;
	});
	return [...arrange, "postpone"];
}

/**
 * Preview intensive/normal/slow/postpone for the workbench — same formulas as
 * the calendar materials scheduling menu.
 */
export function previewParagraphScheduleMenu(
	app: App,
	block: IRBlockV4,
	options?: {
		tagGroupIntervalFactor?: number;
		postponeContextDate?: Date | string | number | null;
		nowMs?: number;
	},
): ParagraphWorkbenchSchedulePreview {
	const input = buildScheduleModePreviewInput(
		app,
		block,
		options?.tagGroupIntervalFactor ?? 1,
		options?.postponeContextDate ?? Date.now(),
	);
	const blocksByAction = computeAllScheduleMenuBlocks(block, input);
	const nextRepDateByAction: Partial<Record<IRScheduleMenuAction, number>> = {
		intensive: blocksByAction.intensive.nextRepDate,
		normal: blocksByAction.normal.nextRepDate,
		slow: blocksByAction.slow.nextRepDate,
		postpone: blocksByAction.postpone.nextRepDate,
	};
	const orderedActions = sortParagraphScheduleActionsByDueDate(
		nextRepDateByAction,
	);
	const nowMs = options?.nowMs ?? Date.now();
	const dateByAction = {
		intensive: formatParagraphScheduleDueLabel(
			blocksByAction.intensive.nextRepDate,
			nowMs,
		),
		normal: formatParagraphScheduleDueLabel(
			blocksByAction.normal.nextRepDate,
			nowMs,
		),
		slow: formatParagraphScheduleDueLabel(blocksByAction.slow.nextRepDate, nowMs),
		postpone: formatParagraphScheduleDueLabel(
			blocksByAction.postpone.nextRepDate,
			nowMs,
		),
	};

	return {
		dateByAction,
		blocksByAction,
		postponeCount: getManualPostponeCount(block),
		canPostpone: canPostponeBlock(block),
		orderedActions,
	};
}

export { POSTPONE_MAX_COUNT, canPostponeBlock, getManualPostponeCount };
