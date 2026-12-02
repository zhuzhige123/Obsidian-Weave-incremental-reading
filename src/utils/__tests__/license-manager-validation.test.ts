import { describe, expect, it, vi } from "vitest";
import { LicenseManager } from "../licenseManager";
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
		issuedProductId: "weave-incremental-reading",
		entitlements: ["ir-premium"],
		...overrides,
	};
}

function createManager() {
	const manager = new LicenseManager();
	manager.initializeCloud({} as any);
	const cloudValidator = {
		setApp: vi.fn(),
		validate: vi.fn(),
		activate: vi.fn(),
		clearCache: vi.fn(),
	};
	(manager as any).cloudValidator = cloudValidator;
	vi.spyOn(manager as any, "generateDeviceFingerprint").mockResolvedValue("device");
	vi.spyOn(manager, "validateActivationCode").mockResolvedValue({ isValid: true });
	return { manager, cloudValidator };
}

describe("LicenseManager current license validation (IR)", () => {
	it("skips cloud when lastValidatedAt is still inside the durable revalidation window", async () => {
		const { manager, cloudValidator } = createManager();
		cloudValidator.validate.mockResolvedValue({ valid: true });

		const persistedAt = new Date().toISOString();
		const result = await manager.validateCurrentLicense(
			buildLicense({
				cloudSync: {
					status: "synced",
					syncedAt: persistedAt,
					lastValidatedAt: persistedAt,
				},
			})
		);

		expect(result.isValid).toBe(true);
		expect(cloudValidator.validate).not.toHaveBeenCalled();
	});

	it("forceCloudValidation bypasses the durable skip window", async () => {
		const { manager, cloudValidator } = createManager();
		cloudValidator.validate.mockResolvedValue({ valid: true });

		const persistedAt = new Date().toISOString();
		const result = await manager.validateCurrentLicense(
			buildLicense({
				cloudSync: {
					status: "synced",
					syncedAt: persistedAt,
					lastValidatedAt: persistedAt,
				},
			}),
			{ forceCloudValidation: true }
		);

		expect(result.isValid).toBe(true);
		expect(cloudValidator.validate).toHaveBeenCalledTimes(1);
		expect(cloudValidator.validate.mock.calls[0]?.[3]).toEqual({ bypassCache: true });
	});

	it("keeps local authorization on network soft-fail and persists needsOnlineReconcile", async () => {
		const { manager, cloudValidator } = createManager();
		cloudValidator.validate.mockResolvedValue({
			valid: false,
			is_network_error: true,
		});

		const license = buildLicense();
		const result = await manager.validateCurrentLicense(license);

		expect(result.isValid).toBe(true);
		expect(typeof result.offlineGraceExpiresAtMs).toBe("number");
		expect(manager.isAwaitingOnlineReconcile()).toBe(true);
		expect(license.cloudSync?.needsOnlineReconcile).toBe(true);
	});

	it("blocks durable skip after restart when needsOnlineReconcile was persisted", async () => {
		const { manager, cloudValidator } = createManager();
		cloudValidator.validate.mockResolvedValue({ valid: true });

		const persistedAt = new Date().toISOString();
		const result = await manager.validateCurrentLicense(
			buildLicense({
				cloudSync: {
					status: "synced",
					syncedAt: persistedAt,
					lastValidatedAt: persistedAt,
					needsOnlineReconcile: true,
				},
			})
		);

		expect(result.isValid).toBe(true);
		expect(cloudValidator.validate).toHaveBeenCalledTimes(1);
		expect(manager.isAwaitingOnlineReconcile()).toBe(false);
	});
});
