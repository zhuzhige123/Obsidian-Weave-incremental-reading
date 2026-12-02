import type { App } from "obsidian";
import { Menu, Notice, normalizePath } from "obsidian";
import { openCreateIRTopicModal } from "../../../modals/CreateIRTopicModal";
import {
	createDefaultIRBlock,
	generateIRBlockId,
	type IRBlockV4,
} from "../../../types/ir-types";
import { i18n } from "../../../utils/i18n";
import { logger } from "../../../utils/logger";
import { generateReadingUUID } from "../../../utils/reading-utils";
import { readString } from "../../../utils/unknown-record";
import { isDetachedEditorTempFilePath } from "../../editor/editor-temp-file-policy";
import {
	isWeaveMemoryHostAvailable,
	resolveWeaveMemoryHost,
} from "../../weave-integration/weave-memory-host";
import { IREpubBookmarkTaskService } from "../IREpubBookmarkTaskService";
import { IRPointWriteService } from "../IRPointWriteService";
import {
	broadcastPriorityChangeUpdate,
	recomputeAndBroadcastIRData,
} from "../IRScheduleRefreshService";
import { IRStorageAdapterV4 } from "../IRStorageAdapterV4";
import { IRStorageService } from "../IRStorageService";
import { IRV4SchedulerService } from "../IRV4SchedulerService";
import {
	dateToLocalDateKey,
	refreshIRAfterWorkbenchScheduleMutation,
	subscribeIRWorkbenchProjectionRefresh,
} from "./IRWorkbenchScheduleRefreshBridge";
import {
	buildCanvasNodeEmbedWikiLink,
	buildObsidianEmbedBlockWikiLink,
	cleanParagraphBlockTitle,
	deriveSegmentTitleDraft,
	ensureSegmentBlockIdInSourceFile,
	extractObsidianBlockIdFromSegment,
	findDuplicateBlockForSegment,
	formatObsidianBlockId,
	resolveParagraphWorkbenchSourcePath,
} from "./paragraph-block-reference";
import {
	applySegmentWriteResultToSegment,
	readSegmentTextFromSourceFile,
	writeSegmentTextToSourceFile,
} from "./paragraph-segment-source-sync";
import {
	createParagraphWorkbenchSession,
	getCurrentWorkbenchSegment,
	navigateParagraphWorkbenchSession,
	reloadParagraphWorkbenchSession,
} from "./paragraph-content-providers";
import {
	popParagraphRoamHistory,
	pushParagraphRoamHistory,
	type ParagraphRoamHistoryEntry,
} from "./paragraph-roam-history";
import {
	buildParagraphRoamContextScope,
	isParagraphRoamModeActive,
	normalizeParagraphRoamMode,
	resolveParagraphRoamScopeForMode,
	type ParagraphRoamMode,
} from "./paragraph-roam-mode";
import {
	buildParagraphRoamOpenInput,
	pickRandomParagraphRoam,
} from "./paragraph-roam-picker";
import {
	normalizeParagraphRoamScope,
	type ParagraphRoamScope,
} from "./paragraph-roam-scope";
import {
	addParagraphRoamSeenKey,
	listParagraphRoamSeenExcludeKeys,
	softResetParagraphRoamSeen,
} from "./paragraph-roam-seen";
import {
	resolvePointBindingForSegment,
	resolvePointBindingFromChunks,
} from "./paragraph-point-resolve";
import {
	buildParagraphWorkbenchDisplay,
	clampParagraphPriorityUi,
} from "./paragraph-reading-shell";
import {
	previewParagraphScheduleMenu,
	type ParagraphWorkbenchSchedulePreview,
} from "./paragraph-workbench-schedule-menu";
import {
	buildScheduleModePreviewInput,
	computeScheduleMenuActionBlock,
	persistScheduleMenuActionL0,
	recordScheduleMenuActionInteraction,
} from "../IRScheduleModeMutationService";
import {
	POSTPONE_MAX_COUNT,
	canPostponeBlock,
	getManualPostponeCount,
	type IRScheduleMenuAction,
} from "../IRScheduleModePreviewService";
import { persistBlockScheduleState } from "../IRPointScheduleMutator";
import { getLocalTodayDateKey } from "../IRScheduleRefreshService";
import { resolveTopicQueueProgress } from "./paragraph-workbench-queue";
import {
	cloneIRBlockV4,
	popProgressUndoEntry,
	pushProgressUndoEntry,
	type ParagraphWorkbenchProgressUndoEntry,
	type ParagraphWorkbenchProgressUndoKind,
	type ParagraphWorkbenchUndoAnchor,
} from "./paragraph-workbench-undo";
import type {
	ParagraphWorkbenchOpenInput,
	ParagraphWorkbenchReadingTargetDraft,
	ParagraphWorkbenchSession,
} from "./types";

export class ParagraphWorkbenchService {
	private session: ParagraphWorkbenchSession | null = null;
	private priorityUi = 5;
	/** Last known next-rep timestamp for the bound reading point (ms). */
	private registeredNextRepDate = 0;
	private registeredPostponeCount = 0;
	private registeredPointId: string | null = null;
	/** Document-level topic affiliation (sourceFiles / majority), distinct from point deck. */
	private documentTopicId: string | null = null;
	private documentTopicName: string | null = null;
	private segmentSyncInFlight: Promise<void> | null = null;
	/** Active pick scope (derived from mode + context). */
	private roamScope: ParagraphRoamScope = normalizeParagraphRoamScope(null);
	/** Entry scope frozen at open (folder / file from file-explorer). */
	private roamContextScope: ParagraphRoamScope = normalizeParagraphRoamScope(null);
	private roamMode: ParagraphRoamMode = "off";
	private roamInFlight: Promise<ParagraphWorkbenchSession | null> | null = null;
	/** Back-stack of prior roam stops (most recent last), capped at 5. */
	private roamHistory: ParagraphRoamHistoryEntry[] = [];
	/** Session-only seen keys, bucketed by roam mode. */
	private roamSeenByMode: Record<"context" | "vault", Set<string>> = {
		context: new Set(),
		vault: new Set(),
	};
	/** Session-only undo for 推进 / 推迟 / 归档 (max 3). */
	private progressUndoStack: ParagraphWorkbenchProgressUndoEntry[] = [];

	constructor(private readonly app: App) {}

	getSession(): ParagraphWorkbenchSession | null {
		return this.session;
	}

	getDisplay() {
		if (!this.session) {
			return null;
		}
		return buildParagraphWorkbenchDisplay({
			bookPercent: this.session.bookPercent ?? 0,
			segmentIndex: this.session.currentIndex,
			segmentTotal: this.session.segments.length,
			remainingMs: this.session.remainingMs,
			topicName: this.session.topicName,
			queueDone: this.session.queueDone,
			queueTotal: this.session.queueTotal,
		});
	}

	getPriorityUi(): number {
		return this.priorityUi;
	}

	/** True when the current segment is bound to an IR reading point. */
	hasRegisteredPoint(): boolean {
		return Boolean(this.registeredPointId);
	}

	getRegisteredPointId(): string | null {
		return this.registeredPointId;
	}

	getRegisteredPostponeCount(): number {
		return this.registeredPostponeCount;
	}

	/** Session undo depth for 推进 / 推迟 / 归档 (0–3). */
	getProgressUndoCount(): number {
		return this.progressUndoStack.length;
	}

	setPriorityUi(value: unknown): void {
		this.priorityUi = clampParagraphPriorityUi(value, this.priorityUi);
	}

	subscribeProjectionScheduleRefresh(onUpdated: () => void): () => void {
		return subscribeIRWorkbenchProjectionRefresh(
			this.app,
			() => {
				void this.refreshSessionQueueProgress().then(onUpdated);
			},
			() => this.session?.topicId,
		);
	}

	getRoamScope(): ParagraphRoamScope {
		return this.roamScope;
	}

	getRoamContextScope(): ParagraphRoamScope {
		return this.roamContextScope;
	}

	getRoamMode(): ParagraphRoamMode {
		return this.roamMode;
	}

	isRoamNavigationActive(): boolean {
		return isParagraphRoamModeActive(this.roamMode);
	}

	/**
	 * Mode switch only — does not jump paragraphs.
	 * Keeps entry contextScope; vault uses excludes only. Seen is per-mode.
	 */
	setRoamMode(mode: ParagraphRoamMode): void {
		const next = normalizeParagraphRoamMode(mode);
		if (this.roamMode === next) {
			return;
		}
		this.roamMode = next;
		if (isParagraphRoamModeActive(next)) {
			this.roamScope = resolveParagraphRoamScopeForMode(
				next,
				this.roamContextScope,
			);
			this.markCurrentRoamSeen();
		}
	}

	/** @deprecated Use {@link setRoamMode}. */
	setRoamNavigationActive(active: boolean): void {
		this.setRoamMode(active ? "context" : "off");
	}

	getRoamHistoryDepth(): number {
		return this.roamHistory.length;
	}

	clearRoamHistory(): void {
		this.roamHistory = [];
		this.roamSeenByMode = {
			context: new Set(),
			vault: new Set(),
		};
	}

	/**
	 * Update entry context (and active scope when roaming).
	 * Prefer open()-time freeze; used when settings supply default excludes.
	 */
	setRoamScope(scope?: Partial<ParagraphRoamScope> | null): void {
		const next = normalizeParagraphRoamScope(scope);
		const prev = this.roamContextScope;
		const changed =
			prev.includeFolders.join("\0") !== next.includeFolders.join("\0") ||
			prev.excludeFolders.join("\0") !== next.excludeFolders.join("\0");
		this.roamContextScope = next;
		if (isParagraphRoamModeActive(this.roamMode)) {
			this.roamScope = resolveParagraphRoamScopeForMode(
				this.roamMode,
				this.roamContextScope,
			);
		} else {
			this.roamScope = next;
		}
		if (changed) {
			this.clearRoamHistory();
		}
	}

	async open(
		input: ParagraphWorkbenchOpenInput,
		options?: { retainRoamHistory?: boolean },
	): Promise<ParagraphWorkbenchSession | null> {
		if (!options?.retainRoamHistory) {
			this.progressUndoStack = [];
			const entryScope = input.roamScope
				? normalizeParagraphRoamScope(input.roamScope)
				: buildParagraphRoamContextScope({
						entryPath: input.sourcePath,
						excludeFolders: this.roamContextScope.excludeFolders,
					});
			const prevContext = this.roamContextScope;
			const contextChanged =
				prevContext.includeFolders.join("\0") !==
					entryScope.includeFolders.join("\0") ||
				prevContext.excludeFolders.join("\0") !==
					entryScope.excludeFolders.join("\0");
			this.roamContextScope = entryScope;
			const requestedMode = input.roamMode
				? normalizeParagraphRoamMode(input.roamMode)
				: input.roamNavigation
					? "context"
					: "off";
			if (contextChanged || !isParagraphRoamModeActive(requestedMode)) {
				if (contextChanged || requestedMode === "off") {
					this.clearRoamHistory();
				}
			}
			this.roamMode = requestedMode;
			if (isParagraphRoamModeActive(requestedMode)) {
				this.roamScope = resolveParagraphRoamScopeForMode(
					requestedMode,
					this.roamContextScope,
				);
			} else {
				this.roamScope = this.roamContextScope;
			}
		} else if (input.roamNavigation || input.roamMode) {
			const requestedMode = input.roamMode
				? normalizeParagraphRoamMode(input.roamMode)
				: "context";
			if (isParagraphRoamModeActive(requestedMode)) {
				this.roamMode = requestedMode;
				this.roamScope = resolveParagraphRoamScopeForMode(
					requestedMode,
					this.roamContextScope,
				);
			}
		}
		const nextSession = await createParagraphWorkbenchSession(this.app, input);
		if (!nextSession) {
			// Keep the current stop (e.g. roamBack to a deleted/empty note).
			return this.session;
		}
		this.session = nextSession;
		// Document affiliation baseline; point binding may override chrome topic.
		this.documentTopicId = this.session.topicId
			? String(this.session.topicId)
			: null;
		this.documentTopicName = this.session.topicName
			? String(this.session.topicName)
			: null;
		this.registeredPointId = null;
		if (this.session.pointId) {
			this.session = {
				...this.session,
				pointId: undefined,
			};
		}
		if (!this.documentTopicId) {
			await this.resolveDocumentTopicAffiliation();
		}
		// Always resolve from segment content (block id / lines) — never trust sticky pointId.
		await this.resolvePointForCurrentSegment();
		await this.syncControlsFromRegisteredPoint();
		await this.refreshSessionQueueProgress();
		if (this.isRoamNavigationActive()) {
			this.markCurrentRoamSeen();
		}
		return this.session;
	}

	/**
	 * Cross-file random jump. Never auto-adds a reading point — user must use
	 *「添加到增量阅读」explicitly. Pushes the current stop onto the back-stack.
	 */
	async roamRandom(options?: {
		excludeDataRoot?: string;
	}): Promise<ParagraphWorkbenchSession | null> {
		if (this.roamInFlight) {
			return this.roamInFlight;
		}
		this.roamInFlight = this.runRoamRandom(options).finally(() => {
			this.roamInFlight = null;
		});
		return this.roamInFlight;
	}

	/**
	 * Restore the most recent roam stop (「上一则」). Does not push current.
	 */
	async roamBack(): Promise<ParagraphWorkbenchSession | null> {
		const { entry, history } = popParagraphRoamHistory(this.roamHistory);
		if (!entry) {
			new Notice(i18n.t("irParagraphWorkbench.roamHistoryEmpty"), 2500);
			return this.session;
		}
		this.roamHistory = history;
		if (!isParagraphRoamModeActive(this.roamMode)) {
			this.roamMode = "context";
			this.roamScope = resolveParagraphRoamScopeForMode(
				"context",
				this.roamContextScope,
			);
		}
		const scope = normalizeParagraphRoamScope(this.roamScope);
		const before = this.session;
		const opened = await this.open(
			{
				...buildParagraphRoamOpenInput(entry, scope),
				roamMode: this.roamMode,
			},
			{
				retainRoamHistory: true,
			},
		);
		// open() keeps the prior session when the target note is missing/empty.
		if (!opened || opened === before) {
			this.roamHistory = pushParagraphRoamHistory(this.roamHistory, entry);
			new Notice(i18n.t("irParagraphWorkbench.roamOpenFailed"), 3000);
			return this.session;
		}
		return opened;
	}

	private captureCurrentRoamHistoryEntry(): ParagraphRoamHistoryEntry | null {
		if (!this.session || this.session.sourceType !== "markdown") {
			return null;
		}
		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			return null;
		}
		return {
			sourcePath,
			segmentIndex: Math.max(0, Math.floor(this.session.currentIndex) || 0),
		};
	}

	private getActiveRoamSeenKeys(): Set<string> {
		if (this.roamMode === "vault") {
			return this.roamSeenByMode.vault;
		}
		return this.roamSeenByMode.context;
	}

	private setActiveRoamSeenKeys(next: Set<string>): void {
		if (this.roamMode === "vault") {
			this.roamSeenByMode.vault = next;
			return;
		}
		this.roamSeenByMode.context = next;
	}

	private markCurrentRoamSeen(): void {
		if (!isParagraphRoamModeActive(this.roamMode)) {
			return;
		}
		this.setActiveRoamSeenKeys(
			addParagraphRoamSeenKey(
				this.getActiveRoamSeenKeys(),
				this.captureCurrentRoamHistoryEntry(),
			),
		);
	}

	private async runRoamRandom(options?: {
		excludeDataRoot?: string;
	}): Promise<ParagraphWorkbenchSession | null> {
		if (!isParagraphRoamModeActive(this.roamMode)) {
			this.roamMode = "context";
			this.roamScope = resolveParagraphRoamScopeForMode(
				"context",
				this.roamContextScope,
			);
		}
		const scope = normalizeParagraphRoamScope(this.roamScope);
		const leaving = this.captureCurrentRoamHistoryEntry();
		// Segment-level seen excludes the current stop; do not drop the whole note
		// (same-file other paragraphs and single-file scopes must remain reachable).
		const pickOptions = {
			scope,
			excludeDataRoot: options?.excludeDataRoot,
		};
		let seenKeys = this.getActiveRoamSeenKeys();
		let excludeKeys = listParagraphRoamSeenExcludeKeys(
			seenKeys,
			leaving ? [leaving] : null,
		);
		let pick = await pickRandomParagraphRoam(this.app, {
			...pickOptions,
			excludeKeys,
		});
		// Soft cycle only when other session stops can be cleared (not a 1-paragraph vault).
		if (!pick) {
			const keepers = leaving ? [leaving] : null;
			const resetSeen = softResetParagraphRoamSeen(keepers);
			if (seenKeys.size > resetSeen.size) {
				this.setActiveRoamSeenKeys(resetSeen);
				seenKeys = resetSeen;
				excludeKeys = listParagraphRoamSeenExcludeKeys(seenKeys);
				new Notice(i18n.t("irParagraphWorkbench.roamCycleRestart"), 2500);
				pick = await pickRandomParagraphRoam(this.app, {
					...pickOptions,
					excludeKeys,
				});
			}
		}
		if (!pick) {
			const emptyKey =
				this.roamMode === "vault"
					? "irParagraphWorkbench.roamEmptyVault"
					: "irParagraphWorkbench.roamEmptyContext";
			new Notice(i18n.t(emptyKey), 3500);
			return this.session;
		}
		const before = this.session;
		const opened = await this.open(
			{
				...buildParagraphRoamOpenInput(pick, scope),
				roamMode: this.roamMode,
			},
			{
				retainRoamHistory: true,
			},
		);
		if (!opened || opened === before) {
			new Notice(i18n.t("irParagraphWorkbench.roamOpenFailed"), 3000);
			return this.session;
		}
		if (leaving) {
			this.roamHistory = pushParagraphRoamHistory(this.roamHistory, leaving);
			this.setActiveRoamSeenKeys(
				addParagraphRoamSeenKey(this.getActiveRoamSeenKeys(), leaving),
			);
		}
		return opened;
	}

	/**
	 * Header 「上一则 / 下一则」.
	 * In roam navigation: next = random (push history), prev = history pop.
	 * Otherwise: in-file sequential segments.
	 */
	async navigateRelative(
		direction: -1 | 1,
		roamOptions?: { excludeDataRoot?: string },
	): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session) {
			return null;
		}
		if (this.isRoamNavigationActive()) {
			if (direction < 0) {
				return this.roamBack();
			}
			return this.roamRandom(roamOptions);
		}
		return this.navigateSequential(direction);
	}

	/** In-file sequential only (used by IR 「推进下一段」). */
	private async navigateSequential(
		direction: -1 | 1,
	): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session) {
			return null;
		}
		const next = await navigateParagraphWorkbenchSession(
			this.app,
			this.session,
			direction,
		);
		if (!next) {
			new Notice(
				direction > 0
					? i18n.t("irParagraphWorkbench.noNextSegment")
					: i18n.t("irParagraphWorkbench.noPrevSegment"),
				2500,
			);
			return this.session;
		}
		this.session = {
			...next,
			pointId: undefined,
		};
		this.registeredPointId = null;
		await this.resolvePointForCurrentSegment();
		await this.syncControlsFromRegisteredPoint();
		await this.refreshSessionQueueProgress();
		return this.session;
	}

	/**
	 * IR study advance: apply materials-list「正常」schedule for the bound point,
	 * mark today completed, then move to the next sequential segment.
	 * Unbound paragraphs must use navigate (「下一则」), not this.
	 */
	async pushNextSegment(): Promise<ParagraphWorkbenchSession | null> {
		if (!this.registeredPointId || !this.session?.topicId) {
			new Notice(
				i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
				3000,
			);
			return this.session;
		}
		const ok = await this.applyScheduleMenuAction("normal", {
			recordUndo: true,
			advanceAfter: true,
			undoKind: "push_next",
		});
		if (!ok) {
			return this.session;
		}
		return this.session;
	}

	getCurrentSegmentText(): string {
		return getCurrentWorkbenchSegment(this.session)?.text ?? "";
	}

	getSelectedTextFromWorkbench(
		rootEl: HTMLElement | null,
		viewportEl?: HTMLElement | null,
	): string {
		const selection = window.getSelection();
		if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
			return "";
		}

		const range = selection.getRangeAt(0);
		const containers = [viewportEl, rootEl].filter(Boolean) as HTMLElement[];
		const isInsideWorkbench = containers.some((container) => {
			if (container.contains(range.commonAncestorContainer)) {
				return true;
			}
			const anchorNode = selection.anchorNode;
			const focusNode = selection.focusNode;
			return Boolean(
				(anchorNode && container.contains(anchorNode)) ||
					(focusNode && container.contains(focusNode)),
			);
		});
		if (!isInsideWorkbench) {
			return "";
		}

		return String(selection.toString() || "")
			.replace(/\r\n?/g, "\n")
			.trim();
	}

	/**
	 * Bind the current source document to an IR topic (document-level affiliation).
	 * Does not create a reading point for the current paragraph.
	 */
	async openSelectDocumentTopic(
		mouseEvent?: MouseEvent,
		onSessionUpdated?: () => void,
	): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session) {
			new Notice(i18n.t("irServiceNotices.workbench.openContentFirst"), 3000);
			return this.session;
		}

		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			new Notice(i18n.t("irServiceNotices.workbench.sourcePathUnknown"), 3500);
			return this.session;
		}

		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			const decks = Object.values(await storage.getAllDecks())
				.filter((deck) => !deck.archivedAt)
				.sort((left, right) => left.name.localeCompare(right.name));

			const notifyUpdated = () => {
				onSessionUpdated?.();
			};

			const bindAndNotify = async (deckId: string, deckName: string) => {
				await this.bindDocumentToTopic(deckId, deckName);
				notifyUpdated();
			};

			if (decks.length === 0) {
				openCreateIRTopicModal({
					app: this.app,
					onCreated: async (deck) => {
						await bindAndNotify(deck.id, deck.name);
					},
				});
				return this.session;
			}

			const menu = new Menu();
			for (const deck of decks) {
				menu.addItem((item) => {
					item
						.setTitle(deck.name)
						.setChecked(deck.id === this.session?.topicId)
						.onClick(() => {
							void bindAndNotify(deck.id, deck.name);
						});
				});
			}
			menu.addSeparator();
			menu.addItem((item) => {
				item
					.setTitle(i18n.t("irModals.paragraphAddToTopic.newTopic"))
					.onClick(() => {
						openCreateIRTopicModal({
							app: this.app,
							onCreated: async (deck) => {
								await bindAndNotify(deck.id, deck.name);
							},
						});
					});
			});

			if (mouseEvent) {
				menu.showAtMouseEvent(mouseEvent);
			} else {
				menu.showAtPosition({ x: 12, y: 12 });
			}
		} catch (error) {
			logger.error(
				"[ParagraphWorkbenchService] openSelectDocumentTopic failed:",
				error,
			);
			new Notice(
				i18n.t("irServiceNotices.workbench.openDeckSelectFailed"),
				3000,
			);
		}

		return this.session;
	}

	/**
	 * Sync detached editor content back into the source markdown segment range.
	 */
	async syncCurrentSegmentTextToSource(
		nextText: string,
	): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session || this.session.sourceType !== "markdown") {
			return this.session;
		}
		const segment = getCurrentWorkbenchSegment(this.session);
		if (!segment) {
			return this.session;
		}
		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			return this.session;
		}

		const normalizedNext = String(nextText ?? "").replace(/\r\n?/g, "\n");
		if (normalizedNext === String(segment.text || "").replace(/\r\n?/g, "\n")) {
			return this.session;
		}

		try {
			const write = await writeSegmentTextToSourceFile(
				this.app,
				sourcePath,
				segment,
				normalizedNext,
			);
			const segments = this.session.segments.slice();
			const index = this.session.currentIndex;
			if (index >= 0 && index < segments.length) {
				segments[index] = applySegmentWriteResultToSegment(
					segment,
					write,
					{
						obsidianBlockId:
							extractObsidianBlockIdFromSegment({
								...segment,
								text: write.text,
							}) || segment.metadata?.obsidianBlockId,
					},
				);
			}
			this.session = {
				...this.session,
				segments,
			};
			return this.session;
		} catch (error) {
			logger.error(
				"[ParagraphWorkbenchService] syncCurrentSegmentTextToSource failed:",
				error,
			);
			new Notice(i18n.t("irParagraphWorkbench.addToTopicFailed"), 3000);
			return this.session;
		}
	}

	/**
	 * Prepare the current content block for AddReadingTargetModal:
	 * flush editor→source if needed, ensure Obsidian block id on markdown source,
	 * then return embed/link draft.
	 */
	async prepareCurrentBlockReadingTarget(options?: {
		editorText?: string | null;
	}): Promise<ParagraphWorkbenchReadingTargetDraft | null> {
		if (!this.session) {
			new Notice(i18n.t("irServiceNotices.workbench.openContentFirst"), 3000);
			return null;
		}

		const segment = getCurrentWorkbenchSegment(this.session);
		if (!segment) {
			new Notice(i18n.t("irServiceNotices.workbench.noParagraph"), 3000);
			return null;
		}

		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			new Notice(i18n.t("irServiceNotices.workbench.sourcePathUnknown"), 3500);
			return null;
		}

		try {
			if (
				this.session.sourceType === "markdown" &&
				typeof options?.editorText === "string"
			) {
				await this.syncCurrentSegmentTextToSource(options.editorText);
			}

			const currentSegment =
				getCurrentWorkbenchSegment(this.session) || segment;
			const draft = deriveSegmentTitleDraft(currentSegment);
			const title = draft.title;
			const deckId = String(this.session.topicId || "").trim() || undefined;

			if (this.session.sourceType === "canvas") {
				const nodeId =
					readString(currentSegment.metadata?.canvasNodeId) ||
					readString(currentSegment.id);
				if (!nodeId) {
					new Notice(
						i18n.t("irServiceNotices.workbench.noParagraph"),
						3000,
					);
					return null;
				}
				const link = buildCanvasNodeEmbedWikiLink(sourcePath, nodeId, title);
				const text = String(currentSegment.text || "").trim();
				return {
					link,
					title,
					deckId,
					canvasTextCandidates: text ? [text] : undefined,
				};
			}

			if (this.session.sourceType === "epub") {
				const cfi =
					readString(currentSegment.metadata?.cfiRange) ||
					readString(currentSegment.sourceLink);
				if (!cfi) {
					new Notice(
						i18n.t("irServiceNotices.workbench.epubParagraphLocationFailed"),
						3500,
					);
					return null;
				}
				const params = new URLSearchParams();
				params.set("file", sourcePath);
				params.set("cfi", cfi);
				const chapterHref = readString(currentSegment.metadata?.chapterHref);
				if (chapterHref) {
					params.set("href", chapterHref);
				}
				const link = `[${title}](obsidian://weave-epub-reader?${params.toString()})`;
				return { link, title, deckId };
			}

			const { blockId: obsidianBlockId, anchorLineIndex } =
				await ensureSegmentBlockIdInSourceFile(
					this.app,
					sourcePath,
					currentSegment,
				);

			const rangeSegment = getCurrentWorkbenchSegment(this.session) || currentSegment;
			const startLine =
				typeof rangeSegment.metadata?.startLine === "number"
					? Number(rangeSegment.metadata.startLine)
					: anchorLineIndex;
			const rangeForRead = {
				...rangeSegment,
				metadata: {
					...(rangeSegment.metadata || {}),
					startLine,
					endLine: anchorLineIndex,
					obsidianBlockId,
				},
			};
			const syncedText = await readSegmentTextFromSourceFile(
				this.app,
				sourcePath,
				rangeForRead,
			);
			const segments = this.session.segments.slice();
			const index = this.session.currentIndex;
			if (index >= 0 && index < segments.length) {
				segments[index] = {
					...rangeForRead,
					id: obsidianBlockId,
					text: syncedText,
					sourceLink: `${sourcePath}#^${obsidianBlockId}`,
				};
				this.session = {
					...this.session,
					segments,
				};
			}

			const refreshed = getCurrentWorkbenchSegment(this.session);
			const link = buildObsidianEmbedBlockWikiLink(sourcePath, obsidianBlockId);
			return {
				link,
				title: deriveSegmentTitleDraft(refreshed || currentSegment).title,
				deckId,
			};
		} catch (error) {
			logger.error(
				"[ParagraphWorkbenchService] prepareCurrentBlockReadingTarget failed:",
				error,
			);
			new Notice(i18n.t("irParagraphWorkbench.addToTopicFailed"), 3000);
			return null;
		}
	}

	/** Refresh queue/point state after AddReadingTargetModal succeeds. */
	async refreshAfterReadingTargetAdded(): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session) {
			return null;
		}
		await this.refreshSessionQueueProgress();
		await this.resolvePointForCurrentSegment();
		await this.syncControlsFromRegisteredPoint();
		return this.session;
	}

	async bindDocumentToTopic(
		deckId: string,
		deckName?: string,
	): Promise<ParagraphWorkbenchSession | null> {
		if (!this.session) {
			return null;
		}

		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			new Notice(i18n.t("irServiceNotices.workbench.sourcePathUnknown"), 3500);
			return this.session;
		}

		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const deck = await storage.getDeckById(deckId);
		if (!deck || deck.archivedAt) {
			new Notice(i18n.t("irNotices.deckNotFoundOrArchived"), 3000);
			return this.session;
		}

		const previousTopicId = String(this.session.topicId || "").trim();
		await this.attachDocumentToDeck(storage, deckId, sourcePath);
		if (previousTopicId && previousTopicId !== deckId) {
			await this.detachDocumentFromDeckIfUnused(
				storage,
				previousTopicId,
				sourcePath,
			);
		}

		this.applyDocumentTopicToSession(deck.id, deckName || deck.name);
		await this.refreshSessionQueueProgress();
		await this.resolvePointForCurrentSegment();
		await this.syncControlsFromRegisteredPoint();
		new Notice(
			i18n.t("irServiceNotices.workbench.documentTopicBound", {
				deckName: deck.name,
			}),
			2500,
		);
		return this.session;
	}

	async addCurrentSegmentToTopic(
		deckId: string,
		rawTitle: string,
	): Promise<void> {
		if (!this.session) {
			throw new Error("paragraph-workbench-session-missing");
		}

		const segment = getCurrentWorkbenchSegment(this.session);
		if (!segment) {
			throw new Error("paragraph-workbench-segment-missing");
		}

		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			throw new Error("paragraph-workbench-invalid-source-path");
		}

		const title = cleanParagraphBlockTitle(rawTitle);
		if (!title) {
			new Notice(i18n.t("irNotices.enterReadingPointTitle"), 3000);
			throw new Error("paragraph-workbench-title-empty");
		}

		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const deck = await storage.getDeckById(deckId);
		if (!deck || deck.archivedAt) {
			new Notice(i18n.t("irNotices.deckNotFoundOrArchived"), 3000);
			throw new Error("paragraph-workbench-deck-missing");
		}

		if (this.session.sourceType === "canvas") {
			await this.addCanvasSegmentToTopic(
				storage,
				deckId,
				deck.name,
				sourcePath,
				segment,
				title,
			);
			return;
		}
		if (this.session.sourceType === "epub") {
			await this.addEpubSegmentToTopic(
				deckId,
				deck.name,
				sourcePath,
				segment,
				title,
			);
			return;
		}

		const startLine =
			typeof segment.metadata?.startLine === "number"
				? Number(segment.metadata.startLine)
				: 0;
		const endLine =
			typeof segment.metadata?.endLine === "number"
				? Number(segment.metadata.endLine)
				: startLine;

		let obsidianBlockId = extractObsidianBlockIdFromSegment(segment);
		const existingBlocks = await storage.getBlocksByFile(sourcePath);
		const duplicate = findDuplicateBlockForSegment(
			existingBlocks,
			segment,
			obsidianBlockId,
		);
		if (duplicate) {
			await storage.addBlocksToDeck(deckId, [duplicate.id]);
			this.applyTopicToSession(deckId, deck.name, duplicate.id);
			await this.syncControlsFromRegisteredPoint();
			await this.refreshSessionQueueProgress();
			new Notice(
				i18n.t("irServiceNotices.workbench.paragraphAlreadyInDeck", {
					deckName: deck.name,
				}),
				3000,
			);
			await recomputeAndBroadcastIRData(this.app, "import_materials", {
				deckIds: [deckId],
			});
			return;
		}

		const ensured = await ensureSegmentBlockIdInSourceFile(
			this.app,
			sourcePath,
			segment,
		);
		obsidianBlockId = ensured.blockId;
		await this.reloadCurrentSessionSegments();

		const blockRefLink = buildObsidianEmbedBlockWikiLink(
			sourcePath,
			obsidianBlockId,
		);
		const blockId = generateIRBlockId();
		const headingPath = title ? [title] : [];
		const block = createDefaultIRBlock(
			blockId,
			sourcePath,
			headingPath,
			0,
			startLine,
		);
		block.endLine = endLine;
		block.headingText = title;
		block.contentPreview = String(segment.text || "")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, 160);
		block.deckPath = deckId;
		block.notes = blockRefLink;
		block.priority = this.mapPriorityUiToLegacyPriority(this.priorityUi);
		block.priorityUi = this.priorityUi;
		block.priorityEff = this.priorityUi;

		await storage.saveBlock(block, { skipScheduleCacheInvalidate: true });
		await this.attachBlockToDeck(storage, deckId, sourcePath, block.id);

		this.applyTopicToSession(deckId, deck.name, block.id);
		await this.syncControlsFromRegisteredPoint();
		await this.refreshSessionQueueProgress();
		await recomputeAndBroadcastIRData(this.app, "import_materials", {
			deckIds: [deckId],
		});
		new Notice(
			i18n.t("irServiceNotices.workbench.addedToDeck", { deckName: deck.name }),
			2500,
		);
	}

	async createMemoryCardFromSelection(selectedText: string): Promise<boolean> {
		if (!this.session) {
			new Notice(i18n.t("irServiceNotices.workbench.openContentFirst"), 3000);
			return false;
		}

		const normalizedSelection = String(selectedText || "")
			.replace(/\r\n?/g, "\n")
			.trim();
		if (!normalizedSelection) {
			new Notice(i18n.t("irServiceNotices.workbench.selectExcerptFirst"), 3000);
			return false;
		}

		if (!isWeaveMemoryHostAvailable(this.app)) {
			new Notice(
				i18n.t("irServiceNotices.workbench.weaveMainPluginRequired"),
				4000,
			);
			return false;
		}

		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			new Notice(i18n.t("irServiceNotices.workbench.sourcePathUnknown"), 3500);
			return false;
		}

		const segment = getCurrentWorkbenchSegment(this.session);
		if (!segment) {
			new Notice(
				i18n.t("irServiceNotices.workbench.paragraphUnavailable"),
				3000,
			);
			return false;
		}

		try {
			let obsidianBlockId = extractObsidianBlockIdFromSegment(segment);
			if (!obsidianBlockId && this.session.sourceType === "markdown") {
				const ensured = await ensureSegmentBlockIdInSourceFile(
					this.app,
					sourcePath,
					segment,
				);
				obsidianBlockId = ensured.blockId;
				await this.reloadCurrentSessionSegments();
			}

			const host = resolveWeaveMemoryHost(this.app);
			if (!host) {
				new Notice(
					i18n.t("irServiceNotices.workbench.weaveMainPluginRequired"),
					4000,
				);
				return false;
			}
			const cardMetadata: { sourceFile: string; sourceBlock?: string } = {
				sourceFile: sourcePath,
			};
			const formattedBlockId = formatObsidianBlockId(obsidianBlockId || "");
			if (formattedBlockId) {
				cardMetadata.sourceBlock = formattedBlockId;
			}

			await host.openCreateCardModal({
				initialContent: normalizedSelection,
				cardMetadata,
				onSuccess: () => {
					void (async () => {
						if (this.registeredPointId) {
							await this.incrementExtractStat(this.registeredPointId);
						}
						new Notice(
							i18n.t("irServiceNotices.workbench.memoryCardCreated"),
							2500,
						);
					})();
				},
			});

			return true;
		} catch (error) {
			logger.error(
				"[ParagraphWorkbenchService] createMemoryCardFromSelection failed:",
				error,
			);
			new Notice(
				i18n.t("irServiceNotices.workbench.createMemoryCardFailed"),
				3000,
			);
			return false;
		}
	}

	/**
	 * Calendar-aligned postpone (2 days, with manual postpone count limit).
	 * Prefer {@link applyScheduleMenuAction} from the schedule panel.
	 */
	async applyPostpone(
		_noticeSuccess: string,
		_noticeFailed: string,
	): Promise<boolean> {
		return this.applyScheduleMenuAction("postpone");
	}

	/** Preview intensive / normal / slow / postpone — same formulas as materials list. */
	async previewScheduleMenu(): Promise<ParagraphWorkbenchSchedulePreview | null> {
		const blockV4 = await this.loadRegisteredBlockV4();
		if (!blockV4) {
			return null;
		}
		return previewParagraphScheduleMenu(this.app, blockV4);
	}

	async applyPriority(notice: string): Promise<boolean> {
		if (!this.registeredPointId || !this.session?.topicId) {
			new Notice(
				i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
				3000,
			);
			return false;
		}
		try {
			const blockV4 = await this.loadRegisteredBlockV4();
			if (!blockV4) {
				new Notice(
					i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
					3000,
				);
				return false;
			}
			const scheduler = new IRV4SchedulerService(this.app);
			await scheduler.initialize();
			const result = await scheduler.updatePriorityWithPreviewV4(
				blockV4,
				this.priorityUi,
				"paragraph_workbench",
				this.session.topicId,
			);
			const nextRepMs = Number(result.block.nextRepDate || blockV4.nextRepDate || 0);
			const priorityDateKeys =
				Number.isFinite(nextRepMs) && nextRepMs > 0
					? [dateToLocalDateKey(new Date(nextRepMs))]
					: undefined;
			// Same write path as calendar; broadcast so the materials list
			// re-reads priorityUi from the workspace snapshot.
			broadcastPriorityChangeUpdate(this.app, {
				deckIds: [this.session.topicId],
				priorityDateKeys,
			});
			new Notice(notice);
			return true;
		} catch (error) {
			logger.warn("[ParagraphWorkbenchService] applyPriority failed:", error);
			new Notice(i18n.t("irSidebar.notices.prioritySetFailed"), 3000);
			return false;
		}
	}

	/**
	 * Apply calendar materials-list schedule action (强化 / 正常 / 放缓 / 推迟).
	 * Uses the same L0 persist path as the sidebar scheduling menu.
	 * Postpone (and explicit progress options) can record undo and advance.
	 */
	async applyScheduleMenuAction(
		action: IRScheduleMenuAction,
		options?: {
			recordUndo?: boolean;
			advanceAfter?: boolean;
			undoKind?: ParagraphWorkbenchProgressUndoKind;
		},
	): Promise<boolean> {
		if (!this.registeredPointId || !this.session?.topicId) {
			new Notice(
				i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
				3000,
			);
			return false;
		}
		const isPostpone = action === "postpone";
		// 调度面板（强化/正常/放缓/推迟）与推进同属「结束当前项」：默认记撤销并切下一段。
		const recordUndo = options?.recordUndo !== false;
		const advanceAfter = options?.advanceAfter !== false;
		const undoKind: ParagraphWorkbenchProgressUndoKind =
			options?.undoKind || (isPostpone ? "postpone" : "push_next");
		try {
			const before = await this.loadRegisteredBlockV4();
			if (!before) {
				new Notice(
					i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
					3000,
				);
				return false;
			}
			const anchor = recordUndo ? this.captureUndoAnchor(before.id) : null;
			if (isPostpone && !canPostponeBlock(before)) {
				new Notice(
					i18n.t("irSidebar.scheduling.postponeLimitReached", {
						max: POSTPONE_MAX_COUNT,
					}),
				);
				return false;
			}

			const previewInput = buildScheduleModePreviewInput(
				this.app,
				before,
				1,
				Date.now(),
			);
			const after = computeScheduleMenuActionBlock(
				before,
				action,
				previewInput,
			);
			await persistScheduleMenuActionL0(this.app, before, after);
			await recordScheduleMenuActionInteraction(this.app, after.id);

			this.registeredNextRepDate = Number(after.nextRepDate || 0) || 0;
			this.registeredPostponeCount = getManualPostponeCount(after);

			const previousKey =
				Number(before.nextRepDate || 0) > 0
					? dateToLocalDateKey(new Date(before.nextRepDate))
					: undefined;
			const nextKey =
				Number(after.nextRepDate || 0) > 0
					? dateToLocalDateKey(new Date(after.nextRepDate))
					: undefined;
			const completionDateKey = getLocalTodayDateKey();
			await refreshIRAfterWorkbenchScheduleMutation(
				this.app,
				isPostpone ? "postpone_block" : "schedule_menu",
				{
					deckIds: [this.session.topicId],
					extraPriorityDateKeys: [previousKey, nextKey].filter(
						(key): key is string => Boolean(key),
					),
					// Same as calendar materials menu: schedule action = done for today.
					markCompletedItemId: after.id,
					completionDateKey,
				},
			);

			if (recordUndo && anchor) {
				this.pushProgressUndo({
					kind: undoKind,
					beforeBlock: cloneIRBlockV4(before),
					afterBlock: cloneIRBlockV4(after),
					anchor,
					completionDateKey,
				});
			}

			if (isPostpone) {
				new Notice(
					i18n.t("irSidebar.scheduling.postponed", {
						date: new Date(after.nextRepDate).toLocaleDateString(),
					}),
				);
			} else if (options?.undoKind !== "push_next") {
				// 推进下一段自带切段反馈；调度面板选项仍提示已应用的模式。
				new Notice(
					i18n.t("irSidebar.scheduling.modeApplied", {
						mode: i18n.t(`irSidebar.scheduling.${action}`),
						days: Math.max(1, Math.round(after.intervalDays || 1)),
					}),
				);
			}

			if (advanceAfter) {
				await this.navigateSequential(1);
			}
			return true;
		} catch (error) {
			logger.warn(
				"[ParagraphWorkbenchService] applyScheduleMenuAction failed:",
				error,
			);
			new Notice(i18n.t("irParagraphWorkbench.scheduleFailed"), 3000);
			return false;
		}
	}

	async archive(noticeSuccess: string, noticeFailed: string): Promise<boolean> {
		if (!this.registeredPointId) {
			new Notice(
				i18n.t("irServiceNotices.workbench.addParagraphToDeckFirst"),
				3000,
			);
			return false;
		}
		try {
			const blockV4 = await this.loadRegisteredBlockV4();
			if (!blockV4) {
				new Notice(noticeFailed);
				return false;
			}
			const anchor = this.captureUndoAnchor(blockV4.id);
			const scheduler = new IRV4SchedulerService(this.app);
			await scheduler.initialize();
			const archived = await scheduler.archiveBlockWithPreviewV4(
				blockV4,
				this.session?.topicId || "",
			);
			const completionDateKey = getLocalTodayDateKey();
			if (this.session?.topicId) {
				await refreshIRAfterWorkbenchScheduleMutation(
					this.app,
					"archive_block",
					{
						deckIds: [this.session.topicId],
						// Match calendar archive: show as completed in today's materials list.
						markCompletedItemId: blockV4.id,
						completionDateKey,
					},
				);
			}
			this.pushProgressUndo({
				kind: "archive",
				beforeBlock: cloneIRBlockV4(blockV4),
				afterBlock: cloneIRBlockV4(archived.block),
				anchor,
				completionDateKey,
			});
			this.clearRegisteredPointBinding();
			await this.refreshSessionQueueProgress();
			new Notice(noticeSuccess);
			await this.navigateSequential(1);
			return true;
		} catch (error) {
			logger.warn("[ParagraphWorkbenchService] archive failed:", error);
			new Notice(noticeFailed);
			return false;
		}
	}

	/**
	 * Undo the last 推进 / 推迟 / 归档: restore schedule snapshot and jump back.
	 */
	async undoLastProgressAction(): Promise<boolean> {
		const popped = popProgressUndoEntry(this.progressUndoStack);
		this.progressUndoStack = popped.stack;
		const entry = popped.entry;
		if (!entry) {
			new Notice(i18n.t("irParagraphWorkbench.undoEmpty"), 2500);
			return false;
		}
		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			const adapter = new IRStorageAdapterV4(this.app, storage);
			await adapter.initialize();
			const current =
				(await adapter.getBlockV4(entry.beforeBlock.id)) || entry.afterBlock;
			await persistBlockScheduleState(
				this.app,
				current,
				entry.beforeBlock,
				{ skipInvalidate: true },
			);
			if (entry.completionDateKey) {
				await storage.removeCalendarCompletion(
					entry.beforeBlock.id,
					entry.completionDateKey,
				);
			}
			const previousKey =
				Number(entry.afterBlock.nextRepDate || 0) > 0
					? dateToLocalDateKey(new Date(entry.afterBlock.nextRepDate))
					: undefined;
			const nextKey =
				Number(entry.beforeBlock.nextRepDate || 0) > 0
					? dateToLocalDateKey(new Date(entry.beforeBlock.nextRepDate))
					: undefined;
			await refreshIRAfterWorkbenchScheduleMutation(
				this.app,
				"schedule_menu",
				{
					deckIds: entry.anchor.topicId
						? [entry.anchor.topicId]
						: undefined,
					extraPriorityDateKeys: [previousKey, nextKey].filter(
						(key): key is string => Boolean(key),
					),
				},
			);
			const restored = await this.jumpToUndoAnchor(entry.anchor);
			if (!restored) {
				new Notice(i18n.t("irParagraphWorkbench.undoFailed"), 3000);
				return false;
			}
			new Notice(i18n.t("irParagraphWorkbench.undoDone"), 2500);
			return true;
		} catch (error) {
			logger.warn("[ParagraphWorkbenchService] undoLastProgressAction failed:", error);
			new Notice(i18n.t("irParagraphWorkbench.undoFailed"), 3000);
			return false;
		}
	}

	private captureUndoAnchor(pointId: string): ParagraphWorkbenchUndoAnchor {
		if (!this.session) {
			throw new Error("workbench-session-missing");
		}
		return {
			sourceType: this.session.sourceType,
			sourcePath: this.session.sourcePath,
			segmentIndex: this.session.currentIndex,
			topicId: this.session.topicId,
			pointId,
		};
	}

	private pushProgressUndo(entry: ParagraphWorkbenchProgressUndoEntry): void {
		this.progressUndoStack = pushProgressUndoEntry(
			this.progressUndoStack,
			entry,
		);
	}

	private async jumpToUndoAnchor(
		anchor: ParagraphWorkbenchUndoAnchor,
	): Promise<ParagraphWorkbenchSession | null> {
		const next = await createParagraphWorkbenchSession(this.app, {
			sourceType: anchor.sourceType,
			sourcePath: anchor.sourcePath,
			segmentIndex: anchor.segmentIndex,
			topicId: anchor.topicId,
			pointId: anchor.pointId,
		});
		if (!next) {
			return null;
		}
		this.session = {
			...next,
			pointId: anchor.pointId,
			topicId: anchor.topicId || next.topicId,
		};
		this.registeredPointId = anchor.pointId;
		if (anchor.topicId) {
			this.documentTopicId = anchor.topicId;
		}
		await this.syncControlsFromRegisteredPoint();
		await this.refreshSessionQueueProgress();
		return this.session;
	}

	private async addCanvasSegmentToTopic(
		storage: IRStorageService,
		deckId: string,
		deckName: string,
		sourcePath: string,
		segment: NonNullable<ReturnType<typeof getCurrentWorkbenchSegment>>,
		title: string,
	): Promise<void> {
		const nodeId =
			readString(segment.metadata?.canvasNodeId) || readString(segment.id);
		if (!nodeId) {
			throw new Error("paragraph-workbench-canvas-node-missing");
		}

		const existingBlocks = await storage.getBlocksByFile(sourcePath);
		const duplicate = existingBlocks.find((block) =>
			block.notes?.includes(`node=${encodeURIComponent(nodeId)}`),
		);
		if (duplicate) {
			await storage.addBlocksToDeck(deckId, [duplicate.id]);
			this.applyTopicToSession(deckId, deckName, duplicate.id);
			await this.refreshSessionQueueProgress();
			new Notice(
				i18n.t("irServiceNotices.workbench.canvasNodeAlreadyInDeck", {
					deckName,
				}),
				3000,
			);
			await recomputeAndBroadcastIRData(this.app, "import_materials", {
				deckIds: [deckId],
			});
			return;
		}

		const blockRefLink = buildCanvasNodeEmbedWikiLink(
			sourcePath,
			nodeId,
			title,
		);
		const blockId = generateIRBlockId();
		const block = createDefaultIRBlock(blockId, sourcePath, [title], 0, 0);
		block.headingText = title;
		block.contentPreview = String(segment.text || "")
			.replace(/\s+/g, " ")
			.trim()
			.slice(0, 160);
		block.deckPath = deckId;
		block.notes = blockRefLink;
		block.priority = this.mapPriorityUiToLegacyPriority(this.priorityUi);
		block.priorityUi = this.priorityUi;
		block.priorityEff = this.priorityUi;
		// notes 含 ?node=；saveBlock → syncLegacyBlock 一次写出 canvas-node locator。
		await storage.saveBlock(block, { skipScheduleCacheInvalidate: true });
		await this.attachBlockToDeck(storage, deckId, sourcePath, block.id);

		this.applyTopicToSession(deckId, deckName, block.id);
		await this.refreshSessionQueueProgress();
		await recomputeAndBroadcastIRData(this.app, "import_materials", {
			deckIds: [deckId],
		});
		new Notice(
			i18n.t("irServiceNotices.workbench.addedToDeck", { deckName }),
			2500,
		);
	}

	private async addEpubSegmentToTopic(
		deckId: string,
		deckName: string,
		sourcePath: string,
		segment: NonNullable<ReturnType<typeof getCurrentWorkbenchSegment>>,
		title: string,
	): Promise<void> {
		const cfi =
			readString(segment.metadata?.cfiRange) || readString(segment.sourceLink);
		const chapterHref = readString(segment.metadata?.chapterHref);
		if (!cfi && !chapterHref) {
			new Notice(
				i18n.t("irServiceNotices.workbench.epubParagraphLocationFailed"),
				3500,
			);
			throw new Error("paragraph-workbench-epub-locator-missing");
		}

		const epubService = new IREpubBookmarkTaskService(this.app);
		await epubService.initialize();
		const existing = await epubService.getTasksByEpub(sourcePath);
		const duplicate = existing.find((task) => {
			if (cfi && task.resumeCfi === cfi) {
				return true;
			}
			return Boolean(
				chapterHref && task.tocHref === chapterHref && task.title === title,
			);
		});
		if (duplicate) {
			await new IRStorageService(this.app).addBlocksToDeck(deckId, [
				duplicate.id,
			]);
			this.applyTopicToSession(deckId, deckName, duplicate.id);
			await this.refreshSessionQueueProgress();
			new Notice(
				i18n.t("irServiceNotices.workbench.epubParagraphAlreadyInDeck", {
					deckName,
				}),
				3000,
			);
			await recomputeAndBroadcastIRData(this.app, "import_materials", {
				deckIds: [deckId],
			});
			return;
		}

		const pointWriteService = new IRPointWriteService(this.app);
		const created = await pointWriteService.createEpubPoint({
			deckId,
			epubFilePath: sourcePath,
			title,
			tocHref: chapterHref || sourcePath,
			tocLevel: 1,
			priorityUi: this.priorityUi,
		});
		if (cfi) {
			await epubService.setResumePoint(created.id, cfi);
		}

		const storage = new IRStorageService(this.app);
		await storage.initialize();
		await this.attachBlockToDeck(storage, deckId, sourcePath, created.id);
		this.applyTopicToSession(deckId, deckName, created.id);
		await this.refreshSessionQueueProgress();
		await recomputeAndBroadcastIRData(this.app, "import_materials", {
			deckIds: [deckId],
		});
		new Notice(
			i18n.t("irServiceNotices.workbench.addedToDeck", { deckName }),
			2500,
		);
	}

	private async attachBlockToDeck(
		storage: IRStorageService,
		deckId: string,
		sourcePath: string,
		blockId: string,
	): Promise<void> {
		const latestDeck = await storage.getDeckById(deckId);
		if (!latestDeck) {
			return;
		}
		const blockIds = new Set(latestDeck.blockIds || []);
		blockIds.add(blockId);
		const sourceFiles = new Set(latestDeck.sourceFiles || []);
		sourceFiles.add(sourcePath);
		latestDeck.blockIds = Array.from(blockIds);
		latestDeck.sourceFiles = Array.from(sourceFiles);
		latestDeck.updatedAt = new Date().toISOString();
		await storage.saveDeck(latestDeck);
	}

	private async reloadCurrentSessionSegments(): Promise<void> {
		if (!this.session) {
			return;
		}
		const reloaded = await reloadParagraphWorkbenchSession(
			this.app,
			this.session,
		);
		if (reloaded) {
			this.session = reloaded;
		}
	}

	private async refreshSessionQueueProgress(): Promise<void> {
		if (!this.session?.topicId) {
			return;
		}
		const progress = await resolveTopicQueueProgress(
			this.app,
			this.session.topicId,
		);
		if (!progress || !this.session) {
			return;
		}
		this.session = {
			...this.session,
			queueDone: progress.queueDone,
			queueTotal: progress.queueTotal,
		};
	}

	private async resolvePointForCurrentSegment(): Promise<void> {
		if (!this.session) {
			return;
		}
		const segment = getCurrentWorkbenchSegment(this.session);
		if (!segment) {
			this.clearRegisteredPointBinding();
			return;
		}
		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			this.clearRegisteredPointBinding();
			return;
		}

		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const decks = Object.values(await storage.getAllDecks());
		// Modern AddReadingTarget points are chunks (resumeLink `#^IR-…`);
		// legacy markdown-block entries still live in the blocks projection.
		const chunks = await storage.getChunksByFilePath(sourcePath);
		const bindingFromChunks = resolvePointBindingFromChunks(
			chunks,
			sourcePath,
			segment,
			decks,
		);
		const blocks = await storage.getBlocksByFile(sourcePath);
		const binding =
			bindingFromChunks ||
			resolvePointBindingForSegment(blocks, segment, decks);
		if (!binding) {
			this.clearRegisteredPointBinding();
			return;
		}

		if (binding.deckId) {
			this.applyTopicToSession(
				binding.deckId,
				binding.deckName || binding.deckId,
				binding.pointId,
			);
			return;
		}

		// Point exists but deck unresolved — still bind id; keep document topic chrome.
		this.registeredPointId = binding.pointId;
		this.session = {
			...this.session,
			pointId: binding.pointId,
		};
	}

	private clearRegisteredPointBinding(): void {
		this.registeredPointId = null;
		this.registeredNextRepDate = 0;
		this.registeredPostponeCount = 0;
		if (!this.session) {
			return;
		}
		this.session = {
			...this.session,
			pointId: undefined,
			topicId: this.documentTopicId || undefined,
			topicName: this.documentTopicName || undefined,
		};
	}

	private async loadRegisteredBlockV4(): Promise<IRBlockV4 | null> {
		if (!this.registeredPointId) {
			return null;
		}
		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const adapter = new IRStorageAdapterV4(this.app, storage);
		await adapter.initialize();
		return adapter.getBlockV4(this.registeredPointId);
	}

	private async syncControlsFromRegisteredPoint(): Promise<void> {
		const blockV4 = await this.loadRegisteredBlockV4();
		if (!blockV4) {
			this.registeredNextRepDate = 0;
			this.registeredPostponeCount = 0;
			return;
		}
		if (typeof blockV4.priorityUi === "number") {
			this.priorityUi = clampParagraphPriorityUi(blockV4.priorityUi);
		} else if (typeof blockV4.priorityEff === "number") {
			this.priorityUi = clampParagraphPriorityUi(blockV4.priorityEff);
		}
		this.registeredNextRepDate = Number(blockV4.nextRepDate || 0) || 0;
		this.registeredPostponeCount = getManualPostponeCount(blockV4);
	}

	private applyDocumentTopicToSession(deckId: string, deckName: string): void {
		this.documentTopicId = deckId;
		this.documentTopicName = deckName;
		if (!this.session) {
			return;
		}
		// Point-bound chrome keeps the reading-point deck; document affiliation is stored separately.
		if (this.registeredPointId) {
			return;
		}
		this.session = {
			...this.session,
			topicId: deckId,
			topicName: deckName,
		};
	}

	private async attachDocumentToDeck(
		storage: IRStorageService,
		deckId: string,
		sourcePath: string,
	): Promise<void> {
		const latestDeck = await storage.getDeckById(deckId);
		if (!latestDeck) {
			return;
		}
		const normalizedPath = normalizePath(sourcePath);
		const sourceFiles = new Set(
			(latestDeck.sourceFiles || []).map((path) => normalizePath(path)),
		);
		sourceFiles.add(normalizedPath);
		latestDeck.sourceFiles = Array.from(sourceFiles);
		latestDeck.updatedAt = new Date().toISOString();
		await storage.saveDeck(latestDeck);
	}

	private async detachDocumentFromDeckIfUnused(
		storage: IRStorageService,
		deckId: string,
		sourcePath: string,
	): Promise<void> {
		const latestDeck = await storage.getDeckById(deckId);
		if (!latestDeck) {
			return;
		}
		const normalizedPath = normalizePath(sourcePath);
		const blocks = await storage.getBlocksByFile(normalizedPath);
		const stillHasBlocks = blocks.some(
			(block) =>
				latestDeck.blockIds?.includes(block.id) ||
				block.deckPath === deckId,
		);
		if (stillHasBlocks) {
			return;
		}
		latestDeck.sourceFiles = (latestDeck.sourceFiles || []).filter(
			(path) => normalizePath(path) !== normalizedPath,
		);
		latestDeck.updatedAt = new Date().toISOString();
		await storage.saveDeck(latestDeck);
	}

	private async resolveDocumentTopicAffiliation(): Promise<void> {
		if (!this.session || this.session.topicId) {
			return;
		}
		const sourcePath = resolveParagraphWorkbenchSourcePath(
			this.session.sourcePath,
		);
		if (!sourcePath || isDetachedEditorTempFilePath(sourcePath)) {
			return;
		}

		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const normalizedPath = normalizePath(sourcePath);
		const decks = Object.values(await storage.getAllDecks()).filter(
			(deck) => !deck.archivedAt,
		);

		const affiliated = decks.find((deck) =>
			(deck.sourceFiles || []).some(
				(path) => normalizePath(path) === normalizedPath,
			),
		);
		if (affiliated) {
			this.applyDocumentTopicToSession(affiliated.id, affiliated.name);
			return;
		}

		const blocks = await storage.getBlocksByFile(normalizedPath);
		const deckCounts = new Map<string, number>();
		for (const block of blocks) {
			const deckId = String(block.deckPath || "").trim();
			if (!deckId) {
				continue;
			}
			deckCounts.set(deckId, (deckCounts.get(deckId) || 0) + 1);
		}
		let bestDeckId = "";
		let bestCount = 0;
		for (const [deckId, count] of deckCounts) {
			if (count > bestCount) {
				bestDeckId = deckId;
				bestCount = count;
			}
		}
		if (!bestDeckId) {
			return;
		}
		const deck = decks.find((item) => item.id === bestDeckId);
		if (deck) {
			this.applyDocumentTopicToSession(deck.id, deck.name);
		}
	}

	private applyTopicToSession(
		deckId: string,
		deckName: string,
		pointId: string,
	): void {
		if (!this.session) {
			return;
		}
		this.session = {
			...this.session,
			topicId: deckId,
			topicName: deckName,
			pointId,
		};
		this.registeredPointId = pointId;
	}

	private mapPriorityUiToLegacyPriority(ui: number): 1 | 2 | 3 {
		if (ui >= 7) {
			return 1;
		}
		if (ui <= 3) {
			return 3;
		}
		return 2;
	}

	private async incrementExtractStat(pointId: string): Promise<void> {
		const storage = new IRStorageService(this.app);
		await storage.initialize();
		const block = await storage.getBlock(pointId);
		if (!block) {
			return;
		}
		const cards = Array.isArray(block.extractedCards)
			? [...block.extractedCards]
			: [];
		const excerptMarker = generateReadingUUID();
		cards.push(excerptMarker);
		block.extractedCards = cards;
		block.updatedAt = new Date().toISOString();
		await storage.saveBlock(block, { skipScheduleCacheInvalidate: true });
		storage.invalidateScheduleRuntimeCaches({ scope: "content" });
	}
}
