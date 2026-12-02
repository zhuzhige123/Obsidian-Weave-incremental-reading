import type { SupportedLanguage, TranslationKey } from "./types";
import { SUPPORTED_LANGUAGES } from "./locale-registry";

const LOCALE_LOADERS: Record<SupportedLanguage, () => Promise<TranslationKey>> = {
	"zh-CN": async () =>
		(await import("./generated/zh-CN.json")).default as TranslationKey,
	"en-US": async () =>
		(await import("./generated/en-US.json")).default as TranslationKey,
	"ja-JP": async () =>
		(await import("./generated/ja-JP.json")).default as TranslationKey,
	"ko-KR": async () =>
		(await import("./generated/ko-KR.json")).default as TranslationKey,
	"ru-RU": async () =>
		(await import("./generated/ru-RU.json")).default as TranslationKey,
	"zh-TW": async () =>
		(await import("./generated/zh-TW.json")).default as TranslationKey,
};

export const SUPPORTED_I18N_LANGUAGES = [...SUPPORTED_LANGUAGES];

export async function loadLocaleModule(
	language: SupportedLanguage,
): Promise<TranslationKey> {
	return LOCALE_LOADERS[language]();
}
