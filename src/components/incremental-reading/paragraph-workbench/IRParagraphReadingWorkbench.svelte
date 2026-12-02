<script lang="ts">
	import { onMount, untrack } from "svelte";
	import { setIcon } from "obsidian";
	import type { WeavePlugin } from "../../../main";
	import { tr } from "../../../utils/i18n";
	import MarkdownRenderer from "../../atoms/MarkdownRenderer.svelte";
	import {
		clampParagraphPriorityUi,
		clampParagraphWorkbenchFontScale,
		normalizeParagraphWorkbenchSurfaceStyle,
		normalizeParagraphWorkbenchTransitionStyle,
		resolveParagraphWorkbenchDisplaySettings,
	} from "../../../services/incremental-reading/paragraph-workbench/paragraph-reading-shell";
	import { isParagraphWorkbenchExperimental } from "../../../services/incremental-reading/paragraph-workbench/paragraph-workbench-maturity";
	import type { ParagraphRoamMode } from "../../../services/incremental-reading/paragraph-workbench/paragraph-roam-mode";
	import { EMPTY_PARAGRAPH_ROAM_SCOPE } from "../../../services/incremental-reading/paragraph-workbench/paragraph-roam-scope";
	import {
		POSTPONE_MAX_COUNT,
		type ParagraphWorkbenchSchedulePreview,
	} from "../../../services/incremental-reading/paragraph-workbench/paragraph-workbench-schedule-menu";
	import type { IRScheduleMenuAction } from "../../../services/incremental-reading/IRScheduleModePreviewService";
	import type { IRCalendarSchedulingMenuConfigItem } from "../ir-calendar-sidebar/ir-calendar-scheduling-menu-types";
	import IRPrioritySlider from "../IRPrioritySlider.svelte";
	import { AddReadingTargetModalObsidian } from "../AddReadingTargetModalObsidian";
	import FloatingMenu from "../../ui/FloatingMenu.svelte";
	import IRParagraphShellEditorHost, {
		type ParagraphShellEditorApi,
	} from "./IRParagraphShellEditorHost.svelte";
	import { ParagraphWorkbenchService } from "../../../services/incremental-reading/paragraph-workbench/ParagraphWorkbenchService";
	import type { ParagraphWorkbenchChromeController } from "../../../services/incremental-reading/paragraph-workbench/paragraph-workbench-chrome";
	import type {
		ParagraphWorkbenchOpenInput,
		ParagraphWorkbenchSession,
	} from "../../../services/incremental-reading/paragraph-workbench/types";
	import type {
		IRParagraphWorkbenchDisplaySettings,
		IRParagraphWorkbenchSurfaceStyle,
		IRParagraphWorkbenchTransitionStyle,
	} from "../../../types/plugin-settings.d";
	import "../ir-calendar-sidebar-menus.css";

	interface Props {
		plugin: WeavePlugin;
		initialInput?: ParagraphWorkbenchOpenInput | null;
		/** Modal / leaf chrome: title + top-bar roam control. */
		onChromeChange?: (chrome: ParagraphWorkbenchChromeController) => void;
	}

	let { plugin, initialInput = null, onChromeChange }: Props = $props();

	let t = $derived($tr);
	const workbenchService = untrack(
		() => new ParagraphWorkbenchService(plugin.app),
	);
	let session = $state<ParagraphWorkbenchSession | null>(null);
	let display = $derived(workbenchService?.getDisplay() ?? null);
	let currentSegment = $derived(session?.segments?.[session.currentIndex] ?? null);
	let hasRegisteredPoint = $derived(Boolean(session?.pointId));
	let paragraphViewMode = $state<"preview" | "edit">("preview");
	let priorityPanelOpen = $state(false);
	let schedulePanelOpen = $state(false);
	let priorityUi = $state(5);
	let schedulePostponeCount = $state(0);
	let schedulePreview = $state<ParagraphWorkbenchSchedulePreview | null>(null);
	let schedulePreviewFocusAction = $state<IRScheduleMenuAction>("normal");
	let scheduleBusy = $state(false);
	let progressUndoCount = $state(0);
	let settingsPanelOpen = $state(false);
	let settingsButtonEl = $state<HTMLElement | null>(null);
	let settingsPanelEl = $state<HTMLElement | null>(null);
	let priorityButtonEl = $state<HTMLElement | null>(null);
	let scheduleButtonEl = $state<HTMLElement | null>(null);
	let workbenchRootEl = $state<HTMLElement | null>(null);
	let textViewportEl = $state<HTMLElement | null>(null);
	let hasTextSelection = $state(false);
	let roamBusy = $state(false);
	let roamMode = $state<ParagraphRoamMode>("off");
	let roamNavigationActive = $derived(roamMode !== "off");
	let roamHistoryDepth = $state(0);
	let addReadingTargetModalInstance: AddReadingTargetModalObsidian | null = null;
	let editorApi: ParagraphShellEditorApi | null = null;
	let editorSyncTick = $state(0);
	let editorSyncTimer: ReturnType<typeof setTimeout> | null = null;

	let fontScale = $state(resolveParagraphWorkbenchDisplaySettings().fontScale);
	let surfaceStyle = $state<IRParagraphWorkbenchSurfaceStyle>(
		resolveParagraphWorkbenchDisplaySettings().surfaceStyle
	);
	let transitionStyle = $state<IRParagraphWorkbenchTransitionStyle>(
		resolveParagraphWorkbenchDisplaySettings().transitionStyle
	);

	const surfaceOptions: Array<{ value: IRParagraphWorkbenchSurfaceStyle; labelKey: string }> = [
		{ value: "spotlight", labelKey: "irParagraphWorkbench.surfaceStyleSpotlight" },
		{ value: "blend", labelKey: "irParagraphWorkbench.surfaceStyleBlend" },
		{ value: "dashed", labelKey: "irParagraphWorkbench.surfaceStyleDashed" },
	];

	const transitionOptions: Array<{ value: IRParagraphWorkbenchTransitionStyle; labelKey: string }> = [
		{ value: "steady", labelKey: "irParagraphWorkbench.transitionStyleSteady" },
		{ value: "fade", labelKey: "irParagraphWorkbench.transitionStyleFade" },
		{ value: "settle", labelKey: "irParagraphWorkbench.transitionStyleSettle" },
		{ value: "slide", labelKey: "irParagraphWorkbench.transitionStyleSlide" },
	];

	function icon(node: HTMLElement, name: string) {
		setIcon(node, name);
		return {
			update(nextName: string) {
				node.replaceChildren();
				setIcon(node, nextName);
			},
		};
	}

	function syncDisplaySettingsFromPlugin(): void {
		const resolved = resolveParagraphWorkbenchDisplaySettings(
			plugin.settings.incrementalReading?.paragraphWorkbench
		);
		fontScale = resolved.fontScale;
		surfaceStyle = resolved.surfaceStyle;
		transitionStyle = resolved.transitionStyle;
	}

	async function persistDisplaySettings(
		update: Partial<IRParagraphWorkbenchDisplaySettings>
	): Promise<void> {
		const current = resolveParagraphWorkbenchDisplaySettings(
			plugin.settings.incrementalReading?.paragraphWorkbench
		);
		plugin.settings.incrementalReading = {
			...(plugin.settings.incrementalReading ?? {}),
			paragraphWorkbench: {
				...current,
				...update,
			},
		};
		await plugin.saveSettings();
	}

	$effect(() => {
		const input = initialInput;
		let cancelled = false;

		void (async () => {
			if (!input) {
				if (!cancelled) {
					session = null;
				}
				return;
			}
			const displaySettings = resolveParagraphWorkbenchDisplaySettings(
				plugin.settings.incrementalReading?.paragraphWorkbench,
			);
			if (!input.roamScope) {
				// Seed excludes; open() freezes entry context from sourcePath.
				workbenchService.setRoamScope({
					includeFolders: [],
					excludeFolders: displaySettings.roam.excludeFolders,
				});
			}
			const next = await workbenchService.open(input);
			if (cancelled) {
				return;
			}
			session = next;
			syncRoamNavState();
			priorityUi = workbenchService.getPriorityUi();
			syncScheduleChromeFromService();
		})();

		return () => {
			cancelled = true;
		};
	});

	function syncRoamNavState(): void {
		roamMode = workbenchService.getRoamMode();
		roamHistoryDepth = workbenchService.getRoamHistoryDepth();
	}

	function emitChromeChange(): void {
		onChromeChange?.({
			sourcePath: session?.sourcePath || initialInput?.sourcePath || "",
			roamMode,
			roamNavigationActive: roamMode !== "off",
			roamBusy,
			contextScope:
				workbenchService.getRoamContextScope() || EMPTY_PARAGRAPH_ROAM_SCOPE,
			setRoamMode: handleSetRoamMode,
		});
	}

	$effect(() => {
		// Track session path + roam chrome for the modal title / header action.
		void session?.sourcePath;
		void roamMode;
		void roamBusy;
		void onChromeChange;
		emitChromeChange();
	});

	$effect(() => {
		syncDisplaySettingsFromPlugin();
	});

	function syncScheduleChromeFromService(): void {
		schedulePostponeCount = workbenchService.getRegisteredPostponeCount();
		syncProgressUndoCount();
	}

	function getPostponeButtonLabel(): string {
		return `${t("irSidebar.scheduling.postpone")} ${schedulePostponeCount}/${POSTPONE_MAX_COUNT}`;
	}

	function buildScheduleMenuConfig(
		preview: ParagraphWorkbenchSchedulePreview | null,
	): IRCalendarSchedulingMenuConfigItem[] {
		const postponeCount = preview?.postponeCount ?? schedulePostponeCount;
		const postponeDisabled = !(preview?.canPostpone ?? postponeCount < POSTPONE_MAX_COUNT);
		const actions = preview?.orderedActions ?? ([
			"intensive",
			"normal",
			"slow",
			"postpone",
		] as IRScheduleMenuAction[]);
		return actions.map((action) => {
			const isPostpone = action === "postpone";
			return {
				action,
				label: t(`irSidebar.scheduling.${action}`),
				color:
					action === "intensive"
						? "var(--weave-error, #ef4444)"
						: action === "normal"
							? "var(--weave-success, #10b981)"
							: action === "slow"
								? "var(--weave-warning, #f59e0b)"
								: "var(--text-muted, #6b7280)",
				intervalMultiplier:
					action === "intensive"
						? 0.5
						: action === "normal"
							? 1.0
							: action === "slow"
								? 1.8
								: 0,
				isPostpone,
				disabled: isPostpone ? postponeDisabled : false,
				metaText: isPostpone ? `${postponeCount}/${POSTPONE_MAX_COUNT}` : undefined,
			};
		});
	}

	let scheduleMenuConfig = $derived(buildScheduleMenuConfig(schedulePreview));
	let scheduleArrangeConfig = $derived(
		scheduleMenuConfig.filter((cfg) => !cfg.isPostpone),
	);
	let schedulePostponeConfig = $derived(
		scheduleMenuConfig.filter((cfg) => cfg.isPostpone),
	);

	/** Header shuffle menu: mode switch only (does not change the current paragraph). */
	function handleSetRoamMode(mode: ParagraphRoamMode): void {
		workbenchService.setRoamMode(mode);
		syncRoamNavState();
		priorityPanelOpen = false;
		schedulePanelOpen = false;
	}

	function togglePriorityPanel(): void {
		priorityPanelOpen = !priorityPanelOpen;
		if (priorityPanelOpen) {
			schedulePanelOpen = false;
		}
	}

	function toggleSchedulePanel(): void {
		schedulePanelOpen = !schedulePanelOpen;
		if (schedulePanelOpen) {
			priorityPanelOpen = false;
			void refreshSchedulePreview();
		} else {
			schedulePreview = null;
		}
	}

	async function refreshSchedulePreview(): Promise<void> {
		if (!hasRegisteredPoint) {
			schedulePreview = null;
			return;
		}
		const preview = await workbenchService.previewScheduleMenu();
		schedulePreview = preview;
		if (preview) {
			schedulePostponeCount = preview.postponeCount;
			schedulePreviewFocusAction =
				preview.orderedActions.find((action) => action !== "postpone") ||
				"normal";
		}
	}

	function syncProgressUndoCount(): void {
		progressUndoCount = workbenchService.getProgressUndoCount();
	}

	async function handleScheduleMenuAction(
		action: IRScheduleMenuAction,
	): Promise<void> {
		if (scheduleBusy || !hasRegisteredPoint) {
			return;
		}
		scheduleBusy = true;
		try {
			const ok = await workbenchService.applyScheduleMenuAction(action);
			if (ok) {
				session = workbenchService.getSession();
				priorityUi = workbenchService.getPriorityUi();
				syncScheduleChromeFromService();
				syncProgressUndoCount();
				closeSchedulePanel();
				priorityPanelOpen = false;
			} else {
				await refreshSchedulePreview();
			}
		} finally {
			scheduleBusy = false;
		}
	}

	/** Bound reading point only: normal schedule + advance. Unbound → use「下一则」. */
	async function handlePushNext(): Promise<void> {
		if (scheduleBusy || !hasRegisteredPoint) {
			return;
		}
		scheduleBusy = true;
		try {
			const next = await workbenchService.pushNextSegment();
			session = next;
			priorityUi = workbenchService.getPriorityUi();
			syncScheduleChromeFromService();
			syncProgressUndoCount();
			closeSchedulePanel();
			priorityPanelOpen = false;
		} finally {
			scheduleBusy = false;
		}
	}

	async function handleArchive(): Promise<void> {
		if (scheduleBusy || !hasRegisteredPoint) {
			return;
		}
		scheduleBusy = true;
		try {
			const ok = await workbenchService.archive(
				t("irParagraphWorkbench.archiveNotice"),
				t("irParagraphWorkbench.archiveFailed"),
			);
			if (ok) {
				session = workbenchService.getSession();
				priorityUi = workbenchService.getPriorityUi();
				syncScheduleChromeFromService();
				syncProgressUndoCount();
				closeSchedulePanel();
				priorityPanelOpen = false;
			}
		} finally {
			scheduleBusy = false;
		}
	}

	async function handleUndoProgress(): Promise<void> {
		if (scheduleBusy || progressUndoCount <= 0) {
			return;
		}
		scheduleBusy = true;
		try {
			const ok = await workbenchService.undoLastProgressAction();
			if (ok) {
				session = workbenchService.getSession();
				priorityUi = workbenchService.getPriorityUi();
				syncScheduleChromeFromService();
				syncProgressUndoCount();
				closeSchedulePanel();
				priorityPanelOpen = false;
			} else {
				syncProgressUndoCount();
			}
		} finally {
			scheduleBusy = false;
		}
	}

	function closePriorityPanel(): void {
		priorityPanelOpen = false;
	}

	function closeSchedulePanel(): void {
		schedulePanelOpen = false;
		schedulePreview = null;
	}

	function toggleSettingsPanel(): void {
		settingsPanelOpen = !settingsPanelOpen;
	}

	function closeSettingsPanel(): void {
		settingsPanelOpen = false;
	}

	function isEventInside(
		target: Node | null,
		...hosts: Array<HTMLElement | null>
	): boolean {
		if (!target) {
			return false;
		}
		return hosts.some((host) => Boolean(host && host.contains(target)));
	}

	async function handlePriorityUiChange(nextUi: number): Promise<void> {
		priorityUi = clampParagraphPriorityUi(nextUi);
		workbenchService.setPriorityUi(priorityUi);
		const ok = await workbenchService.applyPriority(
			t("irParagraphWorkbench.prioritySaved"),
		);
		if (ok) {
			// Attribute-only: stay on this paragraph; just close the panel.
			closePriorityPanel();
		}
	}

	function refreshTextSelectionState(): void {
		hasTextSelection = Boolean(
			workbenchService.getSelectedTextFromWorkbench(workbenchRootEl, textViewportEl)?.trim()
		);
	}

	function openTopicPicker(event: MouseEvent): void {
		void workbenchService.openSelectDocumentTopic(event, () => {
			session = workbenchService.getSession();
			priorityUi = workbenchService.getPriorityUi();
			syncScheduleChromeFromService();
		});
	}

	function clearEditorSyncTimer(): void {
		if (editorSyncTimer) {
			clearTimeout(editorSyncTimer);
			editorSyncTimer = null;
		}
	}

	function handleEditorReady(api: ParagraphShellEditorApi): void {
		editorApi = api;
	}

	function handleEditorChange(content: string): void {
		clearEditorSyncTimer();
		editorSyncTimer = setTimeout(() => {
			editorSyncTimer = null;
			void workbenchService.syncCurrentSegmentTextToSource(content).then((next) => {
				if (next) {
					session = next;
				}
			});
		}, 280);
	}

	async function flushEditorToSource(): Promise<string | null> {
		clearEditorSyncTimer();
		if (paragraphViewMode !== "edit" || !editorApi) {
			return null;
		}
		const text = editorApi.flush();
		const next = await workbenchService.syncCurrentSegmentTextToSource(text);
		if (next) {
			session = next;
		}
		return text;
	}

	/** Wait for Svelte/DOM to paint the refreshed block (with ^IR- id) before opening modal. */
	async function waitForDisplayPaint(): Promise<void> {
		await new Promise<void>((resolve) => {
			window.requestAnimationFrame(() => {
				window.requestAnimationFrame(() => resolve());
			});
		});
	}

	/**
	 * Ordered flow:
	 * 1) write block id into source
	 * 2) refresh current block display (show ^IR-…)
	 * 3) open AddReadingTarget modal with the embed resume link
	 */
	async function openAddCurrentBlockToIR(): Promise<void> {
		const editorText = await flushEditorToSource();
		const draft = await workbenchService.prepareCurrentBlockReadingTarget({
			editorText,
		});
		if (!draft) {
			session = workbenchService.getSession();
			return;
		}

		// Step 2: refresh workbench display so the new block id is visible first.
		session = workbenchService.getSession();
		const refreshedSegment =
			session?.segments?.[session.currentIndex] ?? null;
		const refreshedText = String(refreshedSegment?.text || "");
		if (refreshedText && paragraphViewMode === "edit") {
			editorSyncTick += 1;
			editorApi?.setValue(refreshedText);
		}
		await waitForDisplayPaint();

		// Step 3: open modal with prefilled source/trace link.
		if (addReadingTargetModalInstance) {
			addReadingTargetModalInstance.close();
			addReadingTargetModalInstance = null;
		}

		addReadingTargetModalInstance = new AddReadingTargetModalObsidian(plugin.app, {
			plugin,
			initialLink: draft.link,
			initialTitle: draft.title,
			initialDeckId: draft.deckId || session?.topicId || "",
			initialCanvasTextCandidates: draft.canvasTextCandidates,
			initialPriorityUi: priorityUi,
			defaultScheduleMode: "custom",
			onClose: () => {
				addReadingTargetModalInstance = null;
			},
			onAdded: () => {
				void workbenchService.refreshAfterReadingTargetAdded().then((next) => {
					if (next) {
						session = next;
						priorityUi = workbenchService.getPriorityUi();
						syncScheduleChromeFromService();
						editorSyncTick += 1;
						const addedSegment =
							next.segments?.[next.currentIndex] ?? null;
						if (addedSegment?.text && paragraphViewMode === "edit") {
							editorApi?.setValue(addedSegment.text);
						}
					}
				});
			},
		});
		addReadingTargetModalInstance.open();
	}

	async function handleExcerpt(): Promise<void> {
		const selectedText = workbenchService.getSelectedTextFromWorkbench(
			workbenchRootEl,
			textViewportEl
		);
		await workbenchService.createMemoryCardFromSelection(selectedText);
		refreshTextSelectionState();
	}

	async function navigateRelative(direction: -1 | 1): Promise<void> {
		if (roamBusy) {
			return;
		}
		if (roamNavigationActive && direction < 0 && roamHistoryDepth <= 0) {
			return;
		}
		roamBusy = true;
		try {
			const next = await workbenchService.navigateRelative(
				direction,
				roamNavigationActive
					? { excludeDataRoot: plugin.settings.weaveParentFolder }
					: undefined,
			);
			session = next;
			syncRoamNavState();
			priorityUi = workbenchService.getPriorityUi();
			syncScheduleChromeFromService();
			priorityPanelOpen = false;
			closeSchedulePanel();
			paragraphViewMode = "preview";
		} finally {
			roamBusy = false;
		}
	}

	function toggleParagraphContentViewMode(): void {
		paragraphViewMode = paragraphViewMode === "preview" ? "edit" : "preview";
	}

	function getSegmentNumberLabel(): string {
		const index = display?.segmentIndex ?? session?.currentIndex ?? 0;
		return String(index).padStart(2, "0");
	}

	async function updateFontScale(nextScale: number): Promise<void> {
		const clamped = clampParagraphWorkbenchFontScale(nextScale);
		fontScale = clamped;
		await persistDisplaySettings({ fontScale: clamped });
	}

	async function updateSurfaceStyle(nextStyle: IRParagraphWorkbenchSurfaceStyle): Promise<void> {
		const normalized = normalizeParagraphWorkbenchSurfaceStyle(nextStyle);
		if (normalized === surfaceStyle) {
			return;
		}
		surfaceStyle = normalized;
		await persistDisplaySettings({ surfaceStyle: normalized });
	}

	async function updateTransitionStyle(nextStyle: IRParagraphWorkbenchTransitionStyle): Promise<void> {
		const normalized = normalizeParagraphWorkbenchTransitionStyle(nextStyle);
		if (normalized === transitionStyle) {
			return;
		}
		transitionStyle = normalized;
		await persistDisplaySettings({ transitionStyle: normalized });
	}

	onMount(() => {
		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target as Node | null;
			if (
				settingsPanelOpen &&
				!isEventInside(target, settingsPanelEl, settingsButtonEl)
			) {
				closeSettingsPanel();
			}
		};

		const handleSelectionActivity = () => {
			refreshTextSelectionState();
		};

		activeDocument.addEventListener("pointerdown", handlePointerDown, true);
		activeDocument.addEventListener("selectionchange", handleSelectionActivity);

		const unsubscribeProjection = workbenchService.subscribeProjectionScheduleRefresh(() => {
			session = workbenchService.getSession();
		});

		return () => {
			unsubscribeProjection();
			activeDocument.removeEventListener("pointerdown", handlePointerDown, true);
			activeDocument.removeEventListener("selectionchange", handleSelectionActivity);
			clearEditorSyncTimer();
			addReadingTargetModalInstance?.close();
			addReadingTargetModalInstance = null;
			editorApi = null;
		};
	});

	$effect(() => {
		const viewport = textViewportEl;
		if (!viewport) {
			return;
		}

		const handleSelectionActivity = () => {
			refreshTextSelectionState();
		};

		viewport.addEventListener("mouseup", handleSelectionActivity);
		viewport.addEventListener("keyup", handleSelectionActivity);

		return () => {
			viewport.removeEventListener("mouseup", handleSelectionActivity);
			viewport.removeEventListener("keyup", handleSelectionActivity);
		};
	});
</script>

<div
	class="ir-paragraph-workbench weave-app"
	data-surface-style={surfaceStyle}
	style={`--weave-paragraph-font-scale: ${fontScale / 100};`}
	bind:this={workbenchRootEl}
>
	{#if isParagraphWorkbenchExperimental()}
		<div
			class="ir-paragraph-workbench__experimental-banner"
			role="status"
			aria-live="polite"
		>
			<span class="ir-paragraph-workbench__experimental-badge">
				{t("irParagraphWorkbench.experimentalBadge")}
			</span>
			<div class="ir-paragraph-workbench__experimental-copy">
				<strong>{t("irParagraphWorkbench.experimentalBannerTitle")}</strong>
				<p>{t("irParagraphWorkbench.experimentalBannerBody")}</p>
			</div>
		</div>
	{/if}
	<header class="ir-paragraph-workbench__header">
		<div class="ir-paragraph-workbench__header-left">
			<button
				type="button"
				class="clickable-icon ir-paragraph-workbench__topic-btn"
				onclick={(event) => openTopicPicker(event)}
				title={t("irParagraphWorkbench.selectDocumentTopicHint")}
				aria-label={t("irParagraphWorkbench.selectIrTopic")}
			>
				<span class="ir-paragraph-workbench__topic-icon" use:icon={"book-plus"}></span>
				<span>{session?.topicName || t("irParagraphWorkbench.selectIrTopic")}</span>
			</button>
			<button
				type="button"
				class="clickable-icon ir-paragraph-workbench__add-block-btn"
				class:is-added={hasRegisteredPoint}
				disabled={hasRegisteredPoint}
				onclick={() => void openAddCurrentBlockToIR()}
				title={hasRegisteredPoint
					? t("irParagraphWorkbench.alreadyAddedHint")
					: t("irParagraphWorkbench.addCurrentBlockHint")}
				aria-label={hasRegisteredPoint
					? t("irParagraphWorkbench.alreadyAdded")
					: t("irParagraphWorkbench.addCurrentBlock")}
			>
				<span
					class="ir-paragraph-workbench__add-block-icon"
					use:icon={hasRegisteredPoint ? "check-circle" : "plus-circle"}
				></span>
				<span>
					{hasRegisteredPoint
						? t("irParagraphWorkbench.alreadyAdded")
						: t("irParagraphWorkbench.addCurrentBlock")}
				</span>
			</button>
		</div>
		<div class="ir-paragraph-workbench__header-right">
			<div class="ir-paragraph-workbench__segment-nav">
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__segment-btn"
					disabled={roamBusy || (roamNavigationActive && roamHistoryDepth <= 0)}
					title={roamNavigationActive
						? t("irParagraphWorkbench.roamPrevHint")
						: t("irParagraphWorkbench.roamSequentialPrevHint")}
					aria-label={t("irParagraphWorkbench.prevSegment")}
					onclick={() => void navigateRelative(-1)}
				>
					{t("irParagraphWorkbench.prevSegment")}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__segment-btn ir-paragraph-workbench__segment-btn--primary"
					disabled={roamBusy}
					title={roamNavigationActive
						? t("irParagraphWorkbench.roamNextHint")
						: t("irParagraphWorkbench.roamSequentialNextHint")}
					aria-label={t("irParagraphWorkbench.nextSegment")}
					onclick={() => void navigateRelative(1)}
				>
					{t("irParagraphWorkbench.nextSegment")}
				</button>
			</div>
			<div class="ir-paragraph-workbench__segment-tools">
				<div class="ir-paragraph-workbench__settings-control">
					<button
						type="button"
						class="clickable-icon ir-paragraph-workbench__segment-icon-btn"
						class:is-active={settingsPanelOpen}
						title={t("irParagraphWorkbench.settingsLabel")}
						aria-label={t("irParagraphWorkbench.settingsLabel")}
						aria-expanded={settingsPanelOpen}
						bind:this={settingsButtonEl}
						onclick={toggleSettingsPanel}
					>
						<span use:icon={"settings"}></span>
					</button>
					{#if settingsPanelOpen}
						<div class="ir-paragraph-workbench__settings-popover" bind:this={settingsPanelEl}>
							<div class="ir-paragraph-workbench__settings-row">
								<div class="ir-paragraph-workbench__settings-title">{t("irParagraphWorkbench.surfaceStyleLabel")}</div>
								<label class="ir-paragraph-workbench__settings-value-wrap">
									<span class="ir-paragraph-workbench__sr-only">{t("irParagraphWorkbench.surfaceStyleLabel")}</span>
									<select
										class="ir-paragraph-workbench__settings-select"
										value={surfaceStyle}
										onchange={(event) => {
											const target = event.currentTarget as HTMLSelectElement;
											void updateSurfaceStyle(target.value as IRParagraphWorkbenchSurfaceStyle);
										}}
									>
										{#each surfaceOptions as option (option.value)}
											<option value={option.value}>{t(option.labelKey)}</option>
										{/each}
									</select>
								</label>
							</div>
							<div class="ir-paragraph-workbench__settings-row">
								<div class="ir-paragraph-workbench__settings-title">{t("irParagraphWorkbench.transitionStyleLabel")}</div>
								<label class="ir-paragraph-workbench__settings-value-wrap">
									<span class="ir-paragraph-workbench__sr-only">{t("irParagraphWorkbench.transitionStyleLabel")}</span>
									<select
										class="ir-paragraph-workbench__settings-select"
										value={transitionStyle}
										onchange={(event) => {
											const target = event.currentTarget as HTMLSelectElement;
											void updateTransitionStyle(target.value as IRParagraphWorkbenchTransitionStyle);
										}}
									>
										{#each transitionOptions as option (option.value)}
											<option value={option.value}>{t(option.labelKey)}</option>
										{/each}
									</select>
								</label>
							</div>
							<div class="ir-paragraph-workbench__settings-row">
								<div class="ir-paragraph-workbench__settings-title">{t("irParagraphWorkbench.fontScaleToggle")}</div>
								<label class="ir-paragraph-workbench__font-slider" aria-label={t("irParagraphWorkbench.fontScaleLabel")}>
									<button
										type="button"
										class="clickable-icon ir-paragraph-workbench__font-step"
										title={t("irParagraphWorkbench.fontScaleDecrease")}
										aria-label={t("irParagraphWorkbench.fontScaleDecrease")}
										onclick={() => void updateFontScale(fontScale - 5)}
									>
										<span>A-</span>
									</button>
									<input
										type="range"
										min="85"
										max="135"
										step="1"
										value={fontScale}
										aria-label={t("irParagraphWorkbench.fontScaleLabel")}
										oninput={(event) => {
											const target = event.currentTarget as HTMLInputElement;
											void updateFontScale(Number(target.value));
										}}
									/>
									<div class="ir-paragraph-workbench__font-scale-value">{fontScale}%</div>
									<button
										type="button"
										class="clickable-icon ir-paragraph-workbench__font-step"
										title={t("irParagraphWorkbench.fontScaleIncrease")}
										aria-label={t("irParagraphWorkbench.fontScaleIncrease")}
										onclick={() => void updateFontScale(fontScale + 5)}
									>
										<span>A+</span>
									</button>
								</label>
							</div>
						</div>
					{/if}
				</div>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__segment-icon-btn"
					class:is-active={paragraphViewMode === "edit"}
					title={paragraphViewMode === "edit" ? t("irParagraphWorkbench.viewModePreview") : t("irParagraphWorkbench.viewModeEdit")}
					aria-pressed={paragraphViewMode === "edit"}
					onclick={toggleParagraphContentViewMode}
				>
					<span use:icon={paragraphViewMode === "edit" ? "eye" : "pencil"}></span>
				</button>
			</div>
		</div>
	</header>

	{#if display}
		<section class="ir-paragraph-workbench__top-progress" aria-label={t("irParagraphWorkbench.progressBookPercent", { percent: display.bookPercent })}>
			<div class="ir-paragraph-workbench__top-progress-meta">
				{#if display.estimatedBookMinutes}
					<span>{t("irParagraphWorkbench.progressEstimatedMinutes", { minutes: display.estimatedBookMinutes })}</span>
					<span class="ir-paragraph-workbench__top-progress-sep">·</span>
				{/if}
				<span>{t("irParagraphWorkbench.progressSegment", {
					current: display.segmentIndex,
					total: display.segmentTotal,
				})}</span>
				<span class="ir-paragraph-workbench__top-progress-sep">·</span>
				<span>{t("irParagraphWorkbench.progressBookPercent", { percent: display.bookPercent })}</span>
			</div>
			<div class="ir-paragraph-workbench__top-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={display.bookPercent}>
				<div class="ir-paragraph-workbench__top-progress-fill" style={`width:${display.bookPercent}%`}></div>
			</div>
			{#if display.topicName || (display.queueDone !== undefined && display.queueTotal !== undefined)}
				<div class="ir-paragraph-workbench__top-progress-sub">
					{#if display.queueDone !== undefined && display.queueTotal !== undefined}
						<span>{t("irParagraphWorkbench.progressTodayQueue", {
							done: display.queueDone,
							total: display.queueTotal,
						})}</span>
					{/if}
					{#if display.topicName}
						<span class="ir-paragraph-workbench__top-progress-topic">{display.topicName}</span>
					{/if}
				</div>
			{/if}
		</section>
	{/if}

	<div class="ir-paragraph-workbench__body">
		<div class="ir-paragraph-workbench__reading-column">
			<div
				class="ir-paragraph-workbench__text-viewport"
				data-content-mode={paragraphViewMode}
				data-surface-style={surfaceStyle}
				data-transition-style={transitionStyle}
				bind:this={textViewportEl}
			>
				{#if currentSegment}
					<div
						class="ir-paragraph-workbench__text-frame"
						class:is-editor={paragraphViewMode === "edit" && session?.sourceType !== "epub"}
					>
						<div class="ir-paragraph-workbench__segment-badge">{getSegmentNumberLabel()}</div>
						{#if paragraphViewMode === "edit" && session?.sourceType !== "epub" && session && currentSegment}
							<IRParagraphShellEditorHost
								app={plugin.app}
								active={true}
								sourcePath={session.sourcePath}
								weaveParentFolder={plugin.settings?.weaveParentFolder}
								value={currentSegment.text}
								fontScale={fontScale}
								sessionId={`ir-paragraph-workbench-${currentSegment.id}`}
								syncTick={editorSyncTick}
								onChange={handleEditorChange}
								onReady={handleEditorReady}
							/>
						{:else if session?.sourceType === "epub" && currentSegment.html}
							<div class="ir-paragraph-workbench__text">
								{@html currentSegment.html}
							</div>
						{:else}
							<div class="ir-paragraph-workbench__text">
								<MarkdownRenderer plugin={plugin} source={currentSegment.text} sourcePath={session?.sourcePath || ""} />
							</div>
						{/if}
					</div>
				{:else}
					<div class="ir-paragraph-workbench__empty">{t("irParagraphWorkbench.empty")}</div>
				{/if}
			</div>
		</div>
	</div>

	<div class="ir-paragraph-workbench__footer-slot">
		<div class="ir-paragraph-workbench__ir-toolbar" aria-label={t("irParagraphWorkbench.title")}>
			<div class="ir-paragraph-workbench__ir-actions">
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn ir-paragraph-workbench__ir-btn--primary"
					disabled={!hasRegisteredPoint || scheduleBusy}
					title={hasRegisteredPoint
						? t("irParagraphWorkbench.pushNextParagraphHint")
						: t("irParagraphWorkbench.pushNextRequiresRegistered")}
					onclick={() => void handlePushNext()}
				>
					{t("irParagraphWorkbench.pushNextParagraph")}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn"
					disabled={!hasTextSelection}
					onclick={() => void handleExcerpt()}
				>
					{t("irParagraphWorkbench.excerptToCard")}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn"
					disabled={!hasRegisteredPoint || scheduleBusy || schedulePostponeCount >= POSTPONE_MAX_COUNT}
					title={hasRegisteredPoint
						? t("irParagraphWorkbench.postponeAdvancesHint")
						: t("irServiceNotices.workbench.addParagraphToDeckFirst")}
					onclick={() => void handleScheduleMenuAction("postpone")}
				>
					{getPostponeButtonLabel()}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn"
					disabled={!hasRegisteredPoint || scheduleBusy}
					title={hasRegisteredPoint
						? t("irParagraphWorkbench.archiveAdvancesHint")
						: t("irServiceNotices.workbench.addParagraphToDeckFirst")}
					onclick={() => void handleArchive()}
				>
					{t("irParagraphWorkbench.archive")}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn"
					disabled={scheduleBusy || progressUndoCount <= 0}
					title={t("irParagraphWorkbench.undoHint")}
					onclick={() => void handleUndoProgress()}
				>
					{t("irParagraphWorkbench.undo")}
					{#if progressUndoCount > 0}
						<span class="ir-paragraph-workbench__undo-count">{progressUndoCount}</span>
					{/if}
				</button>
			</div>
			<div class="ir-paragraph-workbench__ir-meta-actions">
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn ir-paragraph-workbench__ir-btn--meta"
					class:is-active={priorityPanelOpen}
					aria-expanded={priorityPanelOpen}
					aria-haspopup="dialog"
					disabled={!hasRegisteredPoint}
					title={hasRegisteredPoint
						? undefined
						: t("irServiceNotices.workbench.addParagraphToDeckFirst")}
					bind:this={priorityButtonEl}
					onclick={togglePriorityPanel}
				>
					{t("irParagraphWorkbench.prioritySelect")}
				</button>
				<button
					type="button"
					class="clickable-icon ir-paragraph-workbench__ir-btn ir-paragraph-workbench__ir-btn--meta"
					class:is-active={schedulePanelOpen}
					aria-expanded={schedulePanelOpen}
					aria-haspopup="dialog"
					disabled={!hasRegisteredPoint}
					title={hasRegisteredPoint
						? undefined
						: t("irServiceNotices.workbench.addParagraphToDeckFirst")}
					bind:this={scheduleButtonEl}
					onclick={toggleSchedulePanel}
				>
					{t("irParagraphWorkbench.scheduleSelect")}
				</button>
			</div>
		</div>
	</div>

	<FloatingMenu
		bind:show={priorityPanelOpen}
		anchor={priorityButtonEl}
		placement="top-end"
		offset={8}
		role="dialog"
		class="ir-paragraph-workbench-meta-floating-menu"
		onClose={closePriorityPanel}
	>
		<section
			class="ir-paragraph-workbench__priority-panel"
			aria-label={t("irParagraphWorkbench.priorityPanelTitle")}
		>
			<IRPrioritySlider
				value={priorityUi}
				expanded={true}
				onToggle={closePriorityPanel}
				onChange={(value) => void handlePriorityUiChange(value)}
			/>
		</section>
	</FloatingMenu>

	<FloatingMenu
		bind:show={schedulePanelOpen}
		anchor={scheduleButtonEl}
		placement="top-end"
		offset={8}
		role="dialog"
		class="ir-paragraph-workbench-meta-floating-menu ir-calendar-scheduling-menu"
		onClose={closeSchedulePanel}
	>
		<section
			class="ir-calendar-scheduling-panel ir-paragraph-workbench__schedule-panel"
			aria-label={t("irParagraphWorkbench.schedulePanelTitle")}
		>
			<div class="ir-paragraph-workbench__panel-title">{t("irParagraphWorkbench.schedulePanelTitle")}</div>
			<div class="ir-calendar-scheduling-section" role="group" aria-label={t("irSidebar.scheduling.arrangeSection")}>
				<div class="ir-calendar-scheduling-grid">
					{#each scheduleArrangeConfig as cfg (cfg.action)}
						<button
							type="button"
							class="ir-calendar-scheduling-btn"
							class:is-focused={schedulePreviewFocusAction === cfg.action}
							disabled={scheduleBusy || cfg.disabled}
							onclick={() => void handleScheduleMenuAction(cfg.action)}
							onmouseenter={() => (schedulePreviewFocusAction = cfg.action)}
							onfocus={() => (schedulePreviewFocusAction = cfg.action)}
						>
							<span class="ir-calendar-scheduling-label" style:color={cfg.color}>{cfg.label}</span>
							{#if schedulePreview?.dateByAction[cfg.action]}
								<span class="ir-calendar-scheduling-date">{schedulePreview.dateByAction[cfg.action]}</span>
							{:else}
								<span class="ir-calendar-scheduling-date is-unavailable">{t("irSidebar.controls.unscheduled")}</span>
							{/if}
						</button>
					{/each}
				</div>
			</div>
			{#if schedulePostponeConfig.length > 0}
				<div class="ir-calendar-scheduling-divider" role="separator"></div>
				<div class="ir-calendar-scheduling-section is-postpone" role="group" aria-label={t("irSidebar.scheduling.postponeSection")}>
					<div class="ir-calendar-scheduling-grid">
						{#each schedulePostponeConfig as cfg (cfg.action)}
							<button
								type="button"
								class="ir-calendar-scheduling-btn is-postpone"
								class:is-focused={schedulePreviewFocusAction === cfg.action}
								class:is-disabled={cfg.disabled}
								disabled={scheduleBusy || cfg.disabled}
								onclick={() => void handleScheduleMenuAction(cfg.action)}
								onmouseenter={() => (schedulePreviewFocusAction = cfg.action)}
								onfocus={() => (schedulePreviewFocusAction = cfg.action)}
							>
								<span class="ir-calendar-scheduling-label-row">
									<span class="ir-calendar-scheduling-label" style:color={cfg.color}>{cfg.label}</span>
									{#if cfg.metaText}
										<span class="ir-calendar-scheduling-count">{cfg.metaText}</span>
									{/if}
								</span>
								{#if schedulePreview?.dateByAction[cfg.action]}
									<span class="ir-calendar-scheduling-date">{schedulePreview.dateByAction[cfg.action]}</span>
								{:else}
									<span class="ir-calendar-scheduling-date is-unavailable">{t("irSidebar.controls.unscheduled")}</span>
								{/if}
							</button>
						{/each}
					</div>
				</div>
			{/if}
		</section>
	</FloatingMenu>
</div>
