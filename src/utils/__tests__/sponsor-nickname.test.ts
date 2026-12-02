import { describe, expect, it } from "vitest";
import {
	applyCloudSponsorFieldsToLicense,
	buildAnonymousSponsorProfilePatch,
	buildNamedSponsorProfilePatch,
	formatActivationCodeTail,
	formatMaskedActivationCode,
	isValidSponsorNickname,
	licenseCanSubmitSponsorNickname,
	licenseNeedsSponsorProfilePrompt,
	normalizeSponsorDisplayPreference,
	normalizeSponsorNickname,
	resolveSponsorNicknameForActivation,
	SPONSOR_NICKNAME_MAX_LENGTH,
	SPONSOR_NICKNAME_MIN_LENGTH,
} from "../sponsor-nickname";

describe("sponsor-nickname", () => {
	it("normalizes whitespace and truncates length", () => {
		expect(normalizeSponsorNickname("  慕  言  ")).toBe("慕 言");
		expect(normalizeSponsorNickname("a".repeat(40)).length).toBe(
			SPONSOR_NICKNAME_MAX_LENGTH
		);
		expect(normalizeSponsorNickname("")).toBe("");
		expect(normalizeSponsorNickname(null)).toBe("");
	});

	it("validates nickname length for public thanks list", () => {
		expect(isValidSponsorNickname("a")).toBe(false);
		expect(isValidSponsorNickname("ab")).toBe(true);
		expect(isValidSponsorNickname("a".repeat(SPONSOR_NICKNAME_MIN_LENGTH))).toBe(true);
		expect(isValidSponsorNickname("a".repeat(SPONSOR_NICKNAME_MAX_LENGTH))).toBe(true);
		expect(isValidSponsorNickname("")).toBe(false);
	});

	it("locks existing nickname on re-activation", () => {
		expect(resolveSponsorNicknameForActivation("新人", "慕言")).toBe("慕言");
		expect(resolveSponsorNicknameForActivation("慕言", undefined)).toBe("慕言");
		expect(resolveSponsorNicknameForActivation("  ", undefined)).toBeUndefined();
		expect(resolveSponsorNicknameForActivation("", "")).toBeUndefined();
	});

	it("formats masked code and tail", () => {
		expect(formatActivationCodeTail("abc.def8F3K")).toBe("8F3K");
		expect(formatMaskedActivationCode("abc.def8F3K")).toBe("XXXX-XXXX-XXXX-8F3K");
		expect(formatActivationCodeTail("")).toBe("----");
	});

	it("detects when a legacy activation needs the sponsor profile prompt", () => {
		const base = {
			isActivated: true,
			activationCode: "code",
			boundEmail: "a@b.com",
			source: "local" as const,
		};
		expect(licenseNeedsSponsorProfilePrompt(base)).toBe(true);
		expect(
			licenseNeedsSponsorProfilePrompt({
				...base,
				sponsorDisplayPreference: "anonymous",
			})
		).toBe(false);
		expect(
			licenseNeedsSponsorProfilePrompt({
				...base,
				sponsorNickname: "慕言",
			})
		).toBe(false);
		expect(
			licenseNeedsSponsorProfilePrompt({
				...base,
				source: "inherited",
			})
		).toBe(false);
	});

	it("allows nickname fill after silent support", () => {
		expect(
			licenseCanSubmitSponsorNickname({
				isActivated: true,
				activationCode: "code",
				boundEmail: "a@b.com",
				sponsorNickname: undefined,
				source: "local",
			})
		).toBe(true);
		expect(
			licenseCanSubmitSponsorNickname({
				isActivated: true,
				activationCode: "code",
				boundEmail: "a@b.com",
				sponsorNickname: "慕言",
				source: "local",
			})
		).toBe(false);
	});

	it("builds named and anonymous patches", () => {
		expect(normalizeSponsorDisplayPreference("anonymous")).toBe("anonymous");
		expect(normalizeSponsorDisplayPreference("other")).toBeUndefined();
		const named = buildNamedSponsorProfilePatch(" 慕言 ");
		expect(named).toMatchObject({
			sponsorNickname: "慕言",
			sponsorDisplayPreference: "named",
			sponsorProfileSync: { status: "pending" },
		});
		expect(buildNamedSponsorProfilePatch("  ")).toEqual({ error: "empty" });
		expect(buildAnonymousSponsorProfilePatch()).toMatchObject({
			sponsorDisplayPreference: "anonymous",
			sponsorProfileSync: { status: "pending" },
		});
	});

	it("hydrates from cloud and prefers cloud nickname over a stale local value", () => {
		const base = {
			isActivated: true,
			activationCode: "code",
			boundEmail: "a@b.com",
			source: "local" as const,
		};
		const named = applyCloudSponsorFieldsToLicense(base, {
			sponsorNickname: "粗言细语",
			sponsorDisplay: "named",
		});
		expect(named.sponsorNickname).toBe("粗言细语");
		expect(named.sponsorDisplayPreference).toBe("named");
		expect(named.sponsorProfileSync?.status).toBe("synced");

		const anonymous = applyCloudSponsorFieldsToLicense(base, {
			sponsorNickname: null,
			sponsorDisplay: "anonymous",
		});
		expect(anonymous.sponsorNickname).toBeUndefined();
		expect(anonymous.sponsorDisplayPreference).toBe("anonymous");

		const corrected = applyCloudSponsorFieldsToLicense(
			{ ...base, sponsorNickname: "测试", sponsorDisplayPreference: "named" },
			{ sponsorNickname: "粗言细语", sponsorDisplay: "named" }
		);
		expect(corrected.sponsorNickname).toBe("粗言细语");

		expect(
			applyCloudSponsorFieldsToLicense(base, {
				sponsorNickname: null,
				sponsorDisplay: null,
			})
		).toBe(base);
	});
});
