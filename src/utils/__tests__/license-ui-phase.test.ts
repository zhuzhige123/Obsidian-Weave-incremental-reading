import { describe, expect, it } from "vitest";
import {
	hasPersistedLicenseRecord,
	mapPhaseToRuntimeStatus,
	resolveLicenseUiPhase,
} from "../license-ui-phase";
import type { LicenseInfo } from "../../types/license";

function makeLicense(partial?: Partial<LicenseInfo>): LicenseInfo {
	return {
		activationCode: "CODE",
		isActivated: true,
		activatedAt: "2026-01-01T00:00:00.000Z",
		deviceFingerprint: "fp",
		...partial,
	} as LicenseInfo;
}

describe("license UI phase", () => {
	it("keeps status card when a local record exists even if premium is blocked", () => {
		const phase = resolveLicenseUiPhase({
			hasLicenseRecord: true,
			runtimePremiumActive: false,
			verificationPending: false,
			offlineGraceExpiresAtMs: null,
		});
		expect(phase).toBe("blocked");
		expect(mapPhaseToRuntimeStatus(phase)).toBe("failed");
	});

	it("shows offline grace when premium is active under lease", () => {
		const phase = resolveLicenseUiPhase({
			hasLicenseRecord: true,
			runtimePremiumActive: true,
			verificationPending: false,
			offlineGraceExpiresAtMs: Date.now() + 60_000,
		});
		expect(phase).toBe("active-offline");
		expect(mapPhaseToRuntimeStatus(phase)).toBe("active");
	});

	it("detects persisted records via activation code", () => {
		expect(
			hasPersistedLicenseRecord({
				localLicenses: [makeLicense()],
			})
		).toBe(true);
		expect(hasPersistedLicenseRecord({ localLicenses: [] })).toBe(false);
	});
});
