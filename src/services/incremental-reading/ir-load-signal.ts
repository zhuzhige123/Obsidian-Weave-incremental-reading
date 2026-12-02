/**
 * Implicit load / output signal L used by tag-group learning after a reading action.
 * L = 0.5 * L_time + 0.5 * L_actions, each clamped to [0, 1].
 */
export function calculateLoadSignal(
	readingTimeSeconds: number,
	createdCardCount = 0,
	createdExtractCount = 0,
	createdNoteCount = 0,
): number {
	const tRef = 120;
	const lTime = Math.max(
		0,
		Math.min(1, Math.log(1 + readingTimeSeconds) / Math.log(1 + tRef)),
	);

	const wCard = 0.35;
	const wExtract = 0.25;
	const wNote = 0.4;
	const lActions = Math.max(
		0,
		Math.min(
			1,
			wCard * createdCardCount +
				wExtract * createdExtractCount +
				wNote * createdNoteCount,
		),
	);

	return 0.5 * lTime + 0.5 * lActions;
}
