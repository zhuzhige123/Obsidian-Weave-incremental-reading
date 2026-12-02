import { type App, Notice, TFile } from "obsidian";
import { IRDeckSelectorModal } from "../../modals/IRDeckSelectorModal";
import type { IRBlockMeta, IRChunkFileData } from "../../types/ir-types";
import {
	DEFAULT_IR_BLOCK_META,
	createDefaultChunkFileData,
	generateChunkId,
	generateSourceId,
} from "../../types/ir-types";
import { i18n } from "../../utils/i18n";
import { getTaskTopicId } from "../../utils/ir-topic-compat";
import { logger } from "../../utils/logger";
import { getIrEpubStorageService } from "../epub-integration/ir-epub-storage-access";
import { IREpubBookmarkTaskService } from "./IREpubBookmarkTaskService";
import {
	normalizeIRReadableMarkdownFolderPath,
	resolveIRReadableMarkdownTargetFolder,
} from "./IRReadableMarkdownPathResolver";
import { recomputeAndBroadcastIRData } from "./IRScheduleRefreshService";
import { IRStorageService } from "./IRStorageService";
import { IRV4SchedulerService } from "./IRV4SchedulerService";
import type { ExistingChunkLike } from "./folder-subscription-sync-state";
import { FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE } from "./IRFolderSubscriptionAdmissionService";
import { IR_WEB_CHUNK_META_URL_KEY } from "./ir-web-reading-point";

export interface IRSelectionQuickCreatePreferencesLike {
	selectionQuickCreateLastFolder?: string;
}

export interface IREpubScheduleChapterOptions {
	filePath: string;
	title: string;
	tocHref: string;
	tocLevel: number;
	deckId?: string;
}

export interface IREpubResumePointOptions {
	filePath: string;
	cfi: string;
	chapterHref?: string;
	chapterTitle?: string;
	deckId?: string;
}

export interface IRTopicRef {
	id: string;
	name: string;
	path?: string;
}

export interface IREnsureExternalDocumentChunkScheduledOptions {
	autoSubscribedAt?: string;
	autoSubscribedFolderPath?: string;
	/** 指定排期日期（当天 0 点），优先于 pinToToday */
	scheduleDate?: Date;
	pinToToday?: boolean;
	/**
	 * 订阅文件夹「按算法正常调度」：入库待放出，不预填 due。
	 * 与 pinToToday / scheduleDate 互斥；后两者优先。
	 */
	pendingAdmission?: boolean;
	sourceSequenceGroup?: string;
	sourceSequenceOrder?: number;
	storage?: IRStorageService;
	existingChunk?: IRChunkFileData | ExistingChunkLike | null;
	/** 与笔记 YAML 中 weave-reading-id 一致，用于 point 存储与月历检索关联 */
	readingMaterialId?: string;
	/** 网页阅读点：打开时使用的 URL（写入 chunk.meta.resumeLink / webUrl） */
	resumeLink?: string;
	webUrl?: string;
	/** 网页选区摘录，写入 chunk.meta.notes */
	webSelectionExcerpt?: string;
	/** 连续优先级轴（0–10）；未传则保持已有值 / 默认 5 */
	priorityUi?: number;
}

const IR_FOLDER_SUBSCRIPTION_NEW_BADGE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export class IRHostSharedService {
	private irEpubBookmarkTaskService: IREpubBookmarkTaskService | null = null;
	private irV4SchedulerService: IRV4SchedulerService | null = null;

	constructor(private readonly app: App) {}

	cleanIRReadingPointTitle(rawTitle: string): string {
		return String(rawTitle || "")
			.replace(/\r\n?/g, " ")
			.replace(/^\s*#{1,6}\s+/, "")
			.replace(/\s+/g, " ")
			.trim();
	}

	deriveIRReadingPointDraftFromSelection(selectedText: string): {
		title: string;
		titleDetected: boolean;
	} {
		const normalized = String(selectedText || "")
			.replace(/\r\n?/g, "\n")
			.trim();
		const lines = normalized.split("\n");
		const firstNonEmptyLine =
			lines.find((line) => line.trim().length > 0) || normalized;
		const headingMatch = firstNonEmptyLine.trim().match(/^#{1,6}\s+(.+)$/);
		if (headingMatch?.[1]) {
			return {
				title:
					this.cleanIRReadingPointTitle(headingMatch[1]) ||
					i18n.t("irMain.defaults.unnamedReadingPoint"),
				titleDetected: true,
			};
		}

		const cleanedLine = this.cleanIRReadingPointTitle(firstNonEmptyLine);
		return {
			title:
				cleanedLine.length > 80
					? `${cleanedLine.slice(0, 80).trim()}...`
					: cleanedLine || i18n.t("irMain.defaults.unnamedReadingPoint"),
			titleDetected: false,
		};
	}

	normalizeSelectionQuickCreateFolderPath(folderPath: string): string {
		return normalizeIRReadableMarkdownFolderPath(folderPath);
	}

	getSelectionQuickCreateFolderConfig(
		settings: IRSelectionQuickCreatePreferencesLike | null | undefined,
		contextPath?: string,
	): { initialFolder: string } {
		return {
			initialFolder: this.normalizeSelectionQuickCreateFolderPath(
				resolveIRReadableMarkdownTargetFolder(this.app, {
					lastSelectedFolder: settings?.selectionQuickCreateLastFolder,
					contextPath,
					allowActiveFileFallback: true,
				}),
			),
		};
	}

	getUpdatedSelectionQuickCreatePreferences(
		settings: IRSelectionQuickCreatePreferencesLike,
		update: { folderPath?: string },
	): IRSelectionQuickCreatePreferencesLike {
		if (update.folderPath === undefined) {
			return settings;
		}

		return {
			...settings,
			selectionQuickCreateLastFolder:
				this.normalizeSelectionQuickCreateFolderPath(update.folderPath),
		};
	}

	normalizeEpubBookmarkHref(href: string): string {
		return String(href || "").trim();
	}

	getIncrementalReadingTodayStart(): Date {
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		return today;
	}

	getIncrementalReadingDateKey(date: Date): string {
		return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
			2,
			"0",
		)}-${String(date.getDate()).padStart(2, "0")}`;
	}

	async getAvailableEpubIncrementalReadingTopics(): Promise<
		Array<{ id: string; name: string }>
	> {
		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			return Object.values(await storage.getAllDecks())
				.filter((deck) => !deck.archivedAt)
				.sort((left, right) => left.name.localeCompare(right.name))
				.map((deck) => ({
					id: String(deck.id || deck.path || "").trim(),
					name: String(deck.name || deck.id || deck.path || "增量阅读").trim(),
				}))
				.filter((deck) => deck.id && deck.name);
		} catch (error) {
			logger.error(
				"[IRHostSharedService] 获取 EPUB 增量阅读专题列表失败:",
				error,
			);
			return [];
		}
	}

	async resolveIRDeckById(deckId: string): Promise<IRTopicRef | null> {
		const normalizedDeckId = String(deckId || "").trim();
		if (!normalizedDeckId) {
			return null;
		}

		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			const deck = await storage.getDeckById(normalizedDeckId);
			if (!deck || deck.archivedAt) {
				return null;
			}

			return {
				id: normalizedDeckId,
				name: String(deck.name || "").trim() || "增量阅读",
				path: String(deck.path || "").trim() || undefined,
			};
		} catch {
			return null;
		}
	}

	async getIRDeckIdentifiers(deck: { id: string; path?: string }): Promise<
		string[]
	> {
		const identifiers = new Set<string>();
		const deckId = String(deck?.id || "").trim();
		const deckPath = String(deck?.path || "").trim();
		if (deckId) {
			identifiers.add(deckId);
		}
		if (deckPath) {
			identifiers.add(deckPath);
		}
		if (!deckId || deckPath) {
			return Array.from(identifiers);
		}

		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			const storedDeck = await storage.getDeckById(deckId);
			const legacyPath = String(storedDeck?.path || "").trim();
			if (legacyPath) {
				identifiers.add(legacyPath);
			}
		} catch { /* ignored */ }

		return Array.from(identifiers);
	}

	async pickIRDeck(): Promise<IRTopicRef | null> {
		try {
			const storage = new IRStorageService(this.app);
			await storage.initialize();
			const decks = Object.values(await storage.getAllDecks())
				.filter((deck) => !deck.archivedAt)
				.sort((left, right) => left.name.localeCompare(right.name));
			if (decks.length === 0) {
				new Notice(i18n.t("irServiceNotices.host.noDecksAvailable"), 3000);
				return null;
			}

			return await new Promise((resolve) => {
				let resolved = false;
				let closeTimer: number | null = null;
				const settle = (value: IRTopicRef | null) => {
					if (resolved) return;
					resolved = true;
					if (closeTimer) {
						window.clearTimeout(closeTimer);
						closeTimer = null;
					}
					resolve(value);
				};

				const modal = new IRDeckSelectorModal(this.app, decks, (deck) => {
					settle({ id: deck.id, name: deck.name, path: deck.path });
				});
				const originalOnClose = (
					modal as { onClose?: () => void }
				).onClose?.bind(modal);
				(modal as { onClose?: () => void }).onClose = () => {
					try {
						originalOnClose?.();
					} catch { /* ignored */ }
					if (resolved || closeTimer) {
						return;
					}
					closeTimer = window.setTimeout(() => {
						closeTimer = null;
						settle(null);
					}, 0);
				};
				modal.open();
			});
		} catch (error) {
			logger.error("[IRHostSharedService] 打开专题选择失败:", error);
			new Notice(i18n.t("irServiceNotices.host.openDeckListFailed"), 3000);
			return null;
		}
	}

	async scheduleEpubChapterForIncrementalReading(
		options: IREpubScheduleChapterOptions,
		resolveDeck?: (deckId: string) => Promise<IRTopicRef | null>,
		pickDeck?: () => Promise<IRTopicRef | null>,
	): Promise<void> {
		const sourceFile = this.app.vault.getAbstractFileByPath(
			String(options.filePath || "").trim(),
		);
		if (!(sourceFile instanceof TFile) || sourceFile.extension !== "epub") {
			new Notice(i18n.t("irServiceNotices.host.epubFileNotFound"), 3000);
			return;
		}

		const normalizedHref = this.normalizeEpubBookmarkHref(options.tocHref);
		if (!normalizedHref) {
			new Notice(
				i18n.t("irServiceNotices.host.epubChapterLocationFailed"),
				3000,
			);
			return;
		}

		const picked =
			(await (resolveDeck ?? this.resolveIRDeckById.bind(this))(
				String(options.deckId || "").trim(),
			)) ?? (await (pickDeck ?? this.pickIRDeck.bind(this))());
		if (!picked) {
			return;
		}

		const service = await this.ensureIREpubBookmarkTaskServiceReady();
		const epubStorageService = getIrEpubStorageService(this.app);
		const sourceEntry = await epubStorageService.ensureSourceIdentity(
			sourceFile.path,
		);
		const existingTasks = await service.getTasksByDeckIdentifiers(
			await this.getIRDeckIdentifiers(picked),
		);
		const title =
			this.cleanIRReadingPointTitle(options.title) ||
			sourceFile.basename ||
			"EPUB 章节";

		const duplicateTask = existingTasks.find(
			(task) =>
				(String(task.epubFilePath || "").trim() === sourceFile.path ||
					(Boolean(sourceEntry?.sourceId) &&
						task.sourceId === sourceEntry?.sourceId)) &&
				this.normalizeEpubBookmarkHref(task.tocHref) === normalizedHref,
		);
		if (duplicateTask) {
			new Notice(
				i18n.t("irServiceNotices.host.chapterAlreadyInDeck", {
					title,
					deckName: picked.name,
				}),
				3500,
			);
			return;
		}

		await service.batchCreateTasks([
			{
				deckId: picked.id,
				epubFilePath: sourceFile.path,
				sourceId: sourceEntry?.sourceId,
				title,
				tocHref: normalizedHref,
				tocLevel: Math.max(1, Number(options.tocLevel || 0)),
				priorityUi: 5,
				nextRepDate: Date.now(),
			},
		]);

		await recomputeAndBroadcastIRData(this.app, "import_materials", {
			deckIds: [picked.id],
		});
		new Notice(
			i18n.t("irServiceNotices.host.chapterAddedToDeck", {
				title,
				deckName: picked.name,
			}),
			3500,
		);
	}

	async markEpubResumePointFromReader(
		options: IREpubResumePointOptions,
		resolveDeck?: (deckId: string) => Promise<IRTopicRef | null>,
	): Promise<void> {
		const normalizedFilePath = String(options.filePath || "").trim();
		const normalizedCfi = String(options.cfi || "").trim();
		if (!normalizedFilePath || !normalizedCfi) {
			new Notice(i18n.t("irServiceNotices.host.noReadingPosition"), 3000);
			return;
		}

		const service = await this.ensureIREpubBookmarkTaskServiceReady();
		const resolvedDeck = await (
			resolveDeck ?? this.resolveIRDeckById.bind(this)
		)(String(options.deckId || "").trim());
		const tasks = resolvedDeck
			? (
					await service.getTasksByDeckIdentifiers(
						await this.getIRDeckIdentifiers(resolvedDeck),
					)
			  ).filter(
					(task) =>
						String(task.epubFilePath || "").trim() === normalizedFilePath,
			  )
			: await service.getTasksByEpub(normalizedFilePath);
		if (tasks.length === 0) {
			new Notice(i18n.t("irServiceNotices.host.epubTaskNotFound"), 3000);
			return;
		}

		const normalizedChapterHref = this.normalizeEpubBookmarkHref(
			String(options.chapterHref || ""),
		);
		const matchedTask =
			tasks.find((task) => {
				const normalizedTaskHref = this.normalizeEpubBookmarkHref(task.tocHref);
				if (!normalizedChapterHref || !normalizedTaskHref) {
					return false;
				}
				return (
					normalizedChapterHref.endsWith(normalizedTaskHref) ||
					normalizedTaskHref.endsWith(normalizedChapterHref)
				);
			}) ?? tasks[0];

		await service.setResumePoint(matchedTask.id, normalizedCfi);
		new Notice(
			i18n.t("irServiceNotices.host.resumeSaved", {
				title: String(options.chapterTitle || "").trim() || matchedTask.title,
			}),
		);
	}

	async ensureExternalDocumentChunkScheduled(
		file: TFile,
		deckId: string,
		deckName: string,
		options?: IREnsureExternalDocumentChunkScheduledOptions,
	): Promise<boolean> {
		const storage = options?.storage ?? new IRStorageService(this.app);
		await storage.initialize();
		const chunks =
			options?.existingChunk === undefined
				? await storage.getAllChunkData()
				: undefined;
		const existing = (options?.existingChunk ??
			Object.values(chunks || {}).find(
				(chunk) => String(chunk.filePath || "").trim() === file.path,
			) ??
			null) as IRChunkFileData | null;
		const now = Date.now();
		const nextAutoSubscribedAt = String(options?.autoSubscribedAt || "").trim();
		const nextAutoSubscribedFolderPath = String(
			options?.autoSubscribedFolderPath || "",
		).trim();
		const readingMaterialId = String(options?.readingMaterialId || "").trim();
		const nextResumeLink = String(
			options?.resumeLink || options?.webUrl || "",
		).trim();
		const nextWebUrl = String(
			options?.webUrl || options?.resumeLink || "",
		).trim();
		const nextWebSelectionExcerpt = String(
			options?.webSelectionExcerpt || "",
		).trim();
		const nextPriorityUi =
			typeof options?.priorityUi === "number" &&
			Number.isFinite(options.priorityUi)
				? options.priorityUi
				: undefined;
		const pinToToday = options?.pinToToday === true;
		const scheduleDate = options?.scheduleDate
			? new Date(options.scheduleDate)
			: null;
		if (scheduleDate) {
			scheduleDate.setHours(0, 0, 0, 0);
		}
		const todayStart = this.getIncrementalReadingTodayStart();
		const todayStartMs = todayStart.getTime();
		const todayDateKey = this.getIncrementalReadingDateKey(todayStart);
		const pinnedStartMs = scheduleDate
			? scheduleDate.getTime()
			: pinToToday
			? todayStartMs
			: now;
		const pinnedDateKey = scheduleDate
			? this.getIncrementalReadingDateKey(scheduleDate)
			: pinToToday
			? todayDateKey
			: "";
		const shouldPinSchedule = Boolean(scheduleDate) || pinToToday;
		const pendingAdmission =
			!shouldPinSchedule && options?.pendingAdmission === true;
		const nextSourceSequenceGroup = String(
			options?.sourceSequenceGroup || "",
		).trim();
		const nextSourceSequenceOrder =
			typeof options?.sourceSequenceOrder === "number" &&
			Number.isFinite(options.sourceSequenceOrder)
				? Math.max(1, Math.round(options.sourceSequenceOrder))
				: undefined;
		const resolvedNextRepDate = shouldPinSchedule
			? pinnedStartMs
			: pendingAdmission
			? FOLDER_SUBSCRIPTION_PENDING_ADMISSION_NEXT_REP_DATE
			: now;
		const deckTag = `#IR_deck_${deckName}`;

		if (existing) {
			const existingDeckIds = Array.isArray(existing.deckIds)
				? existing.deckIds
				: [];
			const existingTopicIds = Array.isArray(existing.topicIds)
				? existing.topicIds
				: [];
			const existingStatus = String(existing.scheduleStatus || "").trim();
			const shouldResetDueAt =
				shouldPinSchedule ||
				pendingAdmission ||
				existingStatus === "removed" ||
				existingStatus === "done" ||
				existingStatus === "suspended" ||
				!existingStatus ||
				!Number(existing.nextRepDate || 0);
			const existingMeta: IRBlockMeta = {
				...DEFAULT_IR_BLOCK_META,
				...(existing.meta || {}),
			};
			let changed = false;

			if (existingDeckIds.length !== 1 || existingDeckIds[0] !== deckId) {
				existing.deckIds = [deckId];
				changed = true;
			}
			if (existingTopicIds.length !== 1 || existingTopicIds[0] !== deckId) {
				existing.topicIds = [deckId];
				changed = true;
			}
			if (existing.topicTag !== deckTag) {
				existing.topicTag = deckTag;
				changed = true;
			}
			if (existing.deckTag !== deckTag) {
				existing.deckTag = deckTag;
				changed = true;
			}
			if (
				shouldResetDueAt &&
				existing.nextRepDate !== resolvedNextRepDate
			) {
				existing.nextRepDate = resolvedNextRepDate;
				changed = true;
			}
			if (!existing.intervalDays) {
				existing.intervalDays = 1;
				changed = true;
			}
			if (shouldResetDueAt && existing.scheduleStatus !== "new") {
				existing.scheduleStatus = "new";
				changed = true;
			}
			if (existingMeta.externalDocument !== true) {
				existingMeta.externalDocument = true;
				changed = true;
			}
			if (
				readingMaterialId &&
				existingMeta.readingMaterialId !== readingMaterialId
			) {
				existingMeta.readingMaterialId = readingMaterialId;
				changed = true;
			}
			if (
				nextAutoSubscribedAt &&
				existingMeta.autoSubscribedAt !== nextAutoSubscribedAt
			) {
				existingMeta.autoSubscribedAt = nextAutoSubscribedAt;
				changed = true;
			}
			if (
				nextAutoSubscribedFolderPath &&
				existingMeta.autoSubscribedFolderPath !== nextAutoSubscribedFolderPath
			) {
				existingMeta.autoSubscribedFolderPath = nextAutoSubscribedFolderPath;
				changed = true;
			}
			if (pendingAdmission && existingMeta.pendingFolderAdmission !== true) {
				existingMeta.pendingFolderAdmission = true;
				changed = true;
			}
			if (
				shouldPinSchedule &&
				existingMeta.pendingFolderAdmission !== undefined
			) {
				existingMeta.pendingFolderAdmission = undefined;
				changed = true;
			}
			if (
				pendingAdmission &&
				nextSourceSequenceGroup &&
				existingMeta.sourceSequenceGroup !== nextSourceSequenceGroup
			) {
				existingMeta.sourceSequenceGroup = nextSourceSequenceGroup;
				changed = true;
			}
			if (
				pendingAdmission &&
				typeof nextSourceSequenceOrder === "number" &&
				existingMeta.sourceSequenceOrder !== nextSourceSequenceOrder
			) {
				existingMeta.sourceSequenceOrder = nextSourceSequenceOrder;
				changed = true;
			}
			if (shouldPinSchedule && existingMeta.sourceSequenceLocked !== true) {
				existingMeta.sourceSequenceLocked = true;
				changed = true;
			}
			if (
				shouldPinSchedule &&
				pinnedDateKey &&
				existingMeta.sourceSequenceAnchorDateKey !== pinnedDateKey
			) {
				existingMeta.sourceSequenceAnchorDateKey = pinnedDateKey;
				changed = true;
			}
			if (nextResumeLink && existingMeta.resumeLink !== nextResumeLink) {
				existingMeta.resumeLink = nextResumeLink;
				changed = true;
			}
			if (
				nextWebUrl &&
				existingMeta[IR_WEB_CHUNK_META_URL_KEY] !== nextWebUrl
			) {
				existingMeta[IR_WEB_CHUNK_META_URL_KEY] = nextWebUrl;
				changed = true;
			}
			if (
				nextWebSelectionExcerpt &&
				existingMeta.notes !== nextWebSelectionExcerpt
			) {
				existingMeta.notes = nextWebSelectionExcerpt;
				changed = true;
			}
			if (
				nextPriorityUi !== undefined &&
				existing.priorityUi !== nextPriorityUi
			) {
				existing.priorityUi = nextPriorityUi;
				existing.priorityEff = nextPriorityUi;
				changed = true;
			}
			if (
				!shouldPinSchedule &&
				existingMeta.sourceSequenceLocked !== undefined
			) {
				existingMeta.sourceSequenceLocked = undefined;
				changed = true;
			}
			if (
				!shouldPinSchedule &&
				existingMeta.sourceSequenceAnchorDateKey !== undefined
			) {
				existingMeta.sourceSequenceAnchorDateKey = undefined;
				changed = true;
			}
			if (nextAutoSubscribedAt) {
				existingMeta.autoSubscribedBadgeUntil = new Date(
					Date.parse(nextAutoSubscribedAt) +
						IR_FOLDER_SUBSCRIPTION_NEW_BADGE_WINDOW_MS,
				).toISOString();
			}
			if (!changed) {
				return false;
			}

			existing.updatedAt = now;
			existing.meta = existingMeta;
			await storage.saveChunkData(existing);
			return true;
		}

		const chunk = createDefaultChunkFileData(
			generateChunkId(),
			generateSourceId(),
			file.path,
		);
		chunk.topicIds = [deckId];
		chunk.deckIds = [deckId];
		chunk.topicTag = deckTag;
		chunk.deckTag = deckTag;
		chunk.updatedAt = now;
		chunk.nextRepDate = resolvedNextRepDate;
		if (nextPriorityUi !== undefined) {
			chunk.priorityUi = nextPriorityUi;
			chunk.priorityEff = nextPriorityUi;
		}
		chunk.meta = {
			...DEFAULT_IR_BLOCK_META,
			...(chunk.meta || {}),
			externalDocument: true,
			...(nextResumeLink ? { resumeLink: nextResumeLink } : {}),
			...(nextWebUrl ? { [IR_WEB_CHUNK_META_URL_KEY]: nextWebUrl } : {}),
			...(nextWebSelectionExcerpt ? { notes: nextWebSelectionExcerpt } : {}),
			...(readingMaterialId ? { readingMaterialId } : {}),
			...(pendingAdmission ? { pendingFolderAdmission: true } : {}),
			...(pendingAdmission && nextSourceSequenceGroup
				? { sourceSequenceGroup: nextSourceSequenceGroup }
				: {}),
			...(pendingAdmission && typeof nextSourceSequenceOrder === "number"
				? { sourceSequenceOrder: nextSourceSequenceOrder }
				: {}),
			...(shouldPinSchedule && pinnedDateKey
				? {
						sourceSequenceLocked: true,
						sourceSequenceAnchorDateKey: pinnedDateKey,
				  }
				: {}),
			...(nextAutoSubscribedAt
				? {
						autoSubscribedAt: nextAutoSubscribedAt,
						autoSubscribedFolderPath: nextAutoSubscribedFolderPath || undefined,
						autoSubscribedBadgeUntil: new Date(
							Date.parse(nextAutoSubscribedAt) +
								IR_FOLDER_SUBSCRIPTION_NEW_BADGE_WINDOW_MS,
						).toISOString(),
				  }
				: {}),
		};
		await storage.saveChunkData(chunk);
		return true;
	}

	private async ensureIREpubBookmarkTaskServiceReady(): Promise<IREpubBookmarkTaskService> {
		if (!this.irEpubBookmarkTaskService) {
			this.irEpubBookmarkTaskService = new IREpubBookmarkTaskService(this.app);
		}
		await this.irEpubBookmarkTaskService.initialize();
		return this.irEpubBookmarkTaskService;
	}

	private async ensureIRV4SchedulerServiceReady(): Promise<IRV4SchedulerService> {
		if (!this.irV4SchedulerService) {
			this.irV4SchedulerService = new IRV4SchedulerService(this.app);
		}
		await this.irV4SchedulerService.initialize();
		return this.irV4SchedulerService;
	}

	private async resolveMatchingEpubTask(
		filePath: string,
		chapterHref?: string,
	): Promise<{
		task: Awaited<
			ReturnType<IREpubBookmarkTaskService["getTask"]>
		> extends infer T
			? Exclude<T, null>
			: never;
		block: ReturnType<IREpubBookmarkTaskService["toBlockV4"]>;
		deckId: string;
	} | null> {
		const normalizedFilePath = String(filePath || "").trim();
		if (!normalizedFilePath) {
			return null;
		}

		const service = await this.ensureIREpubBookmarkTaskServiceReady();
		const tasks = await service.getTasksByEpub(normalizedFilePath);
		if (tasks.length === 0) {
			return null;
		}

		const normalizedChapterHref = this.normalizeEpubBookmarkHref(
			String(chapterHref || ""),
		);
		const task =
			tasks.find((candidate) => {
				const normalizedTaskHref = this.normalizeEpubBookmarkHref(
					candidate.tocHref,
				);
				if (!normalizedChapterHref || !normalizedTaskHref) {
					return false;
				}
				return (
					normalizedChapterHref.endsWith(normalizedTaskHref) ||
					normalizedTaskHref.endsWith(normalizedChapterHref)
				);
			}) ?? tasks[0];
		const deckId = String(getTaskTopicId(task) || task.deckId || "").trim();
		if (!deckId) {
			return null;
		}

		return {
			task,
			block: service.toBlockV4(task),
			deckId,
		};
	}
}
