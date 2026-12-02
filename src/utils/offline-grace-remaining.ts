const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days remaining until offline-available window ends (ceil), never negative. */
export function getOfflineGraceRemainingDays(expiresAtMs: number, nowMs = Date.now()): number {
	return Math.max(0, Math.ceil((expiresAtMs - nowMs) / DAY_MS));
}