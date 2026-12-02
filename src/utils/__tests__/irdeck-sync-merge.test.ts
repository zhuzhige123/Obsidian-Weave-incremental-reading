import { describe, expect, it } from "vitest";
import type { IRPoint, IRPointFileData } from "../../types/ir-point-storage-types";
import {
	irdeckPayloadsSemanticallyEqual,
	mergeIRDeckFileData,
	pickNewerIRPoint,
} from "../irdeck-sync-merge";

function createPoint(partial: Partial<IRPoint> & Pick<IRPoint, "id">): IRPoint {
	return {
		pointType: "chunk",
		materialId: "mat-1",
		source: { type: "file", path: "a.md" } as IRPoint["source"],
		timestamps: {
			createdAt: "2026-11-01T00:00:00.000Z",
			updatedAt: "2026-11-01T00:00:00.000Z",
			...(partial.timestamps || {}),
		},
		trace: {} as IRPoint["trace"],
		parameterContext: {} as IRPoint["parameterContext"],
		schedule: {
			status: "active",
			priorityScore: 0,
			manualPriority: 0,
			intervalDays: 1,
			...(partial.schedule || {}),
		},
		relations: {
			topicIds: [],
			linkedCardIds: [],
			...(partial.relations || {}),
		},
		userData: {
			note: "",
			tags: [],
			isStarred: false,
			...(partial.userData || {}),
		},
		stats: {
			impressionCount: 0,
			reviewCount: 0,
			extractCount: 0,
			cardCreatedCount: 0,
			noteCreatedCount: 0,
			totalReadingTimeMs: 0,
			...(partial.stats || {}),
		},
		audit: { createdBy: "test" },
		...partial,
		id: partial.id,
	};
}

function createFile(
	partial: Partial<IRPointFileData> & Pick<IRPointFileData, "points">,
): IRPointFileData {
	return {
		schemaVersion: 1,
		topicId: "topic-a",
		topicName: "Topic A",
		updatedAt: "2026-11-01T00:00:00.000Z",
		deck: {
			description: "",
			icon: "",
			color: "",
			settings: {} as IRPointFileData["deck"]["settings"],
			createdAt: "2026-11-01T00:00:00.000Z",
			updatedAt: "2026-11-01T00:00:00.000Z",
			archivedAt: null,
		},
		tagGroups: {},
		tagGroupProfiles: {},
		...partial,
	};
}

describe("irdeck-sync-merge", () => {
	it("treats files that only differ by updatedAt as semantically equal", () => {
		const left = createFile({
			updatedAt: "2026-11-01T00:00:00.000Z",
			points: [createPoint({ id: "p1" })],
		});
		const right = createFile({
			updatedAt: "2026-12-01T00:00:00.000Z",
			points: [createPoint({ id: "p1" })],
		});
		expect(irdeckPayloadsSemanticallyEqual(left, right)).toBe(true);
	});

	it("merges points by id using newer semantic winner", () => {
		const canonical = createFile({
			updatedAt: "2026-11-20T00:00:00.000Z",
			points: [
				createPoint({
					id: "p1",
					timestamps: {
						createdAt: "2026-11-01T00:00:00.000Z",
						updatedAt: "2026-11-20T00:00:00.000Z",
					},
					userData: { note: "old", tags: [], isStarred: false },
				}),
				createPoint({ id: "p2" }),
			],
		});
		const conflict = createFile({
			updatedAt: "2026-11-30T00:00:00.000Z",
			points: [
				createPoint({
					id: "p1",
					timestamps: {
						createdAt: "2026-11-01T00:00:00.000Z",
						updatedAt: "2026-11-30T00:00:00.000Z",
					},
					userData: { note: "new", tags: [], isStarred: false },
				}),
				createPoint({ id: "p3" }),
			],
		});

		const merged = mergeIRDeckFileData(canonical, conflict);
		const byId = new Map(merged.points.map((point) => [point.id, point]));
		expect(byId.get("p1")?.userData.note).toBe("new");
		expect(byId.has("p2")).toBe(true);
		expect(byId.has("p3")).toBe(true);
		expect(merged.updatedAt).toBe("2026-11-30T00:00:00.000Z");
	});

	it("picks newer point by timestamp", () => {
		const older = createPoint({
			id: "p1",
			timestamps: {
				createdAt: "2026-11-01T00:00:00.000Z",
				updatedAt: "2026-11-01T00:00:00.000Z",
			},
		});
		const newer = createPoint({
			id: "p1",
			timestamps: {
				createdAt: "2026-11-01T00:00:00.000Z",
				updatedAt: "2026-11-30T00:00:00.000Z",
			},
		});
		expect(pickNewerIRPoint(older, newer)).toBe(newer);
	});
});
