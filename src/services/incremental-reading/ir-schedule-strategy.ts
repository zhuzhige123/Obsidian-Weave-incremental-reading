import type { IRAdvancedScheduleSettings } from "../../types/ir-types";

export type IRScheduleAdvanceMode = "intensive" | "normal" | "slow";

/** Universal menu seed intervals (calendar Intensive / Normal / Slow). */
const DEFAULT_INTERVALS: Record<IRScheduleAdvanceMode, number> = {
	intensive: 1,
	normal: 3,
	slow: 7,
};

const DEFAULT_MULTIPLIERS: Record<IRScheduleAdvanceMode, number> = {
	intensive: 0.5,
	normal: 1,
	slow: 1.8,
};

/** Soft daily-appearance preference from user settings (no strategy lock). */
export function resolveEffectiveMaxAppearancesPerDay(
	settings: Pick<IRAdvancedScheduleSettings, "maxAppearancesPerDay"> | null | undefined,
): number {
	const raw = Number(settings?.maxAppearancesPerDay ?? 2);
	if (!Number.isFinite(raw)) {
		return 2;
	}
	return Math.max(1, Math.min(5, Math.round(raw)));
}

export function resolveScheduleMenuDefaultIntervals(): Record<
	IRScheduleAdvanceMode,
	number
> {
	return DEFAULT_INTERVALS;
}

export function resolveScheduleMenuIntervalMultipliers(): Record<
	IRScheduleAdvanceMode,
	number
> {
	return DEFAULT_MULTIPLIERS;
}

/**
 * Map completion rating (1–4) onto the calendar menu modes so workbench
 * completion shares the same interval formula as intensive/normal/slow.
 */
export function mapCompletionRatingToScheduleMode(
	rating: number,
): IRScheduleAdvanceMode {
	if (rating <= 1) return "intensive";
	if (rating >= 4) return "slow";
	if (rating === 2) return "intensive";
	return "normal";
}

/**
 * autoPostpone modulates how early load deferral kicks in when load-based defer is on.
 * - off: keep full stretch (defer later)
 * - gentle: unchanged stretch
 * - aggressive: tighter stretch → more items slide sooner
 */
export function resolveEffectiveFlowStretchPercent(
	flowStretchPercent: number | undefined,
	autoPostponeStrategy: IRAdvancedScheduleSettings["autoPostponeStrategy"] | undefined,
): number {
	const base = Math.max(0, Math.min(40, Number(flowStretchPercent ?? 15) || 0));
	if (autoPostponeStrategy === "aggressive") {
		return Math.round(base * 0.5);
	}
	if (autoPostponeStrategy === "off") {
		return Math.max(base, Math.round(base * 1.25));
	}
	return base;
}
