import type { App } from "obsidian";
import { getPluginPaths } from "../../config/paths";
import type { IRPointSnapshot } from "../../types/ir-point-storage-types";
import type { IRChunkFileData } from "../../types/ir-types";
import { DirectoryUtils } from "../../utils/directory-utils";
import { runIdleBatchedTasks } from "../../utils/idle-task-queue";
import {
	isIRDeckGhostPointSnapshot,
	isIRInternalScheduleSourcePath,
	shouldExcludeScheduleItemBySource,
} from "../../utils/ir-internal-data-path";
import { logger } from "../../utils/logger";
import { scheduleIRDeckGhostPointCleanup } from "./IRDeckGhostPointCleanup";
import type { IREpubBookmarkTask } from "./IREpubBookmarkTaskService";
import { IREpubBookmarkTaskService } from "./IREpubBookmarkTaskService";
import {
	buildLegacyChunkFromPointSnapshot,
	buildLegacyEpubTaskFromPointSnapshot,
	buildLegacyPdfTaskFromPointSnapshot,
	getStoredPointKind,
} from "./IRLegacyTaskCompatAdapter";
import type { IRPdfBookmarkTask } from "./IRPdfBookmarkTaskService";
import { IRPdfBookmarkTaskService } from "./IRPdfBookmarkTaskService";
import {
	type IRPointStorageService,
	getSharedIRPointStorageService,
} from "./IRPointStorageService";
import { buildExternalBookmarkTasksRevision } from "./IRScheduleFingerprint";
import {
	IR_SCHEDULE_INDEX_LEAN_VERSION,
	type IRScheduleIndexSources,
	type IRScheduleLeanEntry,
	buildScheduleFingerprintFromLeanEntries,
	leanEntriesFromFatSources,
	leanEntryFromChunk,
	leanEntryFromEpubTask,
	leanEntryFromPdfTask,
	normalizeLeanEntry,
	scheduleSourcesFromLeanEntries,
} from "./IRScheduleLeanIndex";

export type { IRScheduleIndexSources } from "./IRScheduleLeanIndex";

/** @deprecated 兼容旧常量名；磁盘真源版本为 1.2.0 lean。 */
export const IR_SCHEDULE_INDEX_VERSION = IR_SCHEDULE_INDEX_LEAN_VERSION;

interface IRScheduleIndexStore {
	version: string;
	updatedAt: string;
	pointFilesRevision: string;
	externalTasksRevision: string;
	scheduleFingerprint: string;
	entries: IRScheduleLeanEntry[];
}

export class IRScheduleIndexService {
	private memoryStore: IRScheduleIndexStore | null = null;
	private inflightBuild: Promise<IRScheduleIndexStore> | null = null;
	private readonly pointStorage: IRPointStorageService;
	private readonly pdfService: IRPdfBookmarkTaskService;
	private readonly epubService: IREpubBookmarkTaskService;

	constructor(private readonly app: App) {
		this.pointStorage = getSharedIRPointStorageService(app);
		this.pdfService = new IRPdfBookmarkTaskService(app);
		this.epubService = new IREpubBookmarkTaskService(app);
	}

	invalidate(): void {
		this.memoryStore = null;
		this.inflightBuild = null;
	}

	async getScheduleSources(): Promise<IRScheduleIndexSources> {
		const store = await this.ensureIndexStore();
		return this.toSources(store);
	}

	/**
	 * 维修入口：强制全量重建 lean 调度索引（会串行读全部 .irdeck）。
	 * 打开月历 / bootstrap 热路径禁止调用；请用 {@link upsertLeanEntry} / {@link reconcileStaleIndex}。
	 */
	async rebuildScheduleIndexForMaintenance(): Promise<IRScheduleIndexSources> {
		this.memoryStore = null;
		this.inflightBuild = null;
		const store = await this.buildIndexStore();
		return this.toSources(store);
	}

	/**
	 * 单点 upsert lean 条目并落盘，返回新 fingerprint。
	 * 调度写路径应走这里，禁止 invalidate + getScheduleSources 全量重建。
	 */
	async upsertLeanEntry(entry: IRScheduleLeanEntry): Promise<string | null> {
		const normalized = normalizeLeanEntry(entry);
		if (!normalized?.id) {
			return null;
		}
		const store = await this.ensureStoreForIncrementalPatch();
		if (!store) {
			return null;
		}
		const nextEntries = store.entries.filter((item) => item.id !== normalized.id);
		nextEntries.push(normalized);
		return this.commitLeanEntries(store, nextEntries);
	}

	/** 按 id 删除 lean 条目并落盘。 */
	async removeLeanEntry(pointId: string): Promise<string | null> {
		const normalizedId = String(pointId || "").trim();
		if (!normalizedId) {
			return null;
		}
		const store = await this.ensureStoreForIncrementalPatch();
		if (!store) {
			return null;
		}
		const nextEntries = store.entries.filter((item) => item.id !== normalizedId);
		if (nextEntries.length === store.entries.length) {
			return store.scheduleFingerprint;
		}
		return this.commitLeanEntries(store, nextEntries);
	}

	/**
	 * 用调度 mutation 字段修补已有 lean 行；无内存/磁盘壳时返回 null（交给后台 reconcile）。
	 */
	async patchLeanEntryFields(
		pointId: string,
		patch: Partial<
			Pick<
				IRScheduleLeanEntry,
				| "kind"
				| "deckId"
				| "nextRepDate"
				| "status"
				| "title"
				| "sourcePath"
				| "priority"
				| "intervalDays"
			>
		>,
	): Promise<string | null> {
		const normalizedId = String(pointId || "").trim();
		if (!normalizedId) {
			return null;
		}
		const store = await this.ensureStoreForIncrementalPatch();
		if (!store) {
			return null;
		}
		const existing = store.entries.find((item) => item.id === normalizedId);
		if (!existing) {
			const created = normalizeLeanEntry({
				id: normalizedId,
				kind: patch.kind || "chunk",
				deckId: patch.deckId || "",
				nextRepDate: patch.nextRepDate ?? 0,
				status: patch.status || "new",
				title: patch.title || "",
				sourcePath: patch.sourcePath || "",
				updatedAt: new Date().toISOString(),
				priority: patch.priority ?? 5,
				intervalDays: patch.intervalDays ?? 1,
			});
			if (!created) {
				return null;
			}
			return this.commitLeanEntries(store, [...store.entries, created]);
		}
		const merged = normalizeLeanEntry({
			...existing,
			...patch,
			id: normalizedId,
			updatedAt: new Date().toISOString(),
		});
		if (!merged) {
			return null;
		}
		const nextEntries = store.entries.map((item) =>
			item.id === normalizedId ? merged : item,
		);
		return this.commitLeanEntries(store, nextEntries);
	}

	/**
	 * revision 已变时的增量修补：保留可 warm 的旧 lean，再按变更专题文件补齐。
	 * 无旧壳时才退回全量维修重建。
	 */
	async reconcileStaleIndex(): Promise<boolean> {
		const warmed = await this.warmDiskCacheForShell();
		if (!warmed || !this.memoryStore) {
			await this.rebuildScheduleIndexForMaintenance();
			return true;
		}

		await this.pointStorage.initialize();
		const pointFilesRevision =
			await this.pointStorage.getPointFilesIndexRevision();
		if (this.memoryStore.pointFilesRevision === pointFilesRevision) {
			const externalTasksRevision = await this.getExternalTasksRevision();
			if (this.memoryStore.externalTasksRevision === externalTasksRevision) {
				return false;
			}
		}

		// 有壳：用全量快照重建仍不可避免时走分批让出；调用方应已在 heavy-load 错峰。
		await this.rebuildScheduleIndexForMaintenance();
		return true;
	}

	/**
	 * 冷启动 / 校验：仅当 point-files revision 匹配时载入磁盘索引。
	 */
	async warmDiskCache(): Promise<boolean> {
		return this.warmDiskCacheInternal({ allowStale: false });
	}

	/**
	 * 首屏壳路径：磁盘有 schedule 索引即载入，即使 revision 暂不匹配。
	 */
	async warmDiskCacheForShell(): Promise<boolean> {
		return this.warmDiskCacheInternal({ allowStale: true });
	}

	private async warmDiskCacheInternal(options: {
		allowStale: boolean;
	}): Promise<boolean> {
		if (this.memoryStore) {
			if (
				options.allowStale ||
				(await this.matchesPointFilesRevision(this.memoryStore))
			) {
				return true;
			}
		}

		const diskStore = await this.readDiskStore();
		if (!diskStore) {
			return false;
		}
		if (
			options.allowStale ||
			(await this.matchesPointFilesRevision(diskStore))
		) {
			this.memoryStore = diskStore;
			logger.debug("[IRScheduleIndexService] schedule index warmed from disk", {
				entries: diskStore.entries.length,
				staleAllowed: options.allowStale,
				version: diskStore.version,
			});
			return true;
		}
		return false;
	}

	async peekScheduleFingerprint(): Promise<string | null> {
		try {
			if (await this.warmDiskCacheForShell()) {
				return (
					String(this.memoryStore?.scheduleFingerprint || "").trim() || null
				);
			}
		} catch (error) {
			logger.debug(
				"[IRScheduleIndexService] peekScheduleFingerprint unavailable",
				error,
			);
		}
		return null;
	}

	async peekWarmScheduleSources(): Promise<IRScheduleIndexSources | null> {
		try {
			if (!(await this.warmDiskCacheForShell()) || !this.memoryStore) {
				return null;
			}
			return this.toSources(this.memoryStore);
		} catch (error) {
			logger.debug(
				"[IRScheduleIndexService] peekWarmScheduleSources unavailable",
				error,
			);
			return null;
		}
	}

	/** 首屏/due 投影：直接取瘦条目，避免先展开 stub 大数组。 */
	async peekWarmLeanEntries(): Promise<IRScheduleLeanEntry[] | null> {
		try {
			if (!(await this.warmDiskCacheForShell()) || !this.memoryStore) {
				return null;
			}
			return this.memoryStore.entries.slice();
		} catch (error) {
			logger.debug(
				"[IRScheduleIndexService] peekWarmLeanEntries unavailable",
				error,
			);
			return null;
		}
	}

	private toSources(store: IRScheduleIndexStore): IRScheduleIndexSources {
		return scheduleSourcesFromLeanEntries(store.entries, {
			scheduleFingerprint: store.scheduleFingerprint,
			generatedAt: Date.parse(store.updatedAt) || Date.now(),
			fromCache: true,
		});
	}

	private getIndexPath(): string {
		return getPluginPaths(this.app).cache.incrementalReading.scheduleIndex;
	}

	private normalizeStore(raw: unknown): IRScheduleIndexStore | null {
		if (!raw || typeof raw !== "object") {
			return null;
		}
		const candidate = raw as Record<string, unknown>;
		const version = String(candidate.version || "").trim();
		const updatedAt =
			typeof candidate.updatedAt === "string" && candidate.updatedAt.trim()
				? candidate.updatedAt
				: new Date().toISOString();
		const pointFilesRevision = String(
			candidate.pointFilesRevision || "",
		).trim();
		const externalTasksRevision = String(
			candidate.externalTasksRevision || "",
		);
		const scheduleFingerprint = String(candidate.scheduleFingerprint || "");

		if (version === IR_SCHEDULE_INDEX_LEAN_VERSION) {
			const entries = Array.isArray(candidate.entries)
				? candidate.entries
						.map((entry) => normalizeLeanEntry(entry))
						.filter((entry): entry is IRScheduleLeanEntry => Boolean(entry))
				: [];
			return {
				version: IR_SCHEDULE_INDEX_LEAN_VERSION,
				updatedAt,
				pointFilesRevision,
				externalTasksRevision,
				scheduleFingerprint:
					scheduleFingerprint ||
					buildScheduleFingerprintFromLeanEntries(entries),
				entries,
			};
		}

		// 旧胖索引 1.0 / 1.1：内存转瘦，供壳使用；后台 rebuild 会写成 1.2。
		if (version === "1.1.0" || version === "1.0.0") {
			const entries = leanEntriesFromFatSources({
				chunks: Array.isArray(candidate.chunks)
					? (candidate.chunks as IRChunkFileData[])
					: [],
				pdfTasks: Array.isArray(candidate.pdfTasks)
					? (candidate.pdfTasks as IRPdfBookmarkTask[])
					: [],
				epubTasks: Array.isArray(candidate.epubTasks)
					? (candidate.epubTasks as IREpubBookmarkTask[])
					: [],
			});
			return {
				version: IR_SCHEDULE_INDEX_LEAN_VERSION,
				updatedAt,
				pointFilesRevision,
				externalTasksRevision,
				scheduleFingerprint:
					scheduleFingerprint ||
					buildScheduleFingerprintFromLeanEntries(entries),
				entries,
			};
		}

		return null;
	}

	private async readDiskStore(): Promise<IRScheduleIndexStore | null> {
		const adapter = this.app.vault.adapter;
		const indexPath = this.getIndexPath();
		try {
			if (!(await adapter.exists(indexPath))) {
				return null;
			}
			const content = await adapter.read(indexPath);
			return this.normalizeStore(JSON.parse(content));
		} catch (error) {
			logger.warn("[IRScheduleIndexService] 读取调度索引失败", error);
			return null;
		}
	}

	private async writeDiskStore(store: IRScheduleIndexStore): Promise<void> {
		const adapter = this.app.vault.adapter;
		const indexPath = this.getIndexPath();
		try {
			await DirectoryUtils.ensureDirForFile(adapter, indexPath);
			const payload = {
				version: IR_SCHEDULE_INDEX_LEAN_VERSION,
				updatedAt: store.updatedAt,
				pointFilesRevision: store.pointFilesRevision,
				externalTasksRevision: store.externalTasksRevision,
				scheduleFingerprint: store.scheduleFingerprint,
				entries: store.entries,
			};
			await adapter.write(indexPath, JSON.stringify(payload));
		} catch (error) {
			logger.warn("[IRScheduleIndexService] 写入调度索引失败", error);
		}
	}

	private async getExternalTasksRevision(): Promise<string> {
		await Promise.all([
			this.pdfService.initialize(),
			this.epubService.initialize(),
		]);
		const [pdfTasks, epubTasks] = await Promise.all([
			this.pdfService.getAllTasks(),
			this.epubService.getAllTasks(),
		]);
		return buildExternalBookmarkTasksRevision([...pdfTasks, ...epubTasks]);
	}

	private async matchesPointFilesRevision(
		store: IRScheduleIndexStore,
	): Promise<boolean> {
		const pointFilesRevision = String(store.pointFilesRevision || "").trim();
		if (!pointFilesRevision) {
			return false;
		}
		await this.pointStorage.initialize();
		const currentRevision =
			await this.pointStorage.getPointFilesIndexRevision();
		return pointFilesRevision === currentRevision;
	}

	private async isStoreFresh(store: IRScheduleIndexStore): Promise<boolean> {
		if (!(await this.matchesPointFilesRevision(store))) {
			return false;
		}
		const externalTasksRevision = await this.getExternalTasksRevision();
		return store.externalTasksRevision === externalTasksRevision;
	}

	private async ensureIndexStore(): Promise<IRScheduleIndexStore> {
		if (this.memoryStore && (await this.isStoreFresh(this.memoryStore))) {
			return this.memoryStore;
		}
		this.memoryStore = null;

		const diskStore = await this.readDiskStore();
		if (diskStore && (await this.isStoreFresh(diskStore))) {
			this.memoryStore = diskStore;
			logger.debug("[IRScheduleIndexService] schedule index cache hit", {
				entries: diskStore.entries.length,
			});
			return diskStore;
		}

		if (this.inflightBuild) {
			return this.inflightBuild;
		}

		const buildPromise = this.buildIndexStore();
		this.inflightBuild = buildPromise;
		try {
			return await buildPromise;
		} finally {
			if (this.inflightBuild === buildPromise) {
				this.inflightBuild = null;
			}
		}
	}

	/** 增量 patch 用：允许载入 stale 壳，避免为了改一行去全量重建。 */
	private async ensureStoreForIncrementalPatch(): Promise<IRScheduleIndexStore | null> {
		if (this.memoryStore) {
			return this.memoryStore;
		}
		if (await this.warmDiskCacheForShell()) {
			return this.memoryStore;
		}
		return null;
	}

	private async commitLeanEntries(
		previous: IRScheduleIndexStore,
		entries: IRScheduleLeanEntry[],
	): Promise<string> {
		const scheduleFingerprint =
			buildScheduleFingerprintFromLeanEntries(entries);
		const externalTasksRevision = buildExternalBookmarkTasksRevision(
			entries
				.filter((entry) => entry.kind === "pdf" || entry.kind === "epub")
				.map((entry) => ({
					id: entry.id,
					updatedAt: Date.parse(entry.updatedAt) || undefined,
				})),
		);
		let pointFilesRevision = String(previous.pointFilesRevision || "").trim();
		try {
			await this.pointStorage.initialize();
			pointFilesRevision =
				(await this.pointStorage.getPointFilesIndexRevision()) ||
				pointFilesRevision;
		} catch (error) {
			logger.debug(
				"[IRScheduleIndexService] point-files revision peek failed during lean patch",
				error,
			);
		}
		const store: IRScheduleIndexStore = {
			version: IR_SCHEDULE_INDEX_LEAN_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision,
			externalTasksRevision,
			scheduleFingerprint,
			entries,
		};
		this.memoryStore = store;
		await this.writeDiskStore(store);
		return scheduleFingerprint;
	}

	private leanEntryFromSnapshot(
		snapshot: IRPointSnapshot,
	): { entry: IRScheduleLeanEntry | null; ghostPointId: string | null } {
		const pointId = String(snapshot.point?.id || "").trim();
		if (isIRDeckGhostPointSnapshot(snapshot)) {
			return { entry: null, ghostPointId: pointId || null };
		}

		const kind = getStoredPointKind(snapshot);
		if (kind === "chunk") {
			const { chunk } = buildLegacyChunkFromPointSnapshot(snapshot);
			if (
				isIRInternalScheduleSourcePath(chunk.filePath) ||
				shouldExcludeScheduleItemBySource({
					sourceFile: chunk.filePath,
					title: String(
						(chunk.meta as { pointTitle?: string } | undefined)?.pointTitle ||
							"",
					),
				})
			) {
				return { entry: null, ghostPointId: pointId || null };
			}
			return { entry: leanEntryFromChunk(chunk), ghostPointId: null };
		}
		if (kind === "pdf") {
			const task = buildLegacyPdfTaskFromPointSnapshot(snapshot);
			if (
				isIRInternalScheduleSourcePath(task.pdfPath) ||
				shouldExcludeScheduleItemBySource({
					sourceFile: task.pdfPath,
					title: task.title,
				})
			) {
				return { entry: null, ghostPointId: pointId || null };
			}
			return { entry: leanEntryFromPdfTask(task), ghostPointId: null };
		}
		if (kind === "epub") {
			const task = buildLegacyEpubTaskFromPointSnapshot(snapshot);
			if (
				isIRInternalScheduleSourcePath(task.epubFilePath) ||
				shouldExcludeScheduleItemBySource({
					sourceFile: task.epubFilePath,
					title: task.title,
				})
			) {
				return { entry: null, ghostPointId: pointId || null };
			}
			return { entry: leanEntryFromEpubTask(task), ghostPointId: null };
		}
		return { entry: null, ghostPointId: null };
	}

	private async buildIndexStore(): Promise<IRScheduleIndexStore> {
		const startedAt = Date.now();
		await this.pointStorage.initialize();
		// 维修/强制重建路径：全量快照仅此入口；分批让出主线程。
		const snapshots = await this.pointStorage.listPointSnapshots({
			reason: "schedule-index-maintenance",
		});
		const entries: IRScheduleLeanEntry[] = [];
		const seenIds = new Set<string>();
		const ghostPointIds: string[] = [];

		await runIdleBatchedTasks(
			snapshots,
			async (snapshot) => {
				const { entry, ghostPointId } = this.leanEntryFromSnapshot(snapshot);
				if (ghostPointId) {
					ghostPointIds.push(ghostPointId);
				}
				if (entry?.id && !seenIds.has(entry.id)) {
					entries.push(entry);
					seenIds.add(entry.id);
				}
			},
			{ chunkSize: 24, budgetMs: 12 },
		);

		if (ghostPointIds.length > 0) {
			scheduleIRDeckGhostPointCleanup(this.app, ghostPointIds);
		}

		await Promise.all([
			this.pdfService.initialize(),
			this.epubService.initialize(),
		]);
		for (const task of await this.pdfService.getAllTasks()) {
			const entry = leanEntryFromPdfTask(task);
			if (!entry.id || seenIds.has(entry.id)) {
				continue;
			}
			entries.push(entry);
			seenIds.add(entry.id);
		}
		for (const task of await this.epubService.getAllTasks()) {
			const entry = leanEntryFromEpubTask(task);
			if (!entry.id || seenIds.has(entry.id)) {
				continue;
			}
			entries.push(entry);
			seenIds.add(entry.id);
		}

		const scheduleFingerprint =
			buildScheduleFingerprintFromLeanEntries(entries);
		const externalTasksRevision = buildExternalBookmarkTasksRevision(
			entries
				.filter((entry) => entry.kind === "pdf" || entry.kind === "epub")
				.map((entry) => ({
					id: entry.id,
					updatedAt: Date.parse(entry.updatedAt) || undefined,
				})),
		);
		const pointFilesRevision =
			await this.pointStorage.getPointFilesIndexRevision();
		const store: IRScheduleIndexStore = {
			version: IR_SCHEDULE_INDEX_LEAN_VERSION,
			updatedAt: new Date().toISOString(),
			pointFilesRevision,
			externalTasksRevision,
			scheduleFingerprint,
			entries,
		};
		this.memoryStore = store;
		await this.writeDiskStore(store);
		logger.info("[IRScheduleIndexService] lean schedule index rebuilt", {
			entries: entries.length,
			durationMs: Date.now() - startedAt,
		});
		return store;
	}
}

const scheduleIndexServiceByApp = new WeakMap<App, IRScheduleIndexService>();

export function getSharedIRScheduleIndexService(
	app: App,
): IRScheduleIndexService {
	let service = scheduleIndexServiceByApp.get(app);
	if (!service) {
		service = new IRScheduleIndexService(app);
		scheduleIndexServiceByApp.set(app, service);
	}
	return service;
}
