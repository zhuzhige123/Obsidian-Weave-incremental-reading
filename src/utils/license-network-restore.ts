import type { Plugin } from "obsidian";
import { get } from "svelte/store";
import { PremiumFeatureGuard } from "../services/premium/PremiumFeatureGuard";
import { licenseManager } from "./licenseManager";
import { getPluginLocalLicenses, type LicenseCapablePluginLike } from "./plugin-license";

const NETWORK_RESTORE_DEBOUNCE_MS = 800;

export interface LicenseNetworkRestoreTarget extends LicenseCapablePluginLike {
	refreshPremiumState(options?: { forceCloudValidation?: boolean }): Promise<void>;
}

export interface LicenseNetworkRestoreOptions {
	debounceMs?: number;
	nowMs?: () => number;
}

/**
 * Whether cloud alignment should run once connectivity returns:
 * pending/failed registration, persisted soft-offline flag, or in-process awaiting flag.
 */
export function licenseNeedsNetworkRestore(
	plugin: LicenseCapablePluginLike | null | undefined,
	nowMs = Date.now()
): boolean {
	if (licenseManager.isAwaitingOnlineReconcile()) {
		return true;
	}

	const licenses = getPluginLocalLicenses(plugin);
	if (
		licenses.some((license) => {
			if (!license.isActivated || !String(license.activationCode || "").trim()) {
				return false;
			}
			if (license.cloudSync?.needsOnlineReconcile) {
				return true;
			}
			const status = license.cloudSync?.status;
			return status === "pending" || status === "failed";
		})
	) {
		return true;
	}

	const offlineGraceExpiresAtMs = get(PremiumFeatureGuard.getInstance().offlineGraceExpiresAtMs);
	return typeof offlineGraceExpiresAtMs === "number" && offlineGraceExpiresAtMs > nowMs;
}

/**
 * When connectivity may have returned (browser `online`, or Obsidian window focus),
 * force a cloud reconcile for pending / offline-available licenses.
 */
export function registerLicenseNetworkRestore(
	plugin: Plugin,
	target: LicenseNetworkRestoreTarget,
	options?: LicenseNetworkRestoreOptions
): () => void {
	const debounceMs = options?.debounceMs ?? NETWORK_RESTORE_DEBOUNCE_MS;
	const nowMs = options?.nowMs ?? (() => Date.now());
	let pendingTimer: number | null = null;
	let reconcileInFlight: Promise<void> | null = null;

	const runReconcile = async (): Promise<void> => {
		if (!licenseNeedsNetworkRestore(target, nowMs())) {
			return;
		}
		if (reconcileInFlight) {
			await reconcileInFlight;
			if (!licenseNeedsNetworkRestore(target, nowMs())) {
				return;
			}
		}
		reconcileInFlight = target
			.refreshPremiumState({ forceCloudValidation: true })
			.finally(() => {
				reconcileInFlight = null;
			});
		await reconcileInFlight;
	};

	const scheduleReconcile = (): void => {
		if (typeof window === "undefined") {
			void runReconcile();
			return;
		}
		if (pendingTimer !== null) {
			window.clearTimeout(pendingTimer);
		}
		pendingTimer = window.setTimeout(() => {
			pendingTimer = null;
			void runReconcile();
		}, debounceMs);
	};

	const handleFocusRestore = (): void => {
		if (!licenseNeedsNetworkRestore(target, nowMs())) {
			return;
		}
		scheduleReconcile();
	};

	plugin.registerDomEvent(window, "online", scheduleReconcile);
	plugin.registerDomEvent(window, "focus", handleFocusRestore);
	plugin.registerDomEvent(activeDocument, "visibilitychange", () => {
		if (!activeDocument.hidden) {
			handleFocusRestore();
		}
	});

	return () => {
		if (pendingTimer !== null && typeof window !== "undefined") {
			window.clearTimeout(pendingTimer);
			pendingTimer = null;
		}
	};
}
