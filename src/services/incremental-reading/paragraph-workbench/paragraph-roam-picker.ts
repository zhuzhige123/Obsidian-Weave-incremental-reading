import type { App } from "obsidian";
import { yieldToMainThread } from "../../../utils/idle-task-queue";
import { createParagraphWorkbenchSession } from "./paragraph-content-providers";
import {
	paragraphRoamHistoryKey,
	type ParagraphRoamHistoryEntry,
} from "./paragraph-roam-history";
import {
	listParagraphRoamCandidateFiles,
	normalizeParagraphRoamScope,
	type ParagraphRoamScope,
} from "./paragraph-roam-scope";
import type { ParagraphWorkbenchOpenInput } from "./types";

export type ParagraphRoamPick = ParagraphRoamHistoryEntry;

export interface PickRandomParagraphRoamOptions {
	scope: ParagraphRoamScope;
	excludeDataRoot?: string;
	/** Avoid immediately re-picking the same note when possible. */
	excludeSourcePath?: string;
	/** Hard-exclude these path+segment stops (session seen / current). Skip file if none left. */
	excludeKeys?: ReadonlySet<string>;
	/** Max files to try reading before giving up. */
	maxAttempts?: number;
	shouldCancel?: () => boolean;
}

function shuffleInPlace<T>(items: T[]): T[] {
	for (let index = items.length - 1; index > 0; index -= 1) {
		const swapIndex = Math.floor(Math.random() * (index + 1));
		const tmp = items[index];
		items[index] = items[swapIndex];
		items[swapIndex] = tmp;
	}
	return items;
}

/**
 * Cross-file random paragraph pick.
 * Strategy: shuffle candidate paths → read one file at a time → random segment.
 * Does not create IR reading points.
 */
export async function pickRandomParagraphRoam(
	app: App,
	options: PickRandomParagraphRoamOptions,
): Promise<ParagraphRoamPick | null> {
	const scope = normalizeParagraphRoamScope(options.scope);
	const candidates = listParagraphRoamCandidateFiles(app, scope, {
		excludeDataRoot: options.excludeDataRoot,
		excludeSourcePath: options.excludeSourcePath,
	});
	if (candidates.length === 0) {
		return null;
	}

	const order = shuffleInPlace(candidates.slice());
	const maxAttempts = Math.max(
		1,
		Math.min(order.length, Math.floor(options.maxAttempts ?? 24)),
	);

	for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
		if (options.shouldCancel?.()) {
			return null;
		}
		const file = order[attempt];
		if (!file) {
			break;
		}
		const session = await createParagraphWorkbenchSession(app, {
			sourceType: "markdown",
			sourcePath: file.path,
		});
		if (session && session.segments.length > 0) {
			const indices = session.segments.map((_, index) => index);
			// Hard skip: never fall back to already-excluded segments (session dedup).
			const pool = options.excludeKeys?.size
				? indices.filter(
						(segmentIndex) =>
							!options.excludeKeys!.has(
								paragraphRoamHistoryKey({
									sourcePath: file.path,
									segmentIndex,
								}),
							),
					)
				: indices;
			if (pool.length === 0) {
				continue;
			}
			const segmentIndex = pool[Math.floor(Math.random() * pool.length)];
			if (typeof segmentIndex !== "number") {
				continue;
			}
			return {
				sourcePath: file.path,
				segmentIndex,
			};
		}
		if (attempt % 3 === 2) {
			await yieldToMainThread();
		}
	}
	return null;
}

export function buildParagraphRoamOpenInput(
	pick: ParagraphRoamPick,
	scope: ParagraphRoamScope,
	roamMode: "context" | "vault" = "context",
): ParagraphWorkbenchOpenInput {
	return {
		sourceType: "markdown",
		sourcePath: pick.sourcePath,
		segmentIndex: pick.segmentIndex,
		roamScope: normalizeParagraphRoamScope(scope),
		roamNavigation: true,
		roamMode,
	};
}
