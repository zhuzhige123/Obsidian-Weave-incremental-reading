import { App, Modal, Setting } from "obsidian";
import { i18n } from "../../utils/i18n";
import { applyStyleProps } from "../../utils/style-props";

export interface MissingSourceDocumentModalOptions {
	title: string;
	message: string[];
	acknowledgeText?: string;
	removeButtonText?: string;
	removeDescription?: string;
	/**
	 * When true (or when removeButtonText / removeDescription is set), show the
	 * destructive remove action. Clicking it closes the modal immediately and
	 * resolves as `"remove"`; callers run delete/confirm after the modal is gone.
	 */
	showRemoveAction?: boolean;
}

type MissingSourceDocumentModalResult = "dismiss" | "remove";

class MissingSourceDocumentModal extends Modal {
	private readonly options: MissingSourceDocumentModalOptions;
	private readonly onResolve: (
		result: MissingSourceDocumentModalResult,
	) => void;
	private resolved = false;

	constructor(
		app: App,
		options: MissingSourceDocumentModalOptions,
		onResolve: (result: MissingSourceDocumentModalResult) => void,
	) {
		super(app);
		this.options = options;
		this.onResolve = onResolve;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		this.setTitle(this.options.title);

		for (const line of this.options.message) {
			const normalized = String(line || "").trim();
			if (!normalized) continue;
			contentEl.createEl("p", { text: normalized });
		}

		if (this.shouldShowRemoveAction()) {
			new Setting(contentEl)
				.setName(
					this.options.removeButtonText ||
						i18n.t("irSidebar.calendar.removeThisPoint"),
				)
				.setDesc(
					this.options.removeDescription ||
						i18n.t("irSidebar.calendar.removeSourceMissingDesc"),
				)
				.addButton((button) =>
					button
						.setButtonText(
							this.options.removeButtonText ||
								i18n.t("irSidebar.calendar.removeThisPoint"),
						)
						.setWarning()
						.onClick(() => {
							this.finish("remove");
							this.close();
						}),
				);
		}

		const actions = contentEl.createDiv();
		applyStyleProps(actions, {
			display: "flex",
			"justify-content": "flex-end",
			gap: "10px",
			"margin-top": "16px",
		});

		const acknowledgeButton = actions.createEl("button", {
			text: this.options.acknowledgeText || i18n.t("irSidebar.calendar.gotIt"),
			cls: "mod-cta",
		});
		acknowledgeButton.addEventListener("click", () => {
			this.finish("dismiss");
			this.close();
		});
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.resolved) {
			this.finish("dismiss");
		}
	}

	private shouldShowRemoveAction(): boolean {
		if (this.options.showRemoveAction === true) {
			return true;
		}
		return Boolean(
			this.options.removeButtonText?.trim() ||
				this.options.removeDescription?.trim(),
		);
	}

	private finish(result: MissingSourceDocumentModalResult): void {
		if (this.resolved) {
			return;
		}
		this.resolved = true;
		this.onResolve(result);
	}
}

export function showMissingSourceDocumentModal(
	app: App,
	options: MissingSourceDocumentModalOptions,
): Promise<MissingSourceDocumentModalResult> {
	return new Promise((resolve) => {
		const modal = new MissingSourceDocumentModal(app, options, resolve);
		modal.open();
	});
}
