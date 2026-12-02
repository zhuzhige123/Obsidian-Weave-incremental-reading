import { type App, normalizePath } from "obsidian";
import type { Card } from "../../data/types";
import type {
	IRBlock,
	IRBlockMeta,
	IRChunkFileData,
	IRPriority,
} from "../../types/ir-types";
import {
	buildPointWriteCardStub,
	readCardPointKind,
	resolveCardSourceDocumentPath,
} from "../../utils/ir-card-point-access";
import { logger } from "../../utils/logger";
import { resolveAssociatedNotePaths } from "./IRAssociatedNoteSignals";
import {
	type IREpubBookmarkTask,
	IREpubBookmarkTaskService,
	isEpubBookmarkTaskId,
} from "./IREpubBookmarkTaskService";
import { resolveExternalBookmarkTaskKind } from "./IRLinkedNotePolicy";
import {
	type IRPdfBookmarkTask,
	IRPdfBookmarkTaskService,
	isPdfBookmarkTaskId,
} from "./IRPdfBookmarkTaskService";
import {
	getSharedIRPointStorageService,
} from "./IRPointStorageService";
import {
	IRPointTagService,
	normalizeReadingPointTags,
} from "./IRPointTagService";
import { IRStorageService } from "./IRStorageService";
import {
	isManagedIrObsidianBlockId,
	normalizeObsidianBlockId,
	removeManagedIrBlockIdsFromSourceFile,
	resolveManagedIrBlockIdFromReadingPointMeta,
} from "./paragraph-workbench/paragraph-block-reference";

interface ManagedIrSourceBlockCleanup {
	sourcePath: string;
	blockId: string;
}

export type IRPointWriteKind = "block" | "chunk" | "pdf" | "epub";

export interface IRPointWriteResult {
	kind: IRPointWriteKind;
	sourceDocumentPath?: string;
}

export interface IRPdfPointCreateInput {
	topicId?: string;
	deckId?: string;
	materialId?: string;
	pdfPath: string;
	title: string;
	link: string;
	annotationId?: string;
	priorityUi?: number;
	sourceSequenceGroup?: string;
	sourceSequenceOrder?: number;
	sourceSequenceLocked?: boolean;
	sourceSequenceAnchorDateKey?: string;
}

export interface IREpubPointCreateInput {
	topicId?: string;
	deckId?: string;
	epubFilePath: string;
	sourceId?: string;
	title: string;
	tocHref: string;
	tocLevel: number;
	priorityUi?: number;
	sourceSequenceGroup?: string;
	sourceSequenceOrder?: number;
	sourceSequenceLocked?: boolean;
	sourceSequenceAnchorDateKey?: string;
}

export interface IREpubBatchPointCreateInput extends IREpubPointCreateInput {
	nextRepDate?: number;
}

export interface IRPointDeleteInput {
	id: string;
	kind?: IRPointWriteKind;
}

export interface IRPointWriteTarget {
	id: string;
	kind?: IRPointWriteKind;
	sourceDocumentPath?: string;
}

type IRBlockWithMeta = IRBlock & { meta?: Partial<IRBlockMeta> };

function normalizeCardSourceDocumentPath(card: Card): string | undefined {
	const rawPath = resolveCardSourceDocumentPath(card);
	return rawPath ? normalizePath(rawPath) : undefined;
}

function resolveLegacyPriority(priority: number): IRPriority {
	if (priority >= 6) return 1;
	if (priority >= 4) return 2;
	return 3;
}

function normalizeDeckIds(deckIds: string[]): string[] {
	return Array.from(
		new Set(
			(Array.isArray(deckIds) ? deckIds : [])
				.map((deckId) => String(deckId || "").trim())
				.filter(Boolean),
		),
	);
}

function isIncrementalReadingPointId(
	id: string,
	kind?: IRPointWriteKind,
): boolean {
	const normalizedId = String(id || "").trim();
	if (!normalizedId) {
		return false;
	}
	if (kind === "chunk" || kind === "block") {
		return true;
	}
	return /^chunk-[a-z0-9-]+$/i.test(normalizedId);
}

function resolveExternalBookmarkKind(
	card: Card,
	target?: IRPointWriteTarget,
): "pdf" | "epub" | null {
	if (target?.kind === "pdf" || target?.kind === "epub") {
		return target.kind;
	}

	return resolveExternalBookmarkTaskKind({
		id: card.uuid,
		sourceFile:
			target?.sourceDocumentPath ||
			normalizeCardSourceDocumentPath(card) ||
			card.sourceFile,
	});
}

function buildCardLikeTarget(target: IRPointWriteTarget): Card {
	return buildPointWriteCardStub({
		id: target.id,
		kind:
			target.kind === "block" || target.kind === "chunk"
				? target.kind
				: undefined,
		sourceDocumentPath: target.sourceDocumentPath,
	});
}

function applyBlockTagGroup(block: IRBlock, tagGroupId: string): void {
	block.tagGroupId = tagGroupId;
	const extendedBlock = block as IRBlockWithMeta;
	if (extendedBlock.meta) {
		extendedBlock.meta = {
			...extendedBlock.meta,
			tagGroup: tagGroupId,
		};
	}
}

export class IRPointWriteService {
	private readonly storage: IRStorageService;
	private readonly pdfService: IRPdfBookmarkTaskService;
	private readonly epubService: IREpubBookmarkTaskService;
	private readonly pointTagService: IRPointTagService;

	constructor(private readonly app: App) {
		this.storage = new IRStorageService(app);
		this.pdfService = new IRPdfBookmarkTaskService(app);
		this.epubService = new IREpubBookmarkTaskService(app);
		this.pointTagService = new IRPointTagService(app);
	}

	async createPdfPoint(
		input: IRPdfPointCreateInput,
	): Promise<IRPdfBookmarkTask> {
		await this.pdfService.initialize();
		return await this.pdfService.createTask(input);
	}

	async createEpubPoint(
		input: IREpubPointCreateInput,
	): Promise<IREpubBookmarkTask> {
		await this.epubService.initialize();
		return await this.epubService.createTask(input);
	}

	async batchCreateEpubPoints(
		inputs: IREpubBatchPointCreateInput[],
	): Promise<IREpubBookmarkTask[]> {
		await this.epubService.initialize();
		return await this.epubService.batchCreateTasks(inputs);
	}

	async deletePointsByDeckIdentifiers(deckIds: string[]): Promise<number> {
		const normalizedDeckIds = normalizeDeckIds(deckIds);
		if (normalizedDeckIds.length === 0) {
			return 0;
		}

		await Promise.all([
			this.pdfService.initialize(),
			this.epubService.initialize(),
		]);
		const [deletedPdf, deletedEpub] = await Promise.all([
			this.pdfService.deleteTasksByDeckIdentifiers(normalizedDeckIds),
			this.epubService.deleteTasksByDeckIdentifiers(normalizedDeckIds),
		]);
		return deletedPdf + deletedEpub;
	}

	async deletePdfPointsByPaths(pdfPaths: string[]): Promise<number> {
		const normalizedPaths = Array.from(
			new Set(
				(Array.isArray(pdfPaths) ? pdfPaths : [])
					.map((path) => normalizePath(String(path || "").trim()))
					.filter(Boolean),
			),
		);
		if (normalizedPaths.length === 0) {
			return 0;
		}

		await this.pdfService.initialize();
		return await this.pdfService.deleteTasksByPdfPaths(normalizedPaths);
	}

	async deleteEpubPointsByPaths(epubPaths: string[]): Promise<number> {
		const normalizedPaths = Array.from(
			new Set(
				(Array.isArray(epubPaths) ? epubPaths : [])
					.map((path) => normalizePath(String(path || "").trim()))
					.filter(Boolean),
			),
		);
		if (normalizedPaths.length === 0) {
			return 0;
		}

		await this.epubService.initialize();
		return await this.epubService.deleteTasksByEpubPaths(normalizedPaths);
	}

	async deleteCard(card: Card): Promise<boolean> {
		return await this.deletePoint({
			id: card.uuid,
			kind: readCardPointKind(card),
		});
	}

	async deletePoint(input: IRPointDeleteInput): Promise<boolean> {
		if (isPdfBookmarkTaskId(input.id)) {
			await this.pdfService.initialize();
			return await this.pdfService.deleteTask(input.id);
		}

		if (isEpubBookmarkTaskId(input.id)) {
			await this.epubService.initialize();
			return await this.epubService.deleteTask(input.id);
		}

		await this.storage.initialize();
		const pointId = String(input.id || "").trim();
		if (!pointId) {
			return false;
		}

		if (input.kind !== "block") {
			const chunk = await this.storage.getChunkData(pointId);
			if (chunk) {
				const cleanup = this.resolveManagedIrCleanupFromChunk(chunk);
				await this.storage.deleteChunkData(pointId);
				await this.tryCleanupManagedIrSourceBlockIds(
					cleanup ? [cleanup] : [],
				);
				return true;
			}
		}

		if (input.kind !== "chunk") {
			const allBlocks = await this.storage.getAllBlocks();
			if (allBlocks[pointId]) {
				const cleanup = this.resolveManagedIrCleanupFromBlock(
					allBlocks[pointId],
				);
				await this.storage.deleteBlock(pointId);
				await this.tryCleanupManagedIrSourceBlockIds(
					cleanup ? [cleanup] : [],
				);
				return true;
			}
		}

		if (await this.storage.deleteLegacyPointById(pointId)) {
			return true;
		}

		if (isIncrementalReadingPointId(pointId, input.kind)) {
			this.storage.invalidateScheduleRuntimeCaches();
			return true;
		}

		return false;
	}

	/**
	 * Batch-delete reading points with one coalesced point-storage write pass.
	 * Used by multi-select remove/delete; single-item paths keep deletePoint().
	 */
	async deletePoints(inputs: IRPointDeleteInput[]): Promise<string[]> {
		const uniqueInputs: IRPointDeleteInput[] = [];
		const seen = new Set<string>();
		for (const input of Array.isArray(inputs) ? inputs : []) {
			const pointId = String(input?.id || "").trim();
			if (!pointId || seen.has(pointId)) {
				continue;
			}
			seen.add(pointId);
			uniqueInputs.push({ ...input, id: pointId });
		}
		if (uniqueInputs.length === 0) {
			return [];
		}

		await this.storage.initialize();
		const pendingCleanups = new Map<string, ManagedIrSourceBlockCleanup>();
		const needsLegacyBlockLookup = uniqueInputs.some(
			(input) =>
				!isPdfBookmarkTaskId(input.id) &&
				!isEpubBookmarkTaskId(input.id) &&
				input.kind !== "pdf" &&
				input.kind !== "epub" &&
				input.kind !== "chunk",
		);
		const allBlocks = needsLegacyBlockLookup
			? await this.storage.getAllBlocks()
			: null;
		for (const input of uniqueInputs) {
			if (
				isPdfBookmarkTaskId(input.id) ||
				isEpubBookmarkTaskId(input.id) ||
				input.kind === "pdf" ||
				input.kind === "epub"
			) {
				continue;
			}
			if (input.kind !== "block") {
				const chunk = await this.storage.getChunkData(input.id);
				const cleanup = this.resolveManagedIrCleanupFromChunk(chunk);
				if (cleanup) {
					pendingCleanups.set(input.id, cleanup);
					continue;
				}
			}
			if (allBlocks) {
				const cleanup = this.resolveManagedIrCleanupFromBlock(
					allBlocks[input.id],
				);
				if (cleanup) {
					pendingCleanups.set(input.id, cleanup);
				}
			}
		}

		const deleted = await this.storage.deleteLegacyPointsByIds(
			uniqueInputs.map((input) => input.id),
		);
		const removedIds: string[] = [];
		let softSuccess = false;
		for (const input of uniqueInputs) {
			if (deleted.has(input.id)) {
				removedIds.push(input.id);
				continue;
			}
			if (isIncrementalReadingPointId(input.id, input.kind)) {
				softSuccess = true;
				removedIds.push(input.id);
			}
		}
		if (softSuccess) {
			this.storage.invalidateScheduleRuntimeCaches();
		}

		const cleanups = removedIds
			.map((id) => pendingCleanups.get(id))
			.filter((entry): entry is ManagedIrSourceBlockCleanup => Boolean(entry));
		await this.tryCleanupManagedIrSourceBlockIds(cleanups);

		return removedIds;
	}

	private resolveManagedIrCleanupFromChunk(
		chunk: IRChunkFileData | null | undefined,
	): ManagedIrSourceBlockCleanup | null {
		if (!chunk) {
			return null;
		}
		const sourcePath = normalizePath(String(chunk.filePath || "").trim());
		const blockId = resolveManagedIrBlockIdFromReadingPointMeta(chunk.meta);
		if (!sourcePath || !blockId) {
			return null;
		}
		return { sourcePath, blockId };
	}

	private resolveManagedIrCleanupFromBlock(
		block: IRBlock | null | undefined,
	): ManagedIrSourceBlockCleanup | null {
		if (!block) {
			return null;
		}
		const sourcePath = normalizePath(String(block.filePath || "").trim());
		const fromMeta = resolveManagedIrBlockIdFromReadingPointMeta({
			resumeLink: (block as IRBlockWithMeta).meta?.resumeLink,
			notes: block.notes,
		});
		const fromId = isManagedIrObsidianBlockId(block.id)
			? normalizeObsidianBlockId(block.id)
			: null;
		const blockId = fromMeta || fromId;
		if (!sourcePath || !blockId) {
			return null;
		}
		return { sourcePath, blockId };
	}

	private async tryCleanupManagedIrSourceBlockIds(
		targets: ManagedIrSourceBlockCleanup[],
	): Promise<void> {
		if (targets.length === 0) {
			return;
		}
		const byPath = new Map<string, Set<string>>();
		for (const target of targets) {
			const sourcePath = normalizePath(String(target.sourcePath || "").trim());
			const blockId = normalizeObsidianBlockId(target.blockId);
			if (!sourcePath || !blockId || !isManagedIrObsidianBlockId(blockId)) {
				continue;
			}
			const bucket = byPath.get(sourcePath) ?? new Set<string>();
			bucket.add(blockId);
			byPath.set(sourcePath, bucket);
		}
		for (const [sourcePath, blockIds] of byPath.entries()) {
			try {
				await removeManagedIrBlockIdsFromSourceFile(
					this.app,
					sourcePath,
					Array.from(blockIds),
				);
			} catch (error) {
				logger.warn(
					`[IRPointWriteService] Failed to clean managed IR block id(s) from ${sourcePath}`,
					error,
				);
			}
		}
	}

	async updatePointTags(
		target: IRPointWriteTarget,
		tags: string[],
	): Promise<IRPointWriteResult | null> {
		return await this.updateTags(buildCardLikeTarget(target), tags);
	}

	async updateTags(
		card: Card,
		tags: string[],
	): Promise<IRPointWriteResult | null> {
		const normalizedTags = normalizeReadingPointTags(tags);
		const pointKind = readCardPointKind(card);

		if (isPdfBookmarkTaskId(card.uuid)) {
			const updatedTask = await this.pointTagService.savePdfTaskTags(
				card.uuid,
				normalizedTags,
			);
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "pdf",
				sourceDocumentPath:
					normalizePath(String(updatedTask.pdfPath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (isEpubBookmarkTaskId(card.uuid)) {
			const updatedTask = await this.pointTagService.saveEpubTaskTags(
				card.uuid,
				normalizedTags,
			);
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "epub",
				sourceDocumentPath:
					normalizePath(String(updatedTask.epubFilePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		await this.storage.initialize();

		if (pointKind === "chunk") {
			const updatedChunk = await this.pointTagService.saveChunkTags(
				card.uuid,
				normalizedTags,
			);
			if (!updatedChunk) {
				return null;
			}
			// Dual-write YAML/chunk.tags must also land in canonical
			// point.userData.tags — calendar search resolves tags from the point.
			await getSharedIRPointStorageService(this.app).syncChunkPoint(
				updatedChunk,
				{ preserveExisting: true },
			);
			return {
				kind: "chunk",
				sourceDocumentPath:
					normalizePath(String(updatedChunk.filePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (pointKind === "block") {
			const allBlocks = await this.storage.getAllBlocks();
			const block = allBlocks[card.uuid];
			if (!block) {
				return null;
			}

			const nextGroupId =
				await this.pointTagService.matchGroupForTags(normalizedTags);
			block.tags = normalizedTags;
			applyBlockTagGroup(block, nextGroupId);

			await this.storage.saveBlock(block);
			return {
				kind: "block",
				sourceDocumentPath: normalizeCardSourceDocumentPath(card),
			};
		}

		return null;
	}

	async updatePriority(
		card: Card,
		priority: number,
	): Promise<IRPointWriteResult | null> {
		const pointKind = readCardPointKind(card);

		if (isPdfBookmarkTaskId(card.uuid)) {
			await this.pdfService.initialize();
			const updatedTask = await this.pdfService.updateTask(card.uuid, {
				priorityUi: priority,
				priorityEff: priority,
			});
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "pdf",
				sourceDocumentPath:
					normalizePath(String(updatedTask.pdfPath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (isEpubBookmarkTaskId(card.uuid)) {
			await this.epubService.initialize();
			const updatedTask = await this.epubService.updateTask(card.uuid, {
				priorityUi: priority,
				priorityEff: priority,
			});
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "epub",
				sourceDocumentPath:
					normalizePath(String(updatedTask.epubFilePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		await this.storage.initialize();

		if (pointKind === "chunk") {
			const chunk = await this.storage.getChunkData(card.uuid);
			if (!chunk) {
				return null;
			}
			chunk.priorityUi = priority;
			chunk.priorityEff = priority;
			await this.storage.saveChunkData(chunk);
			return {
				kind: "chunk",
				sourceDocumentPath:
					normalizePath(String(chunk.filePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (pointKind === "block") {
			const allBlocks = await this.storage.getAllBlocks();
			const block = allBlocks[card.uuid];
			if (!block) {
				return null;
			}
			block.priorityUi = priority;
			block.priorityEff = priority;
			block.priority = resolveLegacyPriority(priority);
			await this.storage.saveBlock(block);
			return {
				kind: "block",
				sourceDocumentPath: normalizeCardSourceDocumentPath(card),
			};
		}

		return null;
	}

	async updatePointAssociatedNotes(
		target: IRPointWriteTarget,
		notePaths: string[],
	): Promise<IRPointWriteResult | null> {
		return await this.updateAssociatedNotes(
			buildCardLikeTarget(target),
			notePaths,
			target,
		);
	}

	async updateParentPointId(
		target: IRPointWriteTarget,
		parentPointId: string | null,
	): Promise<boolean> {
		const pointId = String(target.id || "").trim();
		if (!pointId) {
			return false;
		}
		return await getSharedIRPointStorageService(this.app).updatePointParentId(
			pointId,
			parentPointId,
		);
	}

	async updateAssociatedNotes(
		card: Card,
		notePaths: string[],
		target?: IRPointWriteTarget,
	): Promise<IRPointWriteResult | null> {
		const normalizedNotePaths = resolveAssociatedNotePaths({
			associatedNotePaths: notePaths,
		});
		const primaryPath = normalizedNotePaths[0];
		const externalKind = resolveExternalBookmarkKind(card, target);

		if (!externalKind && normalizedNotePaths.length > 0) {
			return null;
		}

		let result: IRPointWriteResult | null = null;

		if (externalKind === "pdf") {
			await this.pdfService.initialize();
			const updatedTask = await this.pdfService.updateTask(card.uuid, {
				meta: {
					primaryAssociatedNotePath: primaryPath,
					associatedNotePath: primaryPath,
					associatedNotePaths: normalizedNotePaths,
				},
			});
			if (!updatedTask) {
				return null;
			}
			result = {
				kind: "pdf",
				sourceDocumentPath:
					normalizePath(String(updatedTask.pdfPath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		} else if (externalKind === "epub") {
			await this.epubService.initialize();
			const updatedTask = await this.epubService.updateTask(card.uuid, {
				meta: {
					primaryAssociatedNotePath: primaryPath,
					associatedNotePath: primaryPath,
					associatedNotePaths: normalizedNotePaths,
				},
			});
			if (!updatedTask) {
				return null;
			}
			result = {
				kind: "epub",
				sourceDocumentPath:
					normalizePath(String(updatedTask.epubFilePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		} else if (normalizedNotePaths.length > 0) {
			return null;
		}

		// 关联笔记只改元数据，不改 due / 队列分桶；禁止 invalidate 触发全量重算与选中日跳转。
		return result;
	}

	async updateEpubResumePoint(
		taskId: string,
		cfi: string,
	): Promise<IRPointWriteResult | null> {
		if (!isEpubBookmarkTaskId(taskId)) {
			return null;
		}

		await this.epubService.initialize();
		const task = await this.epubService.getTask(taskId);
		if (!task) {
			return null;
		}

		await this.epubService.setResumePoint(taskId, cfi);
		return {
			kind: "epub",
			sourceDocumentPath:
				normalizePath(String(task.epubFilePath || "").trim()) || undefined,
		};
	}

	async updateDecks(
		card: Card,
		deckIds: string[],
	): Promise<IRPointWriteResult | null> {
		const normalizedDeckIds = normalizeDeckIds(deckIds).slice(0, 1);
		const pointKind = readCardPointKind(card);

		if (isPdfBookmarkTaskId(card.uuid)) {
			await this.pdfService.initialize();
			const primaryDeckId = normalizedDeckIds[0] || "";
			const updatedTask = await this.pdfService.updateTask(card.uuid, {
				topicId: primaryDeckId,
				deckId: primaryDeckId,
			});
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "pdf",
				sourceDocumentPath:
					normalizePath(String(updatedTask.pdfPath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (isEpubBookmarkTaskId(card.uuid)) {
			await this.epubService.initialize();
			const primaryDeckId = normalizedDeckIds[0] || "";
			const updatedTask = await this.epubService.updateTask(card.uuid, {
				topicId: primaryDeckId,
				deckId: primaryDeckId,
			});
			if (!updatedTask) {
				return null;
			}
			return {
				kind: "epub",
				sourceDocumentPath:
					normalizePath(String(updatedTask.epubFilePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		await this.storage.initialize();

		if (pointKind === "chunk") {
			await this.storage.updateChunkDecks(card.uuid, normalizedDeckIds);
			const chunk = await this.storage.getChunkData(card.uuid);
			return {
				kind: "chunk",
				sourceDocumentPath:
					normalizePath(String(chunk?.filePath || "").trim()) ||
					normalizeCardSourceDocumentPath(card),
			};
		}

		if (pointKind === "block") {
			const allDecks = await this.storage.getAllDecks();
			const currentDeckIds = Object.values(allDecks)
				.filter(
					(deck) =>
						Array.isArray(deck.blockIds) && deck.blockIds.includes(card.uuid),
				)
				.map((deck) => String(deck.id || deck.path || "").trim())
				.filter(Boolean);
			const currentDeckSet = new Set(currentDeckIds);
			const nextDeckSet = new Set(normalizedDeckIds);

			for (const deckId of currentDeckIds) {
				if (!nextDeckSet.has(deckId)) {
					await this.storage.removeBlocksFromDeck(deckId, [card.uuid]);
				}
			}

			for (const deckId of normalizedDeckIds) {
				if (!currentDeckSet.has(deckId)) {
					await this.storage.addBlocksToDeck(deckId, [card.uuid]);
				}
			}

			return {
				kind: "block",
				sourceDocumentPath: normalizeCardSourceDocumentPath(card),
			};
		}

		return null;
	}
}
