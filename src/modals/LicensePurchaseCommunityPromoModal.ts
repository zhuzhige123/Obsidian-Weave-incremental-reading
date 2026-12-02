import { App, Modal, Setting } from "obsidian";
import { ACTIVATION_HELP_TEXT } from "../components/settings/constants/activation-constants";
import { i18n } from "../utils/i18n";

/**
 * 社区分享兑换说明（与设置页授权购买子菜单 / 激活闸门入口同源）。
 * 使用官方 Modal，便于从购买菜单与激活闸门共用。
 */
export class LicensePurchaseCommunityPromoModal extends Modal {
	constructor(app: App) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("weave-ir-license-purchase-community-promo-modal");
		this.setTitle(i18n.t("about.license.purchaseCommunityPromoTitle"));

		const body = contentEl.createEl("p", {
			text: i18n.t("about.license.purchaseCommunityPromoBody"),
		});
		body.addClass("weave-ir-license-purchase-community-promo-modal__body");

		new Setting(contentEl)
			.addButton((button) =>
				button
					.setButtonText(i18n.t("about.license.purchaseCommunityPromoEmail"))
					.setCta()
					.onClick(() => {
						const email = ACTIVATION_HELP_TEXT.CONTACT_INFO.email;
						activeWindow.open(
							`mailto:${email}?subject=${encodeURIComponent(
								i18n.t("about.license.purchaseCommunityPromoMailSubject")
							)}`
						);
						this.close();
					})
			)
			.addButton((button) =>
				button
					.setButtonText(i18n.t("about.license.purchaseCommunityPromoClose"))
					.onClick(() => {
						this.close();
					})
			);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export function openLicensePurchaseCommunityPromoModal(app: App): void {
	new LicensePurchaseCommunityPromoModal(app).open();
}
