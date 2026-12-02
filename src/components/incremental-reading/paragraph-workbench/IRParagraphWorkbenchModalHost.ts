import { mount, unmount } from "svelte";
import type { WeavePlugin } from "../../../main";
import type { ParagraphWorkbenchOpenInput } from "../../../services/incremental-reading/paragraph-workbench/types";
import { logger } from "../../../utils/logger";
import IRParagraphWorkbenchModal from "./IRParagraphWorkbenchModal.svelte";

const CONTAINER_CLASS = "weave-ir-paragraph-workbench-modal-container";

export interface IRParagraphWorkbenchModalHostOptions {
	plugin: WeavePlugin;
	initialInput: ParagraphWorkbenchOpenInput;
	onClose?: () => void;
}

/**
 * Body-mounted ResizableModal host (same pattern as Weave Review edit-card).
 * Avoids Obsidian `Modal` keymap scope so vault/plugin hotkeys keep working.
 */
export class IRParagraphWorkbenchModalHost {
	private component: Parameters<typeof unmount>[0] | null = null;
	private container: HTMLElement | null = null;
	private readonly options: IRParagraphWorkbenchModalHostOptions;
	private closed = false;

	constructor(options: IRParagraphWorkbenchModalHostOptions) {
		this.options = options;
	}

	open(): void {
		this.destroyMount({ skipCallback: true });
		this.closed = false;

		const orphans = activeDocument.querySelectorAll(`.${CONTAINER_CLASS}`);
		orphans.forEach((el) => el.remove());

		const container = activeDocument.body.createDiv({
			cls: CONTAINER_CLASS,
		});
		this.container = container;

		try {
			this.component = mount(IRParagraphWorkbenchModal, {
				target: container,
				props: {
					plugin: this.options.plugin,
					initialInput: this.options.initialInput,
					open: true,
					onClose: () => this.close(),
				},
			});
		} catch (error) {
			logger.error(
				"[IRParagraphWorkbenchModalHost] Failed to mount workbench:",
				error,
			);
			container.remove();
			this.container = null;
			this.component = null;
			throw error;
		}
	}

	close(): void {
		this.destroyMount({ skipCallback: false });
	}

	private destroyMount(options: { skipCallback: boolean }): void {
		if (this.closed && !this.component && !this.container) {
			return;
		}
		const shouldNotify = !options.skipCallback && !this.closed;
		this.closed = true;

		if (this.component) {
			try {
				void unmount(this.component);
			} catch (error) {
				logger.warn(
					"[IRParagraphWorkbenchModalHost] unmount failed:",
					error,
				);
			}
			this.component = null;
		}

		this.container?.remove();
		this.container = null;

		if (shouldNotify) {
			this.options.onClose?.();
		}
	}
}
