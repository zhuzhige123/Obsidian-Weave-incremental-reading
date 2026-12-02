import type { App } from "obsidian";
import type { IRBlock } from "../../../types/ir-types";
import { getLocalTodayDateKey } from "../IRScheduleRefreshService";
import { IRStorageService } from "../IRStorageService";

export interface ParagraphTopicQueueProgress {
	queueDone: number;
	queueTotal: number;
}

function isBlockDueToday(block: IRBlock, todayKey: string): boolean {
	if (block.state === "new") {
		return true;
	}
	if (!block.nextReview) {
		return false;
	}
	const reviewDate = String(block.nextReview).split("T")[0];
	return reviewDate <= todayKey;
}

export async function resolveTopicQueueProgress(
	app: App,
	topicId: string,
): Promise<ParagraphTopicQueueProgress | null> {
	const normalizedTopicId = String(topicId || "").trim();
	if (!normalizedTopicId) {
		return null;
	}

	const storage = new IRStorageService(app);
	await storage.initialize();
	const deck = await storage.getDeckById(normalizedTopicId);
	if (!deck) {
		return null;
	}

	const blockIdSet = new Set(deck.blockIds || []);
	const todayKey = getLocalTodayDateKey();
	const dueBlocks: IRBlock[] = [];

	if (blockIdSet.size > 0) {
		const allBlocks = await storage.getAllBlocks();
		for (const blockId of blockIdSet) {
			const block = allBlocks[blockId];
			if (block && isBlockDueToday(block, todayKey)) {
				dueBlocks.push(block);
			}
		}
	} else {
		const deckPath = String(deck.path || normalizedTopicId).trim();
		const allBlocks = Object.values(await storage.getAllBlocks());
		for (const block of allBlocks) {
			if (block.deckPath !== normalizedTopicId && block.deckPath !== deckPath) {
				continue;
			}
			if (isBlockDueToday(block, todayKey)) {
				dueBlocks.push(block);
			}
		}
	}

	// Same completion truth as calendar materials list.
	const completedToday = new Set(
		((await storage.getCalendarProgress())[todayKey] || [])
			.map((id) => String(id || "").trim())
			.filter(Boolean),
	);

	const queueTotal = dueBlocks.length;
	const queueDone = dueBlocks.filter((block) =>
		completedToday.has(String(block.id || "").trim()),
	).length;
	return { queueDone, queueTotal };
}
