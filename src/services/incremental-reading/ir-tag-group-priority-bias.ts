import type { IRAdvancedScheduleSettings } from "../../types/ir-types";
import type { IRPlannedScheduleItem } from "./IRScheduleKernel";
import {
	type IRTagGroupService,
	computeTagGroupPriorityBias,
} from "./IRTagGroupService";

/**
 * Apply tag-group priority biases onto planned items (Kernel / plan path).
 * Extracted so bias math can be unit-tested without the V4 study-queue dead path.
 */
export async function applyTagGroupPriorityBiasesToItems(
	items: IRPlannedScheduleItem[],
	planningSettings: Pick<
		IRAdvancedScheduleSettings,
		"enableTagGroupPrior" | "defaultIntervalFactor"
	>,
	tagGroupService: Pick<IRTagGroupService, "getProfile">,
): Promise<void> {
	if (planningSettings.enableTagGroupPrior === false || items.length === 0) {
		for (const item of items) {
			item.tagGroupPriorityBias = 0;
		}
		return;
	}

	const uniqueGroupIds = Array.from(
		new Set(
			items
				.map((item) => String(item.tagGroupId || "default").trim())
				.filter((groupId) => groupId && groupId !== "default"),
		),
	);
	const biasByGroup = new Map<string, number>();
	await Promise.all(
		uniqueGroupIds.map(async (groupId) => {
			const profile = await tagGroupService.getProfile(groupId);
			biasByGroup.set(
				groupId,
				computeTagGroupPriorityBias(profile, {
					groupId,
					defaultIntervalFactor: planningSettings.defaultIntervalFactor,
				}),
			);
		}),
	);

	for (const item of items) {
		const groupId = String(item.tagGroupId || "default").trim() || "default";
		const bias = biasByGroup.get(groupId) ?? 0;
		item.tagGroupPriorityBias = bias;
		item.explanation.secondaryReasons = item.explanation.secondaryReasons.filter(
			(reason) => !reason.startsWith("标签组倾向 "),
		);
		if (Math.abs(bias) >= 0.05) {
			item.explanation.secondaryReasons.push(
				`标签组倾向 ${bias > 0 ? "+" : ""}${bias.toFixed(2)}`,
			);
		}
	}
}
