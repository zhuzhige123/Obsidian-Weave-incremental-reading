import { beforeEach, describe, expect, it } from "vitest";
import { PremiumFeatureGuard } from "../../services/premium/PremiumFeatureGuard";
import { licenseNeedsNetworkRestore } from "../license-network-restore";
import { licenseManager } from "../licenseManager";
import type { LicenseInfo } from "../../types/license";
import { DEVICE_FINGERPRINT_VERSION } from "../device-fingerprint";

function buildLicense(overrides: Partial<LicenseInfo> = {}): LicenseInfo {
	return {
		activationCode: "signed-code",
		isActivated: true,
		activatedAt: "2026-04-01T00:00:00.000Z",
		deviceFingerprint: "device",
		fingerprintVersion: DEVICE_FINGERPRINT_VERSION,
		expiresAt: "2099-04-01T00:00:00.000Z",
		productVersion: "0.7.20",
		licenseType: "lifetime",
		boundEmail: "owner@example.com",
		...overrides,
	};
}

describe("licenseNeedsNetworkRestore (IR)", () => {
	beforeEach(() => {
		PremiumFeatureGuard.getInstance().offlineGraceExpiresAtMs.set(null);
		(licenseManager as any).awaitingOnlineReconcile = false;
	});

	it("detects persisted needsOnlineReconcile after restart", () => {
		const plugin = {
			getLocalLicenses: () => [
				buildLicense({
					cloudSync: {
						status: "synced",
						syncedAt: new Date().toISOString(),
						lastValidatedAt: new Date().toISOString(),
						needsOnlineReconcile: true,
					},
				}),
			],
		};

		expect(licenseNeedsNetworkRestore(plugin)).toBe(true);
	});

	it("detects active offline grace presentation", () => {
		const now = Date.now();
		PremiumFeatureGuard.getInstance().offlineGraceExpiresAtMs.set(now + 60_000);
		expect(licenseNeedsNetworkRestore({ getLocalLicenses: () => [] }, now)).toBe(true);
	});

	it("returns false when fully online with no pending work", () => {
		const plugin = {
			getLocalLicenses: () => [
				buildLicense({
					cloudSync: {
						status: "synced",
						syncedAt: new Date().toISOString(),
						lastValidatedAt: new Date().toISOString(),
					},
				}),
			],
		};
		expect(licenseNeedsNetworkRestore(plugin)).toBe(false);
	});
});
