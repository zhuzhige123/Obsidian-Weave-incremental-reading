/**
 * 赞助人资料（公开署名 / 默默支持）本地写入 + 云端同步。
 */

import type { LicenseInfo } from "../types/license";
import { CloudLicenseValidator } from "./cloudLicenseValidator";
import { logger } from "./logger";
import {
	getPluginLocalLicenses,
	type LicenseCapablePluginLike,
	upsertPluginLocalLicense,
} from "./plugin-license";
import {
	applyCloudSponsorFieldsToLicense,
	applySponsorProfilePatch,
	buildAnonymousSponsorProfilePatch,
	buildNamedSponsorProfilePatch,
	licenseCanSubmitSponsorNickname,
	licenseNeedsSponsorProfilePrompt,
	markSponsorProfileSyncResult,
	normalizeSponsorNickname,
} from "./sponsor-nickname";

export type SponsorProfileSubmitResult = {
	success: boolean;
	license?: LicenseInfo;
	synced?: boolean;
	error?: string;
	/** Network soft-fail: choice kept locally, will retry later. */
	deferredForNetwork?: boolean;
};

function findTargetLocalLicense(
	plugin: LicenseCapablePluginLike
): LicenseInfo | null {
	const licenses = getPluginLocalLicenses(plugin);
	const needingPrompt = licenses.find((license) => licenseNeedsSponsorProfilePrompt(license));
	if (needingPrompt) {
		return needingPrompt;
	}
	return (
		licenses.find((license) => licenseCanSubmitSponsorNickname(license)) ||
		licenses.find((license) => license.isActivated && license.activationCode?.trim()) ||
		null
	);
}

async function persistAndSyncSponsorProfile(
	plugin: LicenseCapablePluginLike,
	patched: LicenseInfo,
	cloudPayload: {
		display: "named" | "anonymous";
		sponsorNickname?: string;
	}
): Promise<SponsorProfileSubmitResult> {
	upsertPluginLocalLicense(plugin, patched);
	if (typeof plugin.saveSettings === "function") {
		try {
			await plugin.saveSettings();
		} catch (error) {
			logger.error("[sponsor-profile] Failed to persist local choice:", error);
			return {
				success: false,
				error: "本地保存失败，请稍后重试",
			};
		}
	}

	const email = String(patched.boundEmail || "").trim();
	const activationCode = String(patched.activationCode || "").trim();
	if (!email || !activationCode) {
		return { success: true, license: patched, synced: false };
	}

	const validator = new CloudLicenseValidator();
	const app = plugin.app as import("obsidian").App | undefined;
	if (app && typeof app.vault !== "undefined") {
		validator.setApp(app);
	}

	try {
		const cloudResult = await validator.updateSponsorProfile({
			activationCode,
			email,
			deviceFingerprint: patched.deviceFingerprint,
			display: cloudPayload.display,
			sponsorNickname: cloudPayload.sponsorNickname,
		});

		if (cloudResult.success) {
			const syncedLicense = markSponsorProfileSyncResult(patched, { ok: true });
			upsertPluginLocalLicense(plugin, syncedLicense);
			if (typeof plugin.saveSettings === "function") {
				await plugin.saveSettings();
			}
			return {
				success: true,
				license: syncedLicense,
				synced: !cloudResult.unsupported,
			};
		}

		const failedLicense = markSponsorProfileSyncResult(patched, {
			ok: false,
			error: cloudResult.error,
			deferredForNetwork: Boolean(cloudResult.is_network_error),
		});
		upsertPluginLocalLicense(plugin, failedLicense);
		if (typeof plugin.saveSettings === "function") {
			await plugin.saveSettings();
		}
		return {
			success: true,
			license: failedLicense,
			synced: false,
			deferredForNetwork: Boolean(cloudResult.is_network_error),
			error: cloudResult.error,
		};
	} catch (error) {
		logger.warn("[sponsor-profile] Cloud sync threw:", error);
		const failedLicense = markSponsorProfileSyncResult(patched, {
			ok: false,
			error: "网络异常",
			deferredForNetwork: true,
		});
		upsertPluginLocalLicense(plugin, failedLicense);
		if (typeof plugin.saveSettings === "function") {
			try {
				await plugin.saveSettings();
			} catch {
				// already saved the choice above
			}
		}
		return {
			success: true,
			license: failedLicense,
			synced: false,
			deferredForNetwork: true,
		};
	}
}

export async function submitSponsorNickname(
	plugin: LicenseCapablePluginLike,
	nickname: string,
	license?: LicenseInfo | null
): Promise<SponsorProfileSubmitResult> {
	const target = license ?? findTargetLocalLicense(plugin);
	if (!target || !licenseCanSubmitSponsorNickname(target)) {
		return { success: false, error: "当前授权无法提交赞助署名" };
	}

	const existing = normalizeSponsorNickname(target.sponsorNickname);
	if (existing) {
		return { success: false, error: "赞助署名已锁定" };
	}

	const patch = buildNamedSponsorProfilePatch(nickname);
	if ("error" in patch) {
		return { success: false, error: "请输入赞助人昵称" };
	}

	const patched = applySponsorProfilePatch(target, patch);
	return persistAndSyncSponsorProfile(plugin, patched, {
		display: "named",
		sponsorNickname: patch.sponsorNickname,
	});
}

export async function submitSponsorAnonymous(
	plugin: LicenseCapablePluginLike,
	license?: LicenseInfo | null
): Promise<SponsorProfileSubmitResult> {
	const target = license ?? findTargetLocalLicense(plugin);
	if (!target?.isActivated || target.source === "inherited") {
		return { success: false, error: "当前授权无法选择默默支持" };
	}
	if (normalizeSponsorNickname(target.sponsorNickname)) {
		return { success: false, error: "赞助署名已锁定" };
	}

	const patch = buildAnonymousSponsorProfilePatch();
	const patched = applySponsorProfilePatch(target, patch);
	return persistAndSyncSponsorProfile(plugin, patched, {
		display: "anonymous",
	});
}

export function findLicenseNeedingSponsorPrompt(
	plugin: LicenseCapablePluginLike
): LicenseInfo | null {
	return (
		getPluginLocalLicenses(plugin).find((license) =>
			licenseNeedsSponsorProfilePrompt(license)
		) ?? null
	);
}

/**
 * When another vault/device already bound a sponsor profile on the cloud,
 * pull it into local storage so the one-time prompt does not reappear.
 */
export async function hydrateLocalSponsorProfileFromCloud(
	plugin: LicenseCapablePluginLike,
	license: LicenseInfo
): Promise<LicenseInfo> {
	if (!licenseNeedsSponsorProfilePrompt(license)) {
		return license;
	}
	const email = String(license.boundEmail || "").trim();
	const activationCode = String(license.activationCode || "").trim();
	const deviceFingerprint = String(license.deviceFingerprint || "").trim();
	if (!email || !activationCode || !deviceFingerprint) {
		return license;
	}

	const validator = new CloudLicenseValidator();
	const app = plugin.app as import("obsidian").App | undefined;
	if (app && typeof app.vault !== "undefined") {
		validator.setApp(app);
	}

	try {
		const cloudResult = await validator.validate(
			activationCode,
			deviceFingerprint,
			email,
			{ bypassCache: true }
		);
		if (!cloudResult.valid) {
			return license;
		}
		const hydrated = applyCloudSponsorFieldsToLicense(license, {
			sponsorNickname: cloudResult.sponsor_nickname,
			sponsorDisplay: cloudResult.sponsor_display,
		});
		if (hydrated === license || licenseNeedsSponsorProfilePrompt(hydrated)) {
			return hydrated;
		}
		upsertPluginLocalLicense(plugin, hydrated);
		if (typeof plugin.saveSettings === "function") {
			await plugin.saveSettings();
		}
		return hydrated;
	} catch (error) {
		logger.warn("[sponsor-profile] Cloud hydrate failed:", error);
		return license;
	}
}
