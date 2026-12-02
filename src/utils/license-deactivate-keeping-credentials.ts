import type { LicenseInfo } from "../types/license";

/**
 * 就地取消单条许可证的激活态，保留激活码与绑定邮箱。
 * 供设置页回到未激活表单并预填；不用于纯网络失败场景。
 */
export function markLicenseInactiveKeepingCredentials(
	license: LicenseInfo,
	errorMessage?: string,
): boolean {
	const code = license.activationCode?.trim() ?? "";
	if (!code || !license.isActivated) {
		return false;
	}

	const nowIso = new Date().toISOString();
	license.isActivated = false;
	license.cloudSync = {
		status: "failed",
		syncedAt: license.cloudSync?.syncedAt || "",
		lastValidatedAt: nowIso,
		deviceId: license.cloudSync?.deviceId,
		devicesUsed: license.cloudSync?.devicesUsed,
		devicesMax: license.cloudSync?.devicesMax ?? license.maxDevices,
		errorMessage,
	};
	return true;
}
