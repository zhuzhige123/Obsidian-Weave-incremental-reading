import { describe, expect, it } from "vitest";
import { LICENSE_CLOUD_REVALIDATION_DAYS } from "../../config/license-cloud-config";
import { resolveProductOfflineAvailableExpiresAtMs } from "../license-validation-lease";
import { getOfflineGraceRemainingDays } from "../offline-grace-remaining";

describe("resolveProductOfflineAvailableExpiresAtMs", () => {
	it("caps from lastValidatedAt within the product window", () => {
		const now = Date.parse("2026-11-17T00:00:00.000Z");
		const lastValidatedAt = "2026-11-15T00:00:00.000Z";
		const expires = resolveProductOfflineAvailableExpiresAtMs(
			{ cloudSync: { lastValidatedAt }, activatedAt: "2026-01-01T00:00:00.000Z" },
			now
		);
		expect(expires).toBe(
			Date.parse(lastValidatedAt) + LICENSE_CLOUD_REVALIDATION_DAYS * 24 * 60 * 60 * 1000
		);
	});
});

describe("getOfflineGraceRemainingDays", () => {
	it("ceils remaining whole days and never goes negative", () => {
		const now = Date.parse("2026-11-17T00:00:00.000Z");
		expect(getOfflineGraceRemainingDays(now + 3 * 24 * 60 * 60 * 1000, now)).toBe(3);
		expect(getOfflineGraceRemainingDays(now - 1000, now)).toBe(0);
	});
});
