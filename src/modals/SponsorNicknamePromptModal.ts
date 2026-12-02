import { App, Modal, setIcon } from "obsidian";
import type { LicenseInfo, SponsorDisplayPreference } from "../types/license";
import { i18n } from "../utils/i18n";
import { logger } from "../utils/logger";
import { showNotification } from "../utils/notifications";
import type { LicenseCapablePluginLike } from "../utils/plugin-license";
import {
	findLicenseNeedingSponsorPrompt,
	hydrateLocalSponsorProfileFromCloud,
	submitSponsorAnonymous,
	submitSponsorNickname,
} from "../utils/sponsor-profile";
import {
	SPONSOR_NICKNAME_MAX_LENGTH,
	formatMaskedActivationCode,
	isValidSponsorNickname,
	normalizeSponsorNickname,
} from "../utils/sponsor-nickname";
import "../styles/ir-sponsor-nickname-prompt.css";

type PromptPlugin = LicenseCapablePluginLike & {
	app: App;
	persistLicenseSettings?: () => Promise<void>;
	saveSettings?: () => Promise<void>;
};

let promptOpen = false;

/**
 * One-time invite for already-activated users without a sponsor profile choice.
 * Hydrates from cloud first so other-vault bindings do not re-prompt.
 */
export async function maybeShowSponsorNicknamePrompt(plugin: PromptPlugin): Promise<void> {
	if (promptOpen) {
		return;
	}
	let license = findLicenseNeedingSponsorPrompt(plugin);
	if (!license) {
		return;
	}

	license = await hydrateLocalSponsorProfileFromCloud(plugin, license);
	if (!findLicenseNeedingSponsorPrompt(plugin)) {
		return;
	}

	promptOpen = true;
	try {
		await new Promise<void>((resolve) => {
			const modal = new SponsorNicknamePromptModal(plugin.app, plugin, license, () =>
				resolve()
			);
			modal.open();
		});
	} finally {
		promptOpen = false;
	}
}

export class SponsorNicknamePromptModal extends Modal {
	private nickname = "";
	private displayMode: SponsorDisplayPreference = "named";
	private busy = false;
	private errorEl: HTMLElement | null = null;
	private nicknameFieldEl: HTMLElement | null = null;
	private anonymousNoteEl: HTMLElement | null = null;
	private nicknameInputEl: HTMLInputElement | null = null;
	private namedToggleEl: HTMLButtonElement | null = null;
	private anonymousToggleEl: HTMLButtonElement | null = null;
	private primaryButtonEl: HTMLButtonElement | null = null;
	private skipButtonEl: HTMLButtonElement | null = null;

	constructor(
		app: App,
		private readonly plugin: PromptPlugin,
		private readonly license: LicenseInfo,
		private readonly onDone: () => void
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl } = this;
		contentEl.empty();
		titleEl.empty();
		titleEl.addClass("ir-sponsor-nickname-prompt-modal__native-title");
		this.modalEl.addClass(
			"ir-sponsor-nickname-prompt-modal",
			"weave-ir-license-gate",
			"ir-sponsor-nickname-prompt-modal--thanks"
		);

		const root = contentEl.createDiv({ cls: "weave-ir-license-gate__success" });
		root.createEl("p", {
			cls: "weave-ir-license-gate__eyebrow",
			text: i18n.t("ir.premium.activationPrompt.gate.brandTitle"),
		});

		const head = root.createDiv({ cls: "weave-ir-license-gate__success-head" });
		const iconWrap = head.createDiv({
			cls: "weave-ir-license-gate__thanks-icon weave-ir-license-gate__thanks-icon--inline",
			attr: { "aria-hidden": "true" },
		});
		setIcon(iconWrap, "check");
		const headCopy = head.createDiv({ cls: "weave-ir-license-gate__success-head-copy" });
		headCopy.createEl("h2", {
			cls: "weave-ir-license-gate__title",
			text: i18n.t("about.license.sponsorPrompt.title"),
		});
		headCopy.createEl("p", {
			cls: "weave-ir-license-gate__subtitle",
			text: i18n.t("about.license.sponsorPrompt.lead"),
		});

		const receipt = root.createDiv({
			cls: "weave-ir-license-gate__receipt",
			attr: { role: "list" },
		});
		const versionRow = receipt.createDiv({
			cls: "weave-ir-license-gate__receipt-row",
			attr: { role: "listitem" },
		});
		versionRow.createSpan({
			cls: "weave-ir-license-gate__receipt-label",
			text: i18n.t("about.license.sponsorPrompt.versionLabel"),
		});
		const versionValue = versionRow.createSpan({
			cls: "weave-ir-license-gate__receipt-value",
		});
		versionValue.appendText(i18n.t("about.license.sponsorPrompt.premiumLabel"));
		versionValue.createSpan({
			cls: "weave-ir-license-gate__receipt-badge",
			text: i18n.t("about.license.sponsorPrompt.activatedBadge"),
		});

		const email = String(this.license.boundEmail || "").trim();
		if (email) {
			const emailRow = receipt.createDiv({
				cls: "weave-ir-license-gate__receipt-row",
				attr: { role: "listitem" },
			});
			emailRow.createSpan({
				cls: "weave-ir-license-gate__receipt-label",
				text: i18n.t("ir.premium.activationPrompt.gate.emailLabel"),
			});
			emailRow.createSpan({
				cls: "weave-ir-license-gate__receipt-value",
				text: email,
			});
		}

		const masked = formatMaskedActivationCode(this.license.activationCode || "");
		const codeRow = receipt.createDiv({
			cls: "weave-ir-license-gate__receipt-row",
			attr: { role: "listitem" },
		});
		codeRow.createSpan({
			cls: "weave-ir-license-gate__receipt-label",
			text: i18n.t("about.license.sponsorPrompt.codeLabel"),
		});
		codeRow.createSpan({
			cls: "weave-ir-license-gate__receipt-value weave-ir-license-gate__receipt-mono",
			text: masked,
		});

		const sponsorField = root.createDiv({
			cls: "weave-ir-license-gate__field weave-ir-license-gate__field--sponsor",
		});
		const sponsorHead = sponsorField.createDiv({
			cls: "weave-ir-license-gate__sponsor-head",
		});
		sponsorHead.createSpan({
			cls: "weave-ir-license-gate__label",
			text: i18n.t("ir.premium.activationPrompt.gate.sponsorNicknameLabel"),
		});
		const toggle = sponsorHead.createDiv({
			cls: "weave-ir-license-gate__sponsor-toggle",
			attr: {
				role: "group",
				"aria-label": i18n.t("ir.premium.activationPrompt.gate.sponsorNicknameLabel"),
			},
		});
		this.namedToggleEl = toggle.createEl("button", {
			cls: "weave-ir-license-gate__sponsor-toggle-btn is-active",
			text: i18n.t("ir.premium.activationPrompt.gate.sponsorModeNamed"),
			attr: { type: "button", "aria-pressed": "true" },
		});
		this.anonymousToggleEl = toggle.createEl("button", {
			cls: "weave-ir-license-gate__sponsor-toggle-btn",
			text: i18n.t("ir.premium.activationPrompt.gate.sponsorModeAnonymous"),
			attr: { type: "button", "aria-pressed": "false" },
		});
		this.namedToggleEl.addEventListener("click", () => this.setDisplayMode("named"));
		this.anonymousToggleEl.addEventListener("click", () => this.setDisplayMode("anonymous"));

		this.nicknameFieldEl = sponsorField.createDiv({ cls: "weave-ir-license-gate__control" });
		this.nicknameInputEl = this.nicknameFieldEl.createEl("input", {
			cls: "weave-ir-license-gate__input",
			attr: {
				type: "text",
				autocomplete: "nickname",
				maxlength: String(SPONSOR_NICKNAME_MAX_LENGTH),
				placeholder: i18n.t("ir.premium.activationPrompt.gate.sponsorNicknamePlaceholder"),
			},
		});
		this.nicknameInputEl.addEventListener("input", () => {
			this.nickname = normalizeSponsorNickname(this.nicknameInputEl?.value || "");
			this.clearError();
			this.updatePrimaryButton();
		});
		this.nicknameInputEl.addEventListener("keydown", (event) => {
			if (event.key === "Enter") {
				event.preventDefault();
				void this.handlePrimarySubmit();
			}
		});
		sponsorField.createEl("p", {
			cls: "weave-ir-license-gate__field-hint ir-sponsor-nickname-prompt-modal__named-hint",
			text: i18n.t("ir.premium.activationPrompt.gate.sponsorNicknameHint"),
		});
		this.anonymousNoteEl = sponsorField.createEl("p", {
			cls: "weave-ir-license-gate__anonymous-note",
			text: i18n.t("ir.premium.activationPrompt.gate.sponsorAnonymousNote"),
			attr: { hidden: "true" },
		});

		this.errorEl = root.createEl("p", {
			cls: "ir-sponsor-nickname-prompt-modal__error",
			attr: { hidden: "true" },
		});

		const actions = root.createDiv({ cls: "weave-ir-license-gate__success-actions" });
		this.primaryButtonEl = actions.createEl("button", {
			cls: "weave-ir-license-gate__btn weave-ir-license-gate__btn--primary",
			text: i18n.t("about.license.sponsorPrompt.submitNamed"),
			attr: { type: "button" },
		});
		this.primaryButtonEl.addEventListener("click", () => {
			void this.handlePrimarySubmit();
		});
		this.skipButtonEl = actions.createEl("button", {
			cls: "weave-ir-license-gate__btn weave-ir-license-gate__btn--ghost",
			text: i18n.t("about.license.sponsorPrompt.skip"),
			attr: { type: "button" },
		});
		this.skipButtonEl.addEventListener("click", () => {
			if (!this.busy) {
				this.close();
			}
		});

		root.createEl("p", {
			cls: "weave-ir-license-gate__assurance",
			text: i18n.t("about.license.sponsorPrompt.footer"),
		});

		this.updateDisplayModeUi();
		this.updatePrimaryButton();
		window.setTimeout(() => this.nicknameInputEl?.focus(), 40);
	}

	onClose(): void {
		this.contentEl.empty();
		this.onDone();
	}

	private setDisplayMode(mode: SponsorDisplayPreference): void {
		if (this.busy || this.displayMode === mode) {
			return;
		}
		this.displayMode = mode;
		this.clearError();
		this.updateDisplayModeUi();
		this.updatePrimaryButton();
		if (mode === "named") {
			window.setTimeout(() => this.nicknameInputEl?.focus(), 0);
		}
	}

	private updateDisplayModeUi(): void {
		const named = this.displayMode === "named";
		this.namedToggleEl?.toggleClass("is-active", named);
		this.anonymousToggleEl?.toggleClass("is-active", !named);
		this.namedToggleEl?.setAttr("aria-pressed", named ? "true" : "false");
		this.anonymousToggleEl?.setAttr("aria-pressed", named ? "false" : "true");
		if (this.nicknameFieldEl) {
			this.nicknameFieldEl.toggleAttribute("hidden", !named);
		}
		this.contentEl
			.querySelector(".ir-sponsor-nickname-prompt-modal__named-hint")
			?.toggleAttribute("hidden", !named);
		if (this.anonymousNoteEl) {
			this.anonymousNoteEl.toggleAttribute("hidden", named);
		}
		if (this.primaryButtonEl) {
			this.primaryButtonEl.setText(
				named
					? i18n.t("about.license.sponsorPrompt.submitNamed")
					: i18n.t("about.license.sponsorPrompt.submitAnonymous")
			);
		}
	}

	private updatePrimaryButton(): void {
		if (!this.primaryButtonEl) {
			return;
		}
		const enabled =
			!this.busy &&
			(this.displayMode === "anonymous" || isValidSponsorNickname(this.nickname));
		this.primaryButtonEl.disabled = !enabled;
	}

	private clearError(): void {
		if (!this.errorEl) {
			return;
		}
		this.errorEl.setAttr("hidden", "true");
		this.errorEl.setText("");
	}

	private showError(message: string): void {
		if (!this.errorEl) {
			return;
		}
		this.errorEl.removeAttribute("hidden");
		this.errorEl.setText(message);
	}

	private setBusy(busy: boolean): void {
		this.busy = busy;
		this.namedToggleEl && (this.namedToggleEl.disabled = busy);
		this.anonymousToggleEl && (this.anonymousToggleEl.disabled = busy);
		if (this.nicknameInputEl) {
			this.nicknameInputEl.disabled = busy;
		}
		if (this.skipButtonEl) {
			this.skipButtonEl.disabled = busy;
		}
		this.updatePrimaryButton();
	}

	private async persistAfterChoice(): Promise<void> {
		if (typeof this.plugin.persistLicenseSettings === "function") {
			await this.plugin.persistLicenseSettings();
			return;
		}
		if (typeof this.plugin.saveSettings === "function") {
			await this.plugin.saveSettings();
		}
	}

	private async handlePrimarySubmit(): Promise<void> {
		if (this.displayMode === "anonymous") {
			await this.handleSubmitAnonymous();
			return;
		}
		await this.handleSubmitNamed();
	}

	private async handleSubmitNamed(): Promise<void> {
		if (this.busy) {
			return;
		}
		this.setBusy(true);
		this.clearError();
		try {
			const result = await submitSponsorNickname(this.plugin, this.nickname, this.license);
			if (!result.success) {
				this.showError(
					result.error || i18n.t("about.license.sponsorPrompt.submitFailed")
				);
				return;
			}
			await this.persistAfterChoice();
			showNotification(
				result.deferredForNetwork
					? i18n.t("about.license.sponsorPrompt.savedPendingSync")
					: i18n.t("about.license.sponsorPrompt.namedSuccess"),
				result.deferredForNetwork ? "info" : "success"
			);
			this.close();
		} catch (error) {
			logger.error("[sponsor-prompt] Named submit failed:", error);
			this.showError(i18n.t("about.license.sponsorPrompt.submitFailed"));
		} finally {
			this.setBusy(false);
		}
	}

	private async handleSubmitAnonymous(): Promise<void> {
		if (this.busy) {
			return;
		}
		this.setBusy(true);
		this.clearError();
		try {
			const result = await submitSponsorAnonymous(this.plugin, this.license);
			if (!result.success) {
				this.showError(
					result.error || i18n.t("about.license.sponsorPrompt.submitFailed")
				);
				return;
			}
			await this.persistAfterChoice();
			showNotification(
				result.deferredForNetwork
					? i18n.t("about.license.sponsorPrompt.savedPendingSync")
					: i18n.t("about.license.sponsorPrompt.anonymousSuccess"),
				result.deferredForNetwork ? "info" : "success"
			);
			this.close();
		} catch (error) {
			logger.error("[sponsor-prompt] Anonymous submit failed:", error);
			this.showError(i18n.t("about.license.sponsorPrompt.submitFailed"));
		} finally {
			this.setBusy(false);
		}
	}
}
