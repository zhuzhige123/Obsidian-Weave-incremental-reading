import { describe, expect, it } from "vitest";
import { initI18n } from "../../../utils/i18n";
import {
	getDefaultIRPremiumFeaturePreviewId,
	getIRPremiumFeaturePreviewContent,
} from "../ir-premium";
import { IR_PREMIUM_FEATURES } from "../ir-premium-features";

describe("getIRPremiumFeaturePreviewContent", () => {
	it("returns full free and premium feature lists", async () => {
		await initI18n();
		const preview = getIRPremiumFeaturePreviewContent(
			IR_PREMIUM_FEATURES.IMPORT_EXTERNAL_READING_POINTS,
		);

		expect(preview.title.length).toBeGreaterThan(0);
		expect(preview.freeFeatures.length).toBeGreaterThan(1);
		expect(preview.premiumFeatures.length).toBeGreaterThan(1);
		expect(
			preview.freeFeatures.some(
				(item) =>
					/导入阅读材料|Import reading materials/i.test(item.title) &&
					/Excalidraw|Canvas|块链接|block links|web links|网页/i.test(
						item.description,
					),
			),
		).toBe(true);
		expect(
			preview.freeFeatures.some((item) =>
				/设置优先级|Set priority/i.test(item.title),
			),
		).toBe(true);
		expect(
			preview.freeFeatures.some((item) =>
				/溯源跳转|Source-trace jump/i.test(item.title),
			),
		).toBe(true);
		expect(
			preview.freeFeatures.some((item) =>
				/数据管理|Data management/i.test(item.title),
			),
		).toBe(true);
		expect(
			preview.premiumFeatures.some(
				(item) =>
					item.featureId === IR_PREMIUM_FEATURES.IMPORT_EXTERNAL_READING_POINTS,
			),
		).toBe(true);
	});

	it("uses the first premium feature as the default preview anchor", () => {
		expect(getDefaultIRPremiumFeaturePreviewId()).toBe(
			IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
		);
	});

	it("lists paragraph workbench and advanced analytics charts as premium", async () => {
		await initI18n();
		const preview = getIRPremiumFeaturePreviewContent(
			IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
		);
		expect(
			preview.premiumFeatures.some(
				(item) => item.featureId === IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
			),
		).toBe(true);
		expect(
			preview.premiumFeatures.some(
				(item) =>
					item.featureId === IR_PREMIUM_FEATURES.PARAGRAPH_ROAM_SETTINGS,
			),
		).toBe(true);
		expect(
			preview.premiumFeatures.some(
				(item) => item.featureId === IR_PREMIUM_FEATURES.ANALYTICS_VIEW,
			),
		).toBe(true);
		expect(
			preview.freeFeatures.some(
				(item) =>
					item.title.includes("Activity") ||
					item.title.includes("活跃趋势"),
			),
		).toBe(true);
	});

	it("lists continuous reading, batch operations, and calendar list options as premium", async () => {
		await initI18n();
		const preview = getIRPremiumFeaturePreviewContent(
			IR_PREMIUM_FEATURES.CONTINUOUS_READING,
		);
		expect(
			preview.premiumFeatures.some(
				(item) => item.featureId === IR_PREMIUM_FEATURES.CONTINUOUS_READING,
			),
		).toBe(true);
		expect(
			preview.premiumFeatures.some(
				(item) => item.featureId === IR_PREMIUM_FEATURES.BATCH_OPERATIONS,
			),
		).toBe(true);
		expect(
			preview.premiumFeatures.some(
				(item) => item.featureId === IR_PREMIUM_FEATURES.CALENDAR_LIST_OPTIONS,
			),
		).toBe(true);
	});

	it("appends exclusive community as a listing-only premium benefit", async () => {
		await initI18n();
		const preview = getIRPremiumFeaturePreviewContent(
			IR_PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
		);
		const community = preview.premiumFeatures.find(
			(item) => !item.featureId && /社群|community/i.test(item.title),
		);
		expect(community).toBeTruthy();
		expect(community?.description.length).toBeGreaterThan(0);
		expect(preview.premiumFeatures.at(-1)?.title).toBe(community?.title);
	});
});
