import { getLanguage } from "obsidian";
import { derived, get, writable } from "svelte/store";
import { logger } from "../utils/logger";
import { vaultStorage } from "../utils/vault-local-storage";
import fallbackLocaleZhCNJson from "./i18n/generated/zh-CN.json";
import {
	loadLocaleModule,
	SUPPORTED_I18N_LANGUAGES,
} from "./i18n/locale-loaders";
import {
	type PluginUiLanguagePreference,
	SUPPORTED_LANGUAGES,
	getLocaleFallback,
	normalizePluginUiLanguagePreference,
	resolveHostLanguage,
} from "./i18n/locale-registry";
import type {
	I18nConfig,
	SupportedLanguage,
	TranslationKey,
} from "./i18n/types";
import { isRecord } from "./unknown-record";

export type {
	I18nConfig,
	SupportedLanguage,
	TranslationKey,
} from "./i18n/types";
export type { PluginUiLanguagePreference } from "./i18n/plugin-ui-language";
export {
	LANGUAGE_OPTION_LABEL_KEYS,
	normalizePluginUiLanguagePreference,
	PLUGIN_UI_LANGUAGE_OPTIONS,
	SUPPORTED_LANGUAGES,
} from "./i18n/plugin-ui-language";

const I18N_FALLBACK_LANGUAGE: SupportedLanguage = "zh-CN";
const fallbackLocaleZhCN = fallbackLocaleZhCNJson as TranslationKey;

const translationCatalogCache = new Map<SupportedLanguage, TranslationKey>([
	["zh-CN", fallbackLocaleZhCN],
]);
const localeLoadInflight = new Map<SupportedLanguage, Promise<TranslationKey>>();

function isSupportedLanguage(value: string): value is SupportedLanguage {
	return (SUPPORTED_I18N_LANGUAGES as string[]).includes(value);
}

export async function ensureI18nLocale(
	language: SupportedLanguage,
): Promise<TranslationKey> {
	const cached = translationCatalogCache.get(language);
	if (cached) {
		return cached;
	}
	const inflight = localeLoadInflight.get(language);
	if (inflight) {
		return inflight;
	}
	const loadPromise = loadLocaleModule(language)
		.then((locale) => {
			translationCatalogCache.set(language, locale);
			localeLoadInflight.delete(language);
			return locale;
		})
		.catch((error) => {
			localeLoadInflight.delete(language);
			logger.warn(`[i18n] Failed to load locale ${language}`, error);
			throw error;
		});
	localeLoadInflight.set(language, loadPromise);
	return loadPromise;
}

/** Load active locale plus its fallback chain (always includes zh-CN). */
export async function ensureI18nLocalesForLanguage(
	primary: SupportedLanguage,
): Promise<void> {
	const needed = new Set<SupportedLanguage>([primary, I18N_FALLBACK_LANGUAGE]);
	let cursor: SupportedLanguage | null = getLocaleFallback(primary);
	while (cursor) {
		needed.add(cursor);
		cursor = getLocaleFallback(cursor);
	}
	await Promise.all([...needed].map((language) => ensureI18nLocale(language)));
}

/** @internal test helper */
export async function preloadAllI18nLocalesForTests(): Promise<void> {
	await Promise.all(
		SUPPORTED_I18N_LANGUAGES.map((language) => ensureI18nLocale(language)),
	);
}

function getTranslationCatalogEntry(language: SupportedLanguage): TranslationKey {
	return translationCatalogCache.get(language) ?? fallbackLocaleZhCN;
}

export const translationCatalog: Record<SupportedLanguage, TranslationKey> =
	new Proxy({} as Record<SupportedLanguage, TranslationKey>, {
		get(_target, property) {
			if (typeof property !== "string" || !isSupportedLanguage(property)) {
				return undefined;
			}
			return getTranslationCatalogEntry(property);
		},
		ownKeys() {
			return [...SUPPORTED_I18N_LANGUAGES];
		},
		getOwnPropertyDescriptor(_target, property) {
			if (typeof property !== "string" || !isSupportedLanguage(property)) {
				return undefined;
			}
			return {
				configurable: true,
				enumerable: true,
				get: () => getTranslationCatalogEntry(property),
			};
		},
		has(_target, property) {
			return typeof property === "string" && isSupportedLanguage(property);
		},
	});

export function flattenTranslationLeafKeys(
	tree: TranslationKey,
	prefix = "",
): string[] {
	return Object.entries(tree).flatMap(([key, value]) => {
		const nextKey = prefix ? `${prefix}.${key}` : key;
		if (typeof value === "string") {
			return [nextKey];
		}
		return flattenTranslationLeafKeys(value, nextKey);
	});
}

const defaultConfig: I18nConfig = {
	defaultLanguage: "zh-CN",
	fallbackLanguage: "zh-CN",
	supportedLanguages: [...SUPPORTED_LANGUAGES],
};

const translationKeyAliases: Record<string, string> = {};

const translationAliasSuffixes = [
	["Label", "label"],
	["Desc", "description"],
	["Description", "description"],
	["Placeholder", "placeholder"],
	["Title", "title"],
	["Button", "button"],
	["Help", "help"],
	["Error", "error"],
	["Success", "success"],
	["Warning", "warning"],
	["Info", "info"],
] as const;

function getTranslationAliasCandidates(key: string): string[] {
	const candidates = new Set<string>();
	const directAlias = translationKeyAliases[key];

	if (directAlias) {
		candidates.add(directAlias);
	}

	const parts = key.split(".");
	const lastSegment = parts.at(-1) ?? "";

	for (const [suffix, targetSegment] of translationAliasSuffixes) {
		if (!lastSegment.endsWith(suffix) || lastSegment.length <= suffix.length) {
			continue;
		}

		const baseSegment = lastSegment.slice(0, -suffix.length);
		const normalizedBase = `${baseSegment
			.charAt(0)
			.toLowerCase()}${baseSegment.slice(1)}`;
		candidates.add(
			[...parts.slice(0, -1), normalizedBase, targetSegment].join("."),
		);
		candidates.add([...parts.slice(0, -1), normalizedBase].join("."));

		if (targetSegment === "description") {
			candidates.add([...parts.slice(0, -1), normalizedBase, "desc"].join("."));
		}
	}

	if (
		lastSegment === "connected" ||
		lastSegment === "disconnected" ||
		lastSegment === "testing"
	) {
		candidates.add(
			[...parts.slice(0, -1), "statusLabel", lastSegment].join("."),
		);
		candidates.add([...parts.slice(0, -1), "status", lastSegment].join("."));
	}

	if (key.includes(".endpoint")) {
		candidates.add(key.replace(".endpoint", ".address"));
	}

	return [...candidates];
}

/**
 * 检测 Obsidian 宿主语言并映射到插件支持的语言。
 */
function detectObsidianLanguage(): SupportedLanguage {
	try {
		let obsidianLang: string | null = null;
		try {
			const hostLanguage = getLanguage();
			obsidianLang = hostLanguage ? String(hostLanguage).trim() : null;
		} catch {
			// 非 Obsidian 宿主（测试 / 构建工具）时回退到 vaultStorage。
		}

		if (!obsidianLang) {
			obsidianLang = vaultStorage.getItem("language");
		}

		const fromHost = resolveHostLanguage(obsidianLang);
		if (fromHost) {
			return fromHost;
		}

		const momentLocale = window.moment?.locale?.() as string | undefined;
		const fromMoment = resolveHostLanguage(momentLocale);
		if (fromMoment) {
			return fromMoment;
		}

		const fromDocument = resolveHostLanguage(
			window?.document?.documentElement?.lang,
		);
		if (fromDocument) {
			return fromDocument;
		}

		const fromBrowser = resolveHostLanguage(window?.navigator?.language);
		if (fromBrowser) {
			return fromBrowser;
		}

		return defaultConfig.defaultLanguage;
	} catch {
		return defaultConfig.defaultLanguage;
	}
}

export const currentLanguage = writable<SupportedLanguage>(
	defaultConfig.defaultLanguage,
);
let pluginUiLanguagePreference: PluginUiLanguagePreference = "auto";
let lastDetectedLanguage: SupportedLanguage | null = null;
let stableDetectionCount = 0;
const REQUIRED_STABLE_DETECTIONS = 2;

export function getPluginUiLanguagePreference(): PluginUiLanguagePreference {
	return pluginUiLanguagePreference;
}

export function shouldFollowObsidianUiLanguage(): boolean {
	return pluginUiLanguagePreference === "auto";
}

export function applyPluginUiLanguagePreference(
	preference: unknown,
): SupportedLanguage {
	pluginUiLanguagePreference = normalizePluginUiLanguagePreference(preference);
	const resolvedLanguage =
		pluginUiLanguagePreference === "auto"
			? detectObsidianLanguage()
			: pluginUiLanguagePreference;
	currentLanguage.set(resolvedLanguage);
	lastDetectedLanguage = resolvedLanguage;
	stableDetectionCount = REQUIRED_STABLE_DETECTIONS;
	void ensureI18nLocalesForLanguage(resolvedLanguage);
	return resolvedLanguage;
}

export function syncI18nWithObsidianLanguage(): SupportedLanguage {
	if (!shouldFollowObsidianUiLanguage()) {
		return get(currentLanguage);
	}

	const detectedLang = detectObsidianLanguage();
	if (lastDetectedLanguage === detectedLang) {
		stableDetectionCount += 1;
	} else {
		lastDetectedLanguage = detectedLang;
		stableDetectionCount = 1;
	}

	if (
		stableDetectionCount >= REQUIRED_STABLE_DETECTIONS &&
		get(currentLanguage) !== detectedLang
	) {
		currentLanguage.set(detectedLang);
		void ensureI18nLocalesForLanguage(detectedLang);
	}
	return detectedLang;
}

/**
 * 初始化国际化：应用语言偏好并确保对应 locale（含回退链）已加载。
 * 应在 loadSettings 之后 await。
 */
export async function initI18n(
	preference?: unknown,
): Promise<SupportedLanguage> {
	const language =
		preference === undefined
			? (syncI18nWithObsidianLanguage(), get(currentLanguage))
			: applyPluginUiLanguagePreference(preference);
	await ensureI18nLocalesForLanguage(language);
	return language;
}
export const i18nConfig = writable<I18nConfig>(defaultConfig);

export class I18nService {
	private static instance: I18nService;
	private currentLang: SupportedLanguage = defaultConfig.defaultLanguage;
	private config: I18nConfig = defaultConfig;
	private readonly missingKeyWarnings = new Set<string>();

	private constructor() {
		currentLanguage.subscribe((_lang) => {
			this.currentLang = _lang;
		});

		i18nConfig.subscribe((_config) => {
			this.config = _config;
		});
	}

	static getInstance(): I18nService {
		if (!I18nService.instance) {
			I18nService.instance = new I18nService();
		}
		return I18nService.instance;
	}

	t(key: string, params?: Record<string, string | number>): string {
		const translation = this.resolveTranslation(key, this.currentLang);

		if (!translation) {
			const fallbackLang = getLocaleFallback(this.currentLang);
			const fallbackTranslation = fallbackLang
				? this.resolveTranslation(key, fallbackLang)
				: null;
			if (fallbackTranslation) {
				return this.interpolate(fallbackTranslation, params);
			}

			if (!this.missingKeyWarnings.has(key)) {
				this.missingKeyWarnings.add(key);
				logger.warn(
					`Translation not found for key: ${key} (lang: ${this.currentLang}, fallback: ${fallbackLang ?? "none"})`,
				);
			}

			return key;
		}

		return this.interpolate(translation, params);
	}

	hasTranslation(key: string): boolean {
		if (this.resolveTranslation(key, this.currentLang)) {
			return true;
		}
		const fallbackLang = getLocaleFallback(this.currentLang);
		return Boolean(
			fallbackLang && this.resolveTranslation(key, fallbackLang),
		);
	}

	private resolveTranslation(
		key: string,
		language: SupportedLanguage,
	): string | null {
		const directTranslation = this.getDirectTranslation(key, language);
		if (directTranslation) {
			return directTranslation;
		}

		for (const aliasKey of getTranslationAliasCandidates(key)) {
			const aliasTranslation = this.getDirectTranslation(aliasKey, language);
			if (aliasTranslation) {
				return aliasTranslation;
			}
		}

		return null;
	}

	private getDirectTranslation(
		key: string,
		language: SupportedLanguage,
	): string | null {
		const keys = key.split(".");
		let current: unknown = translationCatalog[language];

		for (const k of keys) {
			if (isRecord(current) && k in current) {
				current = current[k];
			} else {
				return null;
			}
		}

		return typeof current === "string" ? current : null;
	}

	private interpolate(
		text: string,
		params?: Record<string, string | number>,
	): string {
		if (!params) return text;

		return text.replace(/\{(\w+)\}/g, (match, key: string) => {
			if (!(key in params)) {
				return match;
			}
			const value = params[key];
			return value !== undefined ? String(value) : match;
		});
	}

	setLanguage(language: SupportedLanguage): void {
		if (this.config.supportedLanguages.includes(language)) {
			currentLanguage.set(language);
			void ensureI18nLocalesForLanguage(language);
		} else {
			logger.warn(`Unsupported language: ${language}`);
		}
	}

	getCurrentLanguage(): SupportedLanguage {
		return this.currentLang;
	}

	getSupportedLanguages(): SupportedLanguage[] {
		return this.config.supportedLanguages;
	}

	isLanguageSupported(language: string): language is SupportedLanguage {
		return this.config.supportedLanguages.includes(
			language as SupportedLanguage,
		);
	}
}

export const i18n = I18nService.getInstance();

export const t = (key: string, params?: Record<string, string | number>) =>
	i18n.t(key, params);

export const tr = derived(
	currentLanguage,
	(_$currentLanguage) =>
		(key: string, params?: Record<string, string | number>) =>
			i18n.t(key, params),
);

export const trArray = derived(currentLanguage, (_$currentLanguage) =>
	(key: string): string[] => {
		if (!i18n.hasTranslation(key)) return [];
		const text = i18n.t(key);
		if (!text) return [];
		return text
			.split("\n")
			.map((item) => item.trim())
			.filter(Boolean);
	});
