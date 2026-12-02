import type { EffectiveLicenseState, LicenseInfo } from "../types/license";
import type { LicenseValidationIssue } from "./license-validation-issue";

/**
 * Single UI phase for the license settings surface.
 * Local records are never implied deleted by network / premium runtime failures.
 */
export type LicenseUiPhase =
	| "empty"
	| "pending"
	| "active-online"
	| "active-offline"
	| "blocked";

export interface ResolveLicenseUiPhaseInput {
	hasLicenseRecord: boolean;
	runtimePremiumActive: boolean;
	verificationPending: boolean;
	offlineGraceExpiresAtMs: number | null;
	nowMs?: number;
}

export function hasPersistedLicenseRecord(input: {
	localLicenses?: LicenseInfo[];
	inheritedLicenses?: LicenseInfo[];
	legacyLicense?: LicenseInfo | null;
}): boolean {
	const isRecord = (license: LicenseInfo | null | undefined): boolean =>
		Boolean(license?.isActivated && String(license.activationCode || "").trim());

	return (
		(input.localLicenses ?? []).some((license) => isRecord(license)) ||
		(input.inheritedLicenses ?? []).some((license) => isRecord(license)) ||
		isRecord(input.legacyLicense)
	);
}

export function resolveLicenseUiPhase(input: ResolveLicenseUiPhaseInput): LicenseUiPhase {
	const nowMs = input.nowMs ?? Date.now();
	const offlineGraceActive =
		input.runtimePremiumActive &&
		typeof input.offlineGraceExpiresAtMs === "number" &&
		input.offlineGraceExpiresAtMs > nowMs;

	if (input.runtimePremiumActive) {
		return offlineGraceActive ? "active-offline" : "active-online";
	}

	if (!input.hasLicenseRecord) {
		return "empty";
	}

	if (input.verificationPending) {
		return "pending";
	}

	return "blocked";
}

export function pickDisplayLicense(input: {
	effectiveState?: EffectiveLicenseState | null;
	legacyLicense?: LicenseInfo | null;
}): LicenseInfo | null {
	const state = input.effectiveState;
	return (
		state?.primaryLicense ||
		state?.localLicenses.find((license) => String(license.activationCode || "").trim()) ||
		state?.inheritedLicenses.find((license) => String(license.activationCode || "").trim()) ||
		(input.legacyLicense?.activationCode ? input.legacyLicense : null) ||
		null
	);
}

export function mapPhaseToRuntimeStatus(
	phase: LicenseUiPhase
): "active" | "pending" | "failed" | "inactive" {
	switch (phase) {
		case "active-online":
		case "active-offline":
			return "active";
		case "pending":
			return "pending";
		case "blocked":
			return "failed";
		case "empty":
		default:
			return "inactive";
	}
}

export type { LicenseValidationIssue };
