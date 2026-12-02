import { describe, expect, it } from "vitest";
import type { LicenseInfo } from "../../types/license";
import { markLicenseInactiveKeepingCredentials } from "../license-deactivate-keeping-credentials";

function createLicense(overrides: Partial<LicenseInfo> = {}): LicenseInfo {
	return {
		activationCode: overrides.activationCode ?? "CODE.SIG",
		isActivated: overrides.isActivated ?? true,
		activatedAt: overrides.activatedAt ?? "2026-05-01T00:00:00.000Z",
		deviceFingerprint: overrides.deviceFingerprint ?? "device",
		expiresAt: overrides.expiresAt ?? "2099-05-01T00:00:00.000Z",
		productVersion: overrides.productVersion ?? "1.0.0",
		licenseType: overrides.licenseType ?? "lifetime",
		boundEmail: overrides.boundEmail ?? "user@example.com",
		cloudSync: overrides.cloudSync,
		maxDevices: overrides.maxDevices ?? 5,
	};
}

describe("markLicenseInactiveKeepingCredentials", () => {
	it("deactivates while keeping activation code and bound email", () => {
		const license = createLicense();
		const changed = markLicenseInactiveKeepingCredentials(license, "设备已挤占");

		expect(changed).toBe(true);
		expect(license.isActivated).toBe(false);
		expect(license.activationCode).toBe("CODE.SIG");
		expect(license.boundEmail).toBe("user@example.com");
		expect(license.cloudSync?.status).toBe("failed");
		expect(license.cloudSync?.errorMessage).toBe("设备已挤占");
	});

	it("does nothing for inactive or empty-code drafts", () => {
		expect(
			markLicenseInactiveKeepingCredentials(
				createLicense({ isActivated: false }),
			),
		).toBe(false);
		expect(
			markLicenseInactiveKeepingCredentials(
				createLicense({ activationCode: "   " }),
			),
		).toBe(false);
	});
});
