<script lang="ts">
	import { Menu, Platform, setIcon } from "obsidian";
	import type { WeavePlugin } from "../../../main";
	import {
		buildParagraphWorkbenchChromeTitle,
		type ParagraphWorkbenchChromeController,
	} from "../../../services/incremental-reading/paragraph-workbench/paragraph-workbench-chrome";
	import {
		paragraphRoamContextLabel,
		type ParagraphRoamMode,
	} from "../../../services/incremental-reading/paragraph-workbench/paragraph-roam-mode";
	import { EMPTY_PARAGRAPH_ROAM_SCOPE } from "../../../services/incremental-reading/paragraph-workbench/paragraph-roam-scope";
	import type { ParagraphWorkbenchOpenInput } from "../../../services/incremental-reading/paragraph-workbench/types";
	import { tr } from "../../../utils/i18n";
	import ResizableModal from "../../ui/ResizableModal.svelte";
	import IRParagraphReadingWorkbench from "./IRParagraphReadingWorkbench.svelte";

	interface Props {
		plugin: WeavePlugin;
		initialInput: ParagraphWorkbenchOpenInput;
		open?: boolean;
		onClose: () => void;
	}

	let {
		plugin,
		initialInput,
		open = $bindable(true),
		onClose,
	}: Props = $props();

	let t = $derived($tr);

	/**
	 * Match Weave Deck edit-card / study-window pin semantics:
	 * pinned = transparent mask, vault behind stays interactive;
	 * unpinned = dimmed mask for focus.
	 * Desktop defaults to pinned.
	 */
	let isPinned = $state(true);
	let isWindowMaximized = $state(false);
	const showPinButton = $derived(!Platform.isMobile);
	const shouldEnableTransparentMask = $derived(showPinButton && isPinned);

	let chromeSourcePath = $state(String(initialInput.sourcePath || ""));
	let chromeRoamMode = $state<ParagraphRoamMode>(
		initialInput.roamMode === "vault"
			? "vault"
			: initialInput.roamNavigation || initialInput.roamMode === "context"
				? "context"
				: "off",
	);
	let chromeRoamBusy = $state(false);
	let chromeContextScope = $state(
		initialInput.roamScope
			? {
					includeFolders: [...(initialInput.roamScope.includeFolders || [])],
					excludeFolders: [...(initialInput.roamScope.excludeFolders || [])],
				}
			: { ...EMPTY_PARAGRAPH_ROAM_SCOPE },
	);
	let setRoamMode: ((mode: ParagraphRoamMode) => void) | null = null;

	const chromeRoamActive = $derived(chromeRoamMode !== "off");

	const modalTitle = $derived(
		buildParagraphWorkbenchChromeTitle({
			sourcePath: chromeSourcePath,
			roamMode: chromeRoamMode,
			contextScope: chromeContextScope,
		}),
	);

	function handleChromeChange(chrome: ParagraphWorkbenchChromeController): void {
		chromeSourcePath = chrome.sourcePath;
		chromeRoamMode = chrome.roamMode;
		chromeRoamBusy = chrome.roamBusy;
		chromeContextScope = chrome.contextScope;
		setRoamMode = chrome.setRoamMode;
	}

	function togglePinMode(): void {
		if (!showPinButton) {
			return;
		}
		isPinned = !isPinned;
	}

	function toggleWindowMaximized(): void {
		isWindowMaximized = !isWindowMaximized;
	}

	function headerIcon(node: HTMLElement, name: string) {
		setIcon(node, name);
		return {
			update(nextName: string) {
				node.replaceChildren();
				setIcon(node, nextName);
			},
		};
	}

	function handleClose(): void {
		open = false;
		onClose();
	}

	function contextModeTitle(): string {
		const label = paragraphRoamContextLabel(chromeContextScope);
		if (label) {
			return t("irParagraphWorkbench.roamModeContextNamed", { name: label });
		}
		return t("irParagraphWorkbench.roamModeContext");
	}

	function handleHeaderRoamClick(event: MouseEvent): void {
		event.preventDefault();
		if (chromeRoamBusy || !setRoamMode) {
			return;
		}
		const menu = new Menu();
		const modes: Array<{ mode: ParagraphRoamMode; title: string; icon: string }> =
			[
				{
					mode: "off",
					title: t("irParagraphWorkbench.roamModeOff"),
					icon: "circle-off",
				},
				{
					mode: "context",
					title: contextModeTitle(),
					icon: "folder-sync",
				},
				{
					mode: "vault",
					title: t("irParagraphWorkbench.roamModeVault"),
					icon: "library",
				},
			];
		for (const entry of modes) {
			menu.addItem((item) => {
				item
					.setTitle(entry.title)
					.setIcon(entry.icon)
					.setChecked(chromeRoamMode === entry.mode)
					.onClick(() => {
						setRoamMode?.(entry.mode);
					});
			});
		}
		menu.showAtMouseEvent(event);
	}
</script>

<ResizableModal
	bind:open
	bind:windowMaximized={isWindowMaximized}
	{plugin}
	title={modalTitle}
	className="weave-ir-paragraph-workbench-resizable-modal"
	accentColor="purple"
	closable={true}
	maskClosable={false}
	keyboard={true}
	enableTransparentMask={shouldEnableTransparentMask}
	enableWindowDrag={true}
	initialWidth={960}
	initialHeight={720}
	onClose={handleClose}
>
	{#snippet headerActions()}
		<button
			type="button"
			class="clickable-icon weave-toolbar-tab ir-paragraph-workbench-roam-btn"
			class:ir-paragraph-workbench-roam-btn--active={chromeRoamActive}
			class:ir-paragraph-workbench-roam-btn--vault={chromeRoamMode === "vault"}
			disabled={chromeRoamBusy}
			title={chromeRoamMode === "off"
				? t("irParagraphWorkbench.roamModeMenuHint")
				: chromeRoamMode === "vault"
					? t("irParagraphWorkbench.roamModeVaultHint")
					: t("irParagraphWorkbench.roamModeContextHint")}
			aria-label={t("irParagraphWorkbench.roamRandom")}
			aria-pressed={chromeRoamActive}
			aria-haspopup="menu"
			aria-busy={chromeRoamBusy}
			onclick={handleHeaderRoamClick}
		>
			<span
				class="ir-paragraph-workbench-header-icon"
				use:headerIcon={chromeRoamMode === "vault" ? "library" : "shuffle"}
			></span>
		</button>
		<button
			type="button"
			class="clickable-icon weave-toolbar-tab ir-paragraph-workbench-maximize-btn"
			class:is-active={isWindowMaximized}
			title={isWindowMaximized
				? t("irParagraphWorkbench.immersiveExit")
				: t("irParagraphWorkbench.immersiveEnter")}
			aria-label={isWindowMaximized
				? t("irParagraphWorkbench.immersiveExit")
				: t("irParagraphWorkbench.immersiveEnter")}
			aria-pressed={isWindowMaximized}
			onclick={(event) => {
				event.preventDefault();
				toggleWindowMaximized();
			}}
		>
			<span
				class="ir-paragraph-workbench-header-icon"
				use:headerIcon={isWindowMaximized ? "minimize" : "maximize"}
			></span>
		</button>
		{#if showPinButton}
			<button
				type="button"
				class="clickable-icon weave-toolbar-tab study-header-pin-btn"
				class:study-header-pin-btn--active={isPinned}
				title={isPinned
					? t("irParagraphWorkbench.unpinModal")
					: t("irParagraphWorkbench.pinModal")}
				aria-label={isPinned
					? t("irParagraphWorkbench.unpinModal")
					: t("irParagraphWorkbench.pinModal")}
				aria-pressed={isPinned}
				onclick={(event) => {
					event.preventDefault();
					togglePinMode();
				}}
			>
				<span
					class="ir-paragraph-workbench-header-icon"
					use:headerIcon={"pin"}
				></span>
			</button>
		{/if}
	{/snippet}

	<div class="ir-paragraph-workbench-modal-body">
		<IRParagraphReadingWorkbench
			{plugin}
			{initialInput}
			onChromeChange={handleChromeChange}
		/>
	</div>
</ResizableModal>

<style>
	.ir-paragraph-workbench-modal-body {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
		height: 100%;
		width: 100%;
		overflow: hidden;
	}

	.ir-paragraph-workbench-modal-body :global(.ir-paragraph-workbench) {
		flex: 1 1 auto;
		min-height: 0;
		height: 100%;
	}

	:global(
		.weave-ir-paragraph-workbench-resizable-modal > .modal-content
	) {
		display: flex;
		flex-direction: column;
		flex: 1 1 auto;
		min-height: 0;
		padding: 0;
		overflow: hidden;
	}

	:global(.weave-ir-paragraph-workbench-resizable-modal > .modal-header) {
		gap: var(--size-4-2, 8px);
		min-width: 0;
	}

	:global(
		.weave-ir-paragraph-workbench-resizable-modal > .modal-header > .modal-header-left
	) {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
	}

	:global(
		.weave-ir-paragraph-workbench-resizable-modal
			> .modal-header
			> .modal-header-left
			> .modal-title
	) {
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	:global(
		.weave-ir-paragraph-workbench-resizable-modal > .modal-header > .modal-header-right
	) {
		flex: 0 0 auto;
	}

	.study-header-pin-btn--active,
	.ir-paragraph-workbench-maximize-btn.is-active,
	.ir-paragraph-workbench-roam-btn--active {
		color: var(--interactive-accent);
		background: color-mix(in srgb, var(--interactive-accent) 12%, transparent);
	}

	.ir-paragraph-workbench-roam-btn--vault {
		color: var(--color-orange, var(--interactive-accent));
		background: color-mix(
			in srgb,
			var(--color-orange, var(--interactive-accent)) 14%,
			transparent
		);
	}

	.ir-paragraph-workbench-roam-btn:disabled {
		opacity: 0.38;
		cursor: not-allowed;
	}

	.ir-paragraph-workbench-header-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--icon-size, 16px);
		height: var(--icon-size, 16px);
	}
</style>
