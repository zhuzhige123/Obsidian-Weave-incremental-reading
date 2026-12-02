/**
 * 赞助人昵称 / 默默支持：公开致谢名单用的展示策略。
 * 首次绑定后本地锁定；云端日后以首次写入为准。
 */

import type {
	LicenseInfo,
	SponsorDisplayPreference,
	SponsorProfileSyncInfo,
} from "../types/license";

export const SPONSOR_NICKNAME_MIN_LENGTH = 2;
export const SPONSOR_NICKNAME_MAX_LENGTH = 16;

export function normalizeSponsorNickname(
	value: string | null | undefined
): string {
	if (typeof value !== "string") {
		return "";
	}
	return value.replace(/\s+/g, " ").trim().slice(0, SPONSOR_NICKNAME_MAX_LENGTH);
}

/** True when nickname length is within the public thanks-list range. */
export function isValidSponsorNickname(value: string | null | undefined): boolean {
	const normalized = normalizeSponsorNickname(value);
	return (
		normalized.length >= SPONSOR_NICKNAME_MIN_LENGTH &&
		normalized.length <= SPONSOR_NICKNAME_MAX_LENGTH
	);
}

export function normalizeSponsorDisplayPreference(
	value: string | null | undefined
): SponsorDisplayPreference | undefined {
	if (value === "named" || value === "anonymous") {
		return value;
	}
	return undefined;
}

/**
 * 激活时解析昵称：已有绑定值不可被客户端覆盖。
 */
export function resolveSponsorNicknameForActivation(
	submitted: string | null | undefined,
	existing?: string | null
): string | undefined {
	const locked = normalizeSponsorNickname(existing);
	if (locked) {
		return locked;
	}
	const next = normalizeSponsorNickname(submitted);
	return next || undefined;
}

export function formatMaskedActivationCode(code: string): string {
	const cleaned = String(code || "").replace(/[^A-Za-z0-9]/g, "");
	if (!cleaned) {
		return "XXXX-XXXX-XXXX-XXXX";
	}
	const tail = cleaned.slice(-4).toUpperCase();
	return `XXXX-XXXX-XXXX-${tail}`;
}

export function formatActivationCodeTail(code: string): string {
	const cleaned = String(code || "").replace(/[^A-Za-z0-9]/g, "");
	if (!cleaned) {
		return "----";
	}
	return cleaned.slice(-4).toUpperCase();
}

/** True when this local activation still needs a one-time sponsor profile choice. */
export function licenseNeedsSponsorProfilePrompt(
	license: Pick<
		LicenseInfo,
		| "isActivated"
		| "activationCode"
		| "boundEmail"
		| "source"
		| "sponsorNickname"
		| "sponsorDisplayPreference"
	> | null | undefined
): boolean {
	if (!license?.isActivated) {
		return false;
	}
	if (license.source === "inherited") {
		return false;
	}
	if (!String(license.activationCode || "").trim()) {
		return false;
	}
	if (!String(license.boundEmail || "").trim()) {
		return false;
	}
	if (normalizeSponsorNickname(license.sponsorNickname)) {
		return false;
	}
	const preference = normalizeSponsorDisplayPreference(license.sponsorDisplayPreference);
	return preference !== "named" && preference !== "anonymous";
}

/** Settings / prompt: user may still submit a public nickname. */
export function licenseCanSubmitSponsorNickname(
	license: Pick<
		LicenseInfo,
		"isActivated" | "activationCode" | "boundEmail" | "sponsorNickname" | "source"
	> | null | undefined
): boolean {
	if (!license?.isActivated || license.source === "inherited") {
		return false;
	}
	if (!String(license.activationCode || "").trim()) {
		return false;
	}
	if (!String(license.boundEmail || "").trim()) {
		return false;
	}
	return !normalizeSponsorNickname(license.sponsorNickname);
}

export function buildNamedSponsorProfilePatch(nickname: string): {
	sponsorNickname: string;
	sponsorDisplayPreference: "named";
	sponsorProfileSync: SponsorProfileSyncInfo;
} | { error: string } {
	const normalized = normalizeSponsorNickname(nickname);
	if (!isValidSponsorNickname(normalized)) {
		return { error: "empty" };
	}
	return {
		sponsorNickname: normalized,
		sponsorDisplayPreference: "named",
		sponsorProfileSync: {
			status: "pending",
		},
	};
}

export function buildAnonymousSponsorProfilePatch(): {
	sponsorDisplayPreference: "anonymous";
	sponsorProfileSync: SponsorProfileSyncInfo;
} {
	return {
		sponsorDisplayPreference: "anonymous",
		sponsorProfileSync: {
			status: "pending",
		},
	};
}

export function applySponsorProfilePatch(
	license: LicenseInfo,
	patch:
		| {
				sponsorNickname?: string;
				sponsorDisplayPreference: SponsorDisplayPreference;
				sponsorProfileSync: SponsorProfileSyncInfo;
		  }
): LicenseInfo {
	const next: LicenseInfo = {
		...license,
		sponsorDisplayPreference: patch.sponsorDisplayPreference,
		sponsorProfileSync: patch.sponsorProfileSync,
	};
	if (patch.sponsorNickname) {
		next.sponsorNickname = patch.sponsorNickname;
	}
	return next;
}

export function markSponsorProfileSyncResult(
	license: LicenseInfo,
	result: { ok: true } | { ok: false; error?: string; deferredForNetwork?: boolean }
): LicenseInfo {
	const nowIso = new Date().toISOString();
	if (result.ok) {
		return {
			...license,
			sponsorProfileSync: {
				status: "synced",
				syncedAt: nowIso,
			},
		};
	}
	return {
		...license,
		sponsorProfileSync: {
			status: result.deferredForNetwork ? "pending" : "failed",
			syncedAt: license.sponsorProfileSync?.syncedAt,
			errorMessage: result.error,
		},
	};
}

/**
 * After cloud activate: cloud-bound nickname is authoritative over this session's form input.
 */
export function resolveSponsorProfileAfterCloud(
	local: {
		submittedNickname?: string | null;
		existingNickname?: string | null;
		submittedDisplay?: string | null;
	},
	cloud: {
		sponsorNickname?: string | null;
		sponsorDisplay?: string | null;
	}
): {
	sponsorNickname?: string;
	sponsorDisplayPreference?: SponsorDisplayPreference;
} {
	const nickname = resolveSponsorNicknameForActivation(
		local.submittedNickname,
		cloud.sponsorNickname || local.existingNickname
	);
	const display = nickname
		? "named"
		: normalizeSponsorDisplayPreference(cloud.sponsorDisplay) ||
			normalizeSponsorDisplayPreference(local.submittedDisplay);
	return {
		...(nickname ? { sponsorNickname: nickname } : {}),
		...(display ? { sponsorDisplayPreference: display } : {}),
	};
}

/**
 * Merge cloud sponsor fields into a local license.
 * When cloud already has a nickname, that value wins over a stale/wrong local copy.
 */
export function applyCloudSponsorFieldsToLicense(
	license: LicenseInfo,
	cloud: {
		sponsorNickname?: string | null;
		sponsorDisplay?: string | null;
	}
): LicenseInfo {
	const localNickname = normalizeSponsorNickname(license.sponsorNickname);
	const cloudNickname = normalizeSponsorNickname(cloud.sponsorNickname);
	const nickname = cloudNickname || localNickname;
	const cloudDisplay = nickname
		? "named"
		: normalizeSponsorDisplayPreference(cloud.sponsorDisplay);
	const localDisplay = normalizeSponsorDisplayPreference(license.sponsorDisplayPreference);
	const display = cloudDisplay || localDisplay;

	if (!nickname && !display) {
		return license;
	}
	if (
		nickname === localNickname &&
		display === localDisplay &&
		license.sponsorProfileSync?.status === "synced"
	) {
		return license;
	}

	return {
		...license,
		...(nickname ? { sponsorNickname: nickname } : {}),
		...(display ? { sponsorDisplayPreference: display } : {}),
		sponsorProfileSync: {
			status: "synced",
			syncedAt: new Date().toISOString(),
		},
	};
}
