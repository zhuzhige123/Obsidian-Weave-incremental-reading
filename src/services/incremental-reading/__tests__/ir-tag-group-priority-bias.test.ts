import { describe, expect, it, vi } from "vitest";
import type { IRPlannedScheduleItem } from "../IRScheduleKernel";
import { applyTagGroupPriorityBiasesToItems } from "../ir-tag-group-priority-bias";
import { computeTagGroupPriorityBias } from "../IRTagGroupService";

function makeItem(
	id: string,
	tagGroupId: string,
	priority = 5,
): IRPlannedScheduleItem {
	return {
		id,
		title: id,
		sourceFile: `notes/${id}.md`,
		topicKey: `tag:${tagGroupId}`,
		tagGroupId,
		priority,
		intervalDays: 1,
		scheduleStatus: "scheduled",
		nextRepDate: Date.now(),
		nextReviewDate: new Date(),
		estimatedMinutes: 5,
		sourceType: "chunk",
		explanation: {
			primaryReason: "test",
			secondaryReasons: [],
			manualPriority: priority,
			effectivePriority: priority,
			isOverdue: false,
			overdueDays: 0,
			hasManualSchedule: false,
			estimatedMinutes: 5,
			scoreBreakdown: {
				importanceScore: 5,
				memoryPrioritySignalScore: 0,
				urgencyScore: 4,
				difficultyScore: 3,
				stalenessScore: 0,
				engagementScore: 0,
				continuityScore: 0,
				fatiguePenalty: 0,
				manualBiasScore: 5,
				timeCostScore: 1,
				loadPenalty: 0,
				volatilityPenalty: 0,
				compositeScore: 5,
			},
			compositeScore: 5,
		},
	};
}

describe("applyTagGroupPriorityBiasesToItems", () => {
	it("gives denser intervalFactor a higher positive bias than looser groups", async () => {
		const dense = makeItem("dense", "dense", 5);
		const loose = makeItem("loose", "loose", 5.1);
		const getProfile = vi.fn(async (groupId: string) => {
			if (groupId === "dense") {
				return { groupId, intervalFactorBase: 1.2, sampleCount: 8 };
			}
			return { groupId, intervalFactorBase: 1.8, sampleCount: 8 };
		});

		await applyTagGroupPriorityBiasesToItems(
			[dense, loose],
			{ enableTagGroupPrior: true, defaultIntervalFactor: 1.5 },
			{ getProfile },
		);

		expect(dense.tagGroupPriorityBias!).toBeGreaterThan(
			loose.tagGroupPriorityBias!,
		);
		expect(dense.tagGroupPriorityBias!).toBe(
			computeTagGroupPriorityBias(
				{ intervalFactorBase: 1.2, sampleCount: 8 },
				{ groupId: "dense", defaultIntervalFactor: 1.5 },
			),
		);
		expect(
			dense.explanation.secondaryReasons.some((r) =>
				r.startsWith("标签组倾向 "),
			),
		).toBe(true);
	});

	it("clears biases when enableTagGroupPrior is false", async () => {
		const dense = makeItem("dense", "dense");
		dense.tagGroupPriorityBias = 0.4;
		const getProfile = vi.fn();

		await applyTagGroupPriorityBiasesToItems(
			[dense],
			{ enableTagGroupPrior: false, defaultIntervalFactor: 1.5 },
			{ getProfile },
		);

		expect(dense.tagGroupPriorityBias).toBe(0);
		expect(getProfile).not.toHaveBeenCalled();
	});
});
