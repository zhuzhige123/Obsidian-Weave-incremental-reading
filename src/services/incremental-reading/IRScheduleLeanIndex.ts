import type { IRBlock, IRChunkFileData } from "../../types/ir-types";
import { getChunkTopicIds, getTaskTopicId } from "../../utils/ir-topic-compat";
import { hashStableValue } from "./IRScheduleFingerprint";
import type { IREpubBookmarkTask } from "./IREpubBookmarkTaskService";
import type { IRPdfBookmarkTask } from "./IRPdfBookmarkTaskService";

export interface IRScheduleIndexSources {
	chunks: IRChunkFileData[];
	blocks: IRBlock[];
	pdfTasks: IRPdfBookmarkTask[];
	epubTasks: IREpubBookmarkTask[];
	scheduleFingerprint: string;
	generatedAt: number;
	fromCache: boolean;
}

/** 瘦 schedule 索引版本：磁盘只存 lean entries。 */
export const IR_SCHEDULE_INDEX_LEAN_VERSION = "1.2.0";

export type IRScheduleLeanKind = "chunk" | "pdf" | "epub";

export interface IRScheduleLeanEntry {
	id: string;
	kind: IRScheduleLeanKind;
	deckId: string;
	nextRepDate: number;
	status: string;
	title: string;
	sourcePath: string;
	updatedAt: string;
	priority: number;
	intervalDays: number;
}

export function buildScheduleFingerprintFromLeanEntries(
	entries: IRScheduleLeanEntry[],
): string {
	const signals = entries
		.map((entry) => ({
			id: entry.id,
			kind: entry.kind,
			deckId: entry.deckId,
			nextRepDate: entry.nextRepDate,
			status: entry.status,
			priority: entry.priority,
			intervalDays: entry.intervalDays,
		}))
		.sort((left, right) => left.id.localeCompare(right.id));
	return hashStableValue({ leanSignals: signals });
}

export function leanEntryFromChunk(chunk: IRChunkFileData): IRScheduleLeanEntry {
	const id = String(chunk.chunkId || "").trim();
	const deckId = String(getChunkTopicIds(chunk)[0] || "").trim();
	const title = String(
		(chunk.meta as { pointTitle?: string } | undefined)?.pointTitle || "",
	).trim();
	return {
		id,
		kind: "chunk",
		deckId,
		nextRepDate: Number(chunk.nextRepDate || 0),
		status: String(chunk.scheduleStatus || "new"),
		title,
		sourcePath: String(chunk.filePath || "").trim(),
		updatedAt: new Date().toISOString(),
		priority: Number(chunk.priorityEff ?? chunk.priorityUi ?? 5),
		intervalDays: Math.max(1, Number(chunk.intervalDays || 1)),
	};
}

export function leanEntryFromPdfTask(
	task: IRPdfBookmarkTask,
): IRScheduleLeanEntry {
	return {
		id: String(task.id || "").trim(),
		kind: "pdf",
		deckId: String(getTaskTopicId(task) || "").trim(),
		nextRepDate: Number(task.nextRepDate || 0),
		status: String(task.status || "new"),
		title: String(task.title || "").trim(),
		sourcePath: String(task.pdfPath || "").trim(),
		updatedAt: new Date().toISOString(),
		priority: Number(task.priorityUi ?? task.priorityEff ?? 5),
		intervalDays: Math.max(1, Number(task.intervalDays || 1)),
	};
}

export function leanEntryFromEpubTask(
	task: IREpubBookmarkTask,
): IRScheduleLeanEntry {
	return {
		id: String(task.id || "").trim(),
		kind: "epub",
		deckId: String(getTaskTopicId(task) || "").trim(),
		nextRepDate: Number(task.nextRepDate || 0),
		status: String(task.status || "new"),
		title: String(task.title || "").trim(),
		sourcePath: String(task.epubFilePath || "").trim(),
		updatedAt: new Date().toISOString(),
		priority: Number(task.priorityUi ?? task.priorityEff ?? 5),
		intervalDays: Math.max(1, Number(task.intervalDays || 1)),
	};
}

export function leanEntriesFromFatSources(input: {
	chunks?: IRChunkFileData[];
	pdfTasks?: IRPdfBookmarkTask[];
	epubTasks?: IREpubBookmarkTask[];
}): IRScheduleLeanEntry[] {
	const entries: IRScheduleLeanEntry[] = [];
	const seen = new Set<string>();
	for (const chunk of input.chunks || []) {
		const entry = leanEntryFromChunk(chunk);
		if (!entry.id || seen.has(entry.id)) {
			continue;
		}
		seen.add(entry.id);
		entries.push(entry);
	}
	for (const task of input.pdfTasks || []) {
		const entry = leanEntryFromPdfTask(task);
		if (!entry.id || seen.has(entry.id)) {
			continue;
		}
		seen.add(entry.id);
		entries.push(entry);
	}
	for (const task of input.epubTasks || []) {
		const entry = leanEntryFromEpubTask(task);
		if (!entry.id || seen.has(entry.id)) {
			continue;
		}
		seen.add(entry.id);
		entries.push(entry);
	}
	return entries;
}

function stubChunkFromLean(entry: IRScheduleLeanEntry): IRChunkFileData {
	const deckIds = entry.deckId ? [entry.deckId] : [];
	return {
		chunkId: entry.id,
		sourceId: "",
		filePath: entry.sourcePath,
		topicIds: deckIds,
		deckIds,
		priorityUi: entry.priority,
		priorityEff: entry.priority,
		intervalDays: entry.intervalDays,
		nextRepDate: entry.nextRepDate,
		scheduleStatus: entry.status as IRChunkFileData["scheduleStatus"],
		stats: {
			reviewCount: 0,
			lapseCount: 0,
			totalReadingTime: 0,
		} as unknown as IRChunkFileData["stats"],
		meta: {
			pointTitle: entry.title,
		} as IRChunkFileData["meta"],
		createdAt: 0,
		updatedAt: 0,
	};
}

function stubPdfFromLean(entry: IRScheduleLeanEntry): IRPdfBookmarkTask {
	return {
		id: entry.id,
		title: entry.title,
		pdfPath: entry.sourcePath,
		link: "",
		status: entry.status as IRPdfBookmarkTask["status"],
		nextRepDate: entry.nextRepDate,
		priorityUi: entry.priority,
		priorityEff: entry.priority,
		intervalDays: entry.intervalDays,
		topicId: entry.deckId || undefined,
		deckId: entry.deckId || undefined,
		stats: {},
		meta: {},
		createdAt: 0,
		updatedAt: 0,
	} as unknown as IRPdfBookmarkTask;
}

function stubEpubFromLean(entry: IRScheduleLeanEntry): IREpubBookmarkTask {
	return {
		id: entry.id,
		title: entry.title,
		epubFilePath: entry.sourcePath,
		tocHref: "",
		tocLevel: 0,
		status: entry.status as IREpubBookmarkTask["status"],
		nextRepDate: entry.nextRepDate,
		priorityUi: entry.priority,
		priorityEff: entry.priority,
		intervalDays: entry.intervalDays,
		topicId: entry.deckId || undefined,
		deckId: entry.deckId || undefined,
		stats: {},
		meta: {},
		createdAt: 0,
		updatedAt: 0,
	} as unknown as IREpubBookmarkTask;
}

/** 将瘦条目展开为兼容旧 API 的 schedule sources（供 due/hydrate 使用）。 */
export function scheduleSourcesFromLeanEntries(
	entries: IRScheduleLeanEntry[],
	options: {
		scheduleFingerprint: string;
		generatedAt: number;
		fromCache?: boolean;
	},
): IRScheduleIndexSources {
	const chunks: IRChunkFileData[] = [];
	const pdfTasks: IRPdfBookmarkTask[] = [];
	const epubTasks: IREpubBookmarkTask[] = [];
	const blocks: IRBlock[] = [];

	for (const entry of entries) {
		if (!entry.id) {
			continue;
		}
		if (entry.kind === "chunk") {
			chunks.push(stubChunkFromLean(entry));
		} else if (entry.kind === "pdf") {
			pdfTasks.push(stubPdfFromLean(entry));
		} else if (entry.kind === "epub") {
			epubTasks.push(stubEpubFromLean(entry));
		}
	}

	return {
		chunks,
		blocks,
		pdfTasks,
		epubTasks,
		scheduleFingerprint: options.scheduleFingerprint,
		generatedAt: options.generatedAt,
		fromCache: options.fromCache !== false,
	};
}

export function normalizeLeanEntry(raw: unknown): IRScheduleLeanEntry | null {
	if (!raw || typeof raw !== "object") {
		return null;
	}
	const candidate = raw as Partial<IRScheduleLeanEntry>;
	const id = String(candidate.id || "").trim();
	const kind = String(candidate.kind || "").trim() as IRScheduleLeanKind;
	if (!id || (kind !== "chunk" && kind !== "pdf" && kind !== "epub")) {
		return null;
	}
	return {
		id,
		kind,
		deckId: String(candidate.deckId || "").trim(),
		nextRepDate: Number(candidate.nextRepDate || 0),
		status: String(candidate.status || "new").trim() || "new",
		title: String(candidate.title || "").trim(),
		sourcePath: String(candidate.sourcePath || "").trim(),
		updatedAt:
			typeof candidate.updatedAt === "string" && candidate.updatedAt.trim()
				? candidate.updatedAt
				: new Date().toISOString(),
		priority: Number(candidate.priority ?? 5),
		intervalDays: Math.max(1, Number(candidate.intervalDays || 1)),
	};
}
