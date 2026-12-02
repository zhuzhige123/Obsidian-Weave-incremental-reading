import { LICENSE_CLOUD_REVALIDATION_DAYS } from "../config/license-cloud-config";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Product offline-available window end (LICENSE_CLOUD_REVALIDATION_DAYS),
 * derived from lastValidatedAt or activatedAt.
 */
export function resolveProductOfflineAvailableExpiresAtMs(
	license: {
		activatedAt?: string;
		cloudSync?: { lastValidatedAt?: string };
	},
	nowMs = Date.now()
): number {
	const candidates: number[] = [];
	const lastValidatedMs = Date.parse(String(license.cloudSync?.lastValidatedAt || ""));
	if (Number.isFinite(lastValidatedMs)) {
		candidates.push(lastValidatedMs + LICENSE_CLOUD_REVALIDATION_DAYS * DAY_MS);
	}
	const activatedMs = Date.parse(String(license.activatedAt || ""));
	if (Number.isFinite(activatedMs)) {
		candidates.push(activatedMs + LICENSE_CLOUD_REVALIDATION_DAYS * DAY_MS);
	}
	const preferred = candidates.find((value) => value > nowMs);
	if (typeof preferred === "number") {
		return preferred;
	}
	return nowMs + LICENSE_CLOUD_REVALIDATION_DAYS * DAY_MS;
}
