/**
 * Legacy V3 scheduler entry was removed from the production path.
 * Keep `calculateLoadSignal` re-exported so any stale import still resolves.
 * Prefer importing from `./ir-load-signal` directly.
 */
export { calculateLoadSignal } from "./ir-load-signal";
