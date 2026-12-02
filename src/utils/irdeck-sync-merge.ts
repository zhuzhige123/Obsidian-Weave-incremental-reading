import type {
	IRPoint,
	IRPointDeckRecord,
	IRPointFileData,
} from "../types/ir-point-storage-types";
import type { IRTagGroup, IRTagGroupProfile } from "../types/ir-types";
import { stableStringifyForMerge } from "./stable-json-stringify";

function parseTimestampMs(value: string | number | undefined | null): number {
	if (typeof value === "number" && Number.isFinite(value) && value > 0) {
		return value;
	}
	if (typeof value === "string" && value.trim()) {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed) && parsed > 0) {
			return parsed;
		}
	}
	return 0;
}

/** 文件级时间戳不参与语义比较，避免假冲突。 */
export function stripIrdeckFileStamp(data: IRPointFileData): Omit<
	IRPointFileData,
	"updatedAt"
> {
	const { updatedAt: _ignored, ...rest } = data;
	return rest;
}

export function irdeckPayloadsSemanticallyEqual(
	left: IRPointFileData,
	right: IRPointFileData,
): boolean {
	return (
		stableStringifyForMerge(stripIrdeckFileStamp(left)) ===
		stableStringifyForMerge(stripIrdeckFileStamp(right))
	);
}

export function getIRPointSemanticVersionMs(point: IRPoint): number {
	return Math.max(
		parseTimestampMs(point.timestamps?.updatedAt),
		parseTimestampMs(point.timestamps?.createdAt),
		parseTimestampMs(point.timestamps?.lastInteractionAt),
		parseTimestampMs(point.schedule?.lastReviewedAt),
		parseTimestampMs(point.schedule?.nextReviewAt),
	);
}

export function pickNewerIRPoint(left: IRPoint, right: IRPoint): IRPoint {
	const leftVersion = getIRPointSemanticVersionMs(left);
	const rightVersion = getIRPointSemanticVersionMs(right);
	if (leftVersion !== rightVersion) {
		return leftVersion >= rightVersion ? left : right;
	}
	const leftFp = stableStringifyForMerge(left);
	const rightFp = stableStringifyForMerge(right);
	if (leftFp === rightFp) {
		return left;
	}
	return leftFp.localeCompare(rightFp) >= 0 ? left : right;
}

function pickNewerByUpdatedAt<T extends { updatedAt?: string }>(
	left: T,
	right: T,
): T {
	const leftMs = parseTimestampMs(left.updatedAt);
	const rightMs = parseTimestampMs(right.updatedAt);
	if (leftMs !== rightMs) {
		return leftMs >= rightMs ? left : right;
	}
	return left;
}

function mergePointsById(canonical: IRPoint[], conflict: IRPoint[]): IRPoint[] {
	const merged = new Map<string, IRPoint>();
	for (const point of canonical) {
		const id = String(point?.id || "").trim();
		if (id) {
			merged.set(id, point);
		}
	}
	for (const point of conflict) {
		const id = String(point?.id || "").trim();
		if (!id) {
			continue;
		}
		const existing = merged.get(id);
		merged.set(id, existing ? pickNewerIRPoint(existing, point) : point);
	}
	return Array.from(merged.values());
}

function mergeRecordByUpdatedAt<T extends { updatedAt?: string }>(
	canonical: Record<string, T>,
	conflict: Record<string, T>,
): Record<string, T> {
	const merged: Record<string, T> = { ...canonical };
	for (const [key, value] of Object.entries(conflict || {})) {
		const existing = merged[key];
		merged[key] = existing ? pickNewerByUpdatedAt(existing, value) : value;
	}
	return merged;
}

function pickNewerDeck(
	left: IRPointDeckRecord | undefined,
	right: IRPointDeckRecord | undefined,
): IRPointDeckRecord | undefined {
	if (!left) {
		return right;
	}
	if (!right) {
		return left;
	}
	return pickNewerByUpdatedAt(left, right);
}

/** 按阅读点 ID / 标签组 ID 合并两份 .irdeck 内容 */
export function mergeIRDeckFileData(
	canonical: IRPointFileData,
	conflict: IRPointFileData,
): IRPointFileData {
	const leftMs = parseTimestampMs(canonical.updatedAt);
	const rightMs = parseTimestampMs(conflict.updatedAt);
	const newerStamp = leftMs >= rightMs ? canonical.updatedAt : conflict.updatedAt;

	return {
		schemaVersion: Math.max(
			Number(canonical.schemaVersion) || 0,
			Number(conflict.schemaVersion) || 0,
		),
		topicId: String(canonical.topicId || conflict.topicId || "").trim(),
		topicName: String(canonical.topicName || conflict.topicName || "").trim(),
		updatedAt: newerStamp || new Date().toISOString(),
		deck:
			pickNewerDeck(canonical.deck, conflict.deck) ||
			canonical.deck ||
			conflict.deck,
		tagGroups: mergeRecordByUpdatedAt<IRTagGroup>(
			canonical.tagGroups || {},
			conflict.tagGroups || {},
		),
		tagGroupProfiles: mergeRecordByUpdatedAt<IRTagGroupProfile>(
			canonical.tagGroupProfiles || {},
			conflict.tagGroupProfiles || {},
		),
		points: mergePointsById(
			Array.isArray(canonical.points) ? canonical.points : [],
			Array.isArray(conflict.points) ? conflict.points : [],
		),
	};
}

export function isIRDeckFilePayload(value: unknown): value is IRPointFileData {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}
	const record = value as Record<string, unknown>;
	return (
		Array.isArray(record.points) ||
		(typeof record.topicId === "string" && !!record.deck)
	);
}
