import { PremiumFeatureGuard } from "../services/premium/PremiumFeatureGuard";
import {
	DEFAULT_LICENSE_INFO,
	type EffectiveLicenseState,
	type LicenseInfo,
	type LicenseStore,
	type LicensedProduct,
} from "../types/license";
import { markLicenseInactiveKeepingCredentials } from "./license-deactivate-keeping-credentials";
import { licenseManager } from "./licenseManager";
import {
	getLegacyPrimaryLicense,
	getProductFromPluginId,
	normalizeLicenseStore,
	resolveEffectiveLicenseState,
} from "./license-state";
import { emitWeaveLicenseChanged } from "./license-sync-bridge";

export type PluginActivationRemovalKind =
	| "none"
	| "local-only"
	| "inherited-only"
	| "local-and-inherited";

export interface RemovePluginActivationOptions {
	disableInheritedLicenses?: boolean;
}

export interface RemovePluginActivationResult {
	removalKind: PluginActivationRemovalKind;
	nextState: EffectiveLicenseState;
}

export interface LicenseCapablePluginLike {
	manifest?: {
		id?: string;
	};
	app?: {
		workspace?: {
			trigger?: (name: string, ...args: unknown[]) => void;
		};
	};
	settings?: {
		license?: LicenseInfo;
		licenseState?: LicenseStore;
		allowInheritedLicenses?: boolean;
	};
	getLicensedProductId?: () => LicensedProduct;
	getLocalLicenses?: () => LicenseInfo[];
	getInheritedLicenses?: () => LicenseInfo[];
	getEffectiveLicenseState?: () => EffectiveLicenseState;
	saveSettings?: () => Promise<void>;
}

export interface LicenseReconcileResult {
	hasValidLicense: boolean;
	firstError?: string;
	didRevoke: boolean;
	didMutateValidLicenses: boolean;
}

export function getPluginLicensedProduct(
	plugin: LicenseCapablePluginLike | null | undefined,
): LicensedProduct {
	return (
		plugin?.getLicensedProductId?.() ??
		getProductFromPluginId(plugin?.manifest?.id)
	);
}

export function getPluginLocalLicenses(
	plugin: LicenseCapablePluginLike | null | undefined,
): LicenseInfo[] {
	if (!plugin) {
		return [];
	}

	if (typeof plugin.getLocalLicenses === "function") {
		return plugin.getLocalLicenses();
	}

	return normalizeLicenseStore(
		plugin.settings?.license,
		plugin.settings?.licenseState,
	).localLicenses;
}

export function getPluginInheritedLicenses(
	plugin: LicenseCapablePluginLike | null | undefined,
): LicenseInfo[] {
	if (!plugin) {
		return [];
	}

	if (typeof plugin.getInheritedLicenses === "function") {
		return plugin.getInheritedLicenses();
	}

	return [];
}

export function getPluginEffectiveLicenseState(
	plugin: LicenseCapablePluginLike | null | undefined,
): EffectiveLicenseState {
	if (plugin?.getEffectiveLicenseState) {
		return plugin.getEffectiveLicenseState();
	}

	return resolveEffectiveLicenseState({
		product: getPluginLicensedProduct(plugin),
		localLicenses: getPluginLocalLicenses(plugin),
		inheritedLicenses: getPluginInheritedLicenses(plugin),
	});
}

export function syncPluginLicenseSettings(
	plugin: LicenseCapablePluginLike | null | undefined,
): void {
	if (!plugin?.settings) {
		return;
	}

	const normalizedStore = normalizeLicenseStore(
		plugin.settings.license,
		plugin.settings.licenseState,
	);
	plugin.settings.licenseState = normalizedStore;
	plugin.settings.license = getLegacyPrimaryLicense(
		normalizedStore.localLicenses,
	);
}

export function upsertPluginLocalLicense(
	plugin: LicenseCapablePluginLike | null | undefined,
	license: LicenseInfo,
): void {
	if (!plugin?.settings) {
		return;
	}

	const existingLicenses = getPluginLocalLicenses(plugin);
	const nextLicenses = existingLicenses.filter(
		(existingLicense) =>
			existingLicense.activationCode !== license.activationCode,
	);
	nextLicenses.unshift(license);

	plugin.settings.licenseState = {
		localLicenses: nextLicenses,
		updatedAt: new Date().toISOString(),
	};
	syncPluginLicenseSettings(plugin);
}

export function markPluginLocalLicensesCleared(
	plugin: LicenseCapablePluginLike | null | undefined,
): void {
	if (!plugin?.settings) {
		return;
	}

	const clearedAt = new Date().toISOString();
	plugin.settings.license = {
		...DEFAULT_LICENSE_INFO,
	};
	plugin.settings.licenseState = {
		localLicenses: [],
		updatedAt: clearedAt,
		localLicensesClearedAt: clearedAt,
	};
	syncPluginLicenseSettings(plugin);
}

export function getPluginActivationRemovalKind(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: RemovePluginActivationOptions,
): PluginActivationRemovalKind {
	const hasLocalLicenses = getPluginLocalLicenses(plugin).length > 0;
	const effectiveState = getPluginEffectiveLicenseState(plugin);
	const canDisableInheritedLicenses = Boolean(
		options?.disableInheritedLicenses &&
			plugin?.settings &&
			typeof plugin.settings.allowInheritedLicenses === "boolean" &&
			plugin.settings.allowInheritedLicenses !== false &&
			effectiveState.inheritedLicenses.length > 0,
	);

	if (hasLocalLicenses && canDisableInheritedLicenses) {
		return "local-and-inherited";
	}

	if (hasLocalLicenses) {
		return "local-only";
	}

	if (canDisableInheritedLicenses) {
		return "inherited-only";
	}

	return "none";
}

export function removePluginActivation(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: RemovePluginActivationOptions,
): RemovePluginActivationResult {
	const removalKind = getPluginActivationRemovalKind(plugin, options);

	if (removalKind === "none") {
		return {
			removalKind,
			nextState: getPluginEffectiveLicenseState(plugin),
		};
	}

	if (
		(removalKind === "inherited-only" ||
			removalKind === "local-and-inherited") &&
		plugin?.settings &&
		typeof plugin.settings.allowInheritedLicenses === "boolean"
	) {
		plugin.settings.allowInheritedLicenses = false;
	}

	if (removalKind === "local-only" || removalKind === "local-and-inherited") {
		clearPluginLocalLicenses(plugin);
	}

	return {
		removalKind,
		nextState: getPluginEffectiveLicenseState(plugin),
	};
}

export function clearPluginLocalLicenses(
	plugin: LicenseCapablePluginLike | null | undefined,
): void {
	markPluginLocalLicensesCleared(plugin);
}

/**
 * 云端业务校验失败后：取消本地「已激活」态，但保留激活码与绑定邮箱。
 * 不应用于纯网络失败（那种应继续保持可用）。
 */
export function deactivatePluginLicensesKeepingCredentials(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: {
		errorMessage?: string;
		activationCodes?: ReadonlySet<string>;
	},
): boolean {
	if (!plugin?.settings) {
		return false;
	}

	const licenses = getPluginLocalLicenses(plugin);
	if (licenses.length === 0) {
		return false;
	}

	let changed = false;
	for (const license of licenses) {
		const code = license.activationCode?.trim() ?? "";
		if (!code) {
			continue;
		}
		if (options?.activationCodes && !options.activationCodes.has(code)) {
			continue;
		}
		if (markLicenseInactiveKeepingCredentials(license, options?.errorMessage)) {
			changed = true;
		}
	}

	if (!changed) {
		return false;
	}

	plugin.settings.licenseState = {
		localLicenses: [...licenses],
		updatedAt: new Date().toISOString(),
	};
	syncPluginLicenseSettings(plugin);
	return true;
}

function applyGuardFromPlugin(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: { offlineGraceExpiresAtMs?: number | null },
): void {
	PremiumFeatureGuard.getInstance().applyResolvedLicenses({
		product: getPluginLicensedProduct(plugin),
		localLicenses: getPluginLocalLicenses(plugin),
		inheritedLicenses: getPluginInheritedLicenses(plugin),
		...(options?.offlineGraceExpiresAtMs !== undefined
			? { offlineGraceExpiresAtMs: options.offlineGraceExpiresAtMs }
			: {}),
	});
}

/**
 * 许可证单一对账入口：每条已激活许可证只校验一次；
 * 业务失败则吊销并保留激活码；最后把结果应用到守卫（不再二次云端校验）。
 * 跳过已是未激活的草稿，避免启动时误弹「许可证失效」。
 */
export async function reconcilePluginLicenses(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: {
		persist?: boolean;
		notifyUi?: boolean;
		forceCloudValidation?: boolean;
	},
): Promise<LicenseReconcileResult> {
	const product = getPluginLicensedProduct(plugin);
	const licenses = getPluginLocalLicenses(plugin);

	if (licenses.length === 0) {
		applyGuardFromPlugin(plugin);
		return {
			hasValidLicense: false,
			didRevoke: false,
			didMutateValidLicenses: false,
		};
	}

	if (options?.forceCloudValidation) {
		licenseManager.prepareForcedCloudRevalidation();
	}

	let hasValidLicense = false;
	let firstError: string | undefined;
	let didRevoke = false;
	let didMutateValidLicenses = false;
	let offlineGraceExpiresAtMs: number | null | undefined;

	for (const license of licenses) {
		if (!license.isActivated || !license.activationCode?.trim()) {
			continue;
		}

		const snapshot = JSON.stringify(license);
		const result = await licenseManager.validateCurrentLicense(license, {
			targetProduct: product,
			forceCloudValidation: options?.forceCloudValidation === true,
		});

		if (result.isValid) {
			hasValidLicense = true;
			if (JSON.stringify(license) !== snapshot) {
				didMutateValidLicenses = true;
			}
			if (typeof result.offlineGraceExpiresAtMs === "number") {
				offlineGraceExpiresAtMs =
					typeof offlineGraceExpiresAtMs === "number"
						? Math.min(offlineGraceExpiresAtMs, result.offlineGraceExpiresAtMs)
						: result.offlineGraceExpiresAtMs;
			} else if (
				result.offlineGraceExpiresAtMs === null &&
				offlineGraceExpiresAtMs === undefined
			) {
				offlineGraceExpiresAtMs = null;
			}
			continue;
		}

		firstError ??= result.error;
		if (markLicenseInactiveKeepingCredentials(license, result.error)) {
			didRevoke = true;
		}
	}

	if (didRevoke || didMutateValidLicenses) {
		if (plugin?.settings) {
			plugin.settings.licenseState = {
				localLicenses: [...licenses],
				updatedAt: new Date().toISOString(),
			};
			syncPluginLicenseSettings(plugin);
		}
	}

	applyGuardFromPlugin(plugin, { offlineGraceExpiresAtMs });

	if ((didRevoke || didMutateValidLicenses) && options?.persist !== false) {
		if (typeof plugin?.saveSettings === "function") {
			await plugin.saveSettings();
		}
	}

	if (
		(didRevoke || didMutateValidLicenses) &&
		options?.notifyUi !== false &&
		plugin &&
		"app" in plugin &&
		plugin.app
	) {
		emitWeaveLicenseChanged(plugin.app);
	}

	return {
		hasValidLicense,
		firstError,
		didRevoke,
		didMutateValidLicenses,
	};
}

/**
 * 取消激活态并同步守卫 / 持久化 / 跨插件通知；保留激活码与邮箱。
 */
export async function revokePluginActivationKeepingCredentials(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: {
		errorMessage?: string;
		activationCodes?: ReadonlySet<string>;
		persist?: boolean;
	},
): Promise<boolean> {
	const changed = deactivatePluginLicensesKeepingCredentials(plugin, {
		errorMessage: options?.errorMessage,
		activationCodes: options?.activationCodes,
	});
	if (!changed) {
		return false;
	}

	applyGuardFromPlugin(plugin);

	if (options?.persist !== false && typeof plugin?.saveSettings === "function") {
		await plugin.saveSettings();
	}

	if (plugin && "app" in plugin && plugin.app) {
		emitWeaveLicenseChanged(plugin.app);
	}

	return true;
}

/**
 * 立即移除本插件本地激活状态（用户明确重置），并同步高级功能守卫。
 */
export async function resetPluginLicenseActivation(
	plugin: LicenseCapablePluginLike | null | undefined,
	options?: { persist?: boolean },
): Promise<void> {
	clearPluginLocalLicenses(plugin);

	applyGuardFromPlugin(plugin);

	if (options?.persist === false) {
		return;
	}

	if (typeof plugin?.saveSettings === "function") {
		await plugin.saveSettings();
	}

	if (plugin && "app" in plugin && plugin.app) {
		emitWeaveLicenseChanged(plugin.app);
	}
}
