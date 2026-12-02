import { describe, expect, it } from "vitest";

import {
	ensureI18nLocale,
	i18n,
	translationCatalog,
} from "../i18n";

describe("i18n locale lazy load", () => {
	it("loads en-US on demand without requiring resources.ts", async () => {
		await ensureI18nLocale("en-US");
		expect(translationCatalog["en-US"].common).toBeTruthy();
		i18n.setLanguage("en-US");
		expect(i18n.t("common.close")).toBe("Close");
	});

	it("loads additive locales after ensure", async () => {
		await ensureI18nLocale("ja-JP");
		i18n.setLanguage("ja-JP");
		expect(i18n.t("common.close")).toBe("閉じる");
	});
});
