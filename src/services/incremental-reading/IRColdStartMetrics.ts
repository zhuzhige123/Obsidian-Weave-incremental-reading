/**
 * 冷启动/首屏可观测指标：供回归日志与测试断言。
 * 不持久化；进程内累计，测试可 reset。
 */

/** 打开月历壳可交互的目标上限（毫秒）。 */
export const IR_SHELL_READY_SLO_MS = 3_000;

/** 打开路径允许的全量 snapshot 扫描次数（应为 0）。 */
export const IR_OPEN_PATH_SNAPSHOT_READ_SLO = 0;

export interface IRColdStartMetricSnapshot {
	shellReadyMs: number | null;
	bgRebuildMs: number | null;
	snapshotReads: number;
	lastShellSource: string | null;
}

let shellReadyMs: number | null = null;
let bgRebuildMs: number | null = null;
let snapshotReads = 0;
let lastShellSource: string | null = null;

export function resetIRColdStartMetrics(): void {
	shellReadyMs = null;
	bgRebuildMs = null;
	snapshotReads = 0;
	lastShellSource = null;
}

export function recordShellReady(
	durationMs: number,
	source?: string | null,
): void {
	shellReadyMs = Math.max(0, Math.round(durationMs));
	if (source) {
		lastShellSource = String(source);
	}
}

export function recordBackgroundRebuild(durationMs: number): void {
	bgRebuildMs = Math.max(0, Math.round(durationMs));
}

export function recordSnapshotRead(count = 1): void {
	snapshotReads += Math.max(0, Math.floor(count));
}

export function getIRColdStartMetrics(): IRColdStartMetricSnapshot {
	return {
		shellReadyMs,
		bgRebuildMs,
		snapshotReads,
		lastShellSource,
	};
}

/** 测试/回归：壳就绪是否满足 SLO（未记录时视为未通过）。 */
export function isShellReadyWithinSlo(
	limitMs: number = IR_SHELL_READY_SLO_MS,
): boolean {
	if (shellReadyMs == null) {
		return false;
	}
	return shellReadyMs <= limitMs;
}

/** 测试/回归：打开路径是否发生了全量 snapshot 扫描。 */
export function isOpenPathSnapshotReadWithinSlo(
	limit: number = IR_OPEN_PATH_SNAPSHOT_READ_SLO,
): boolean {
	return snapshotReads <= limit;
}
