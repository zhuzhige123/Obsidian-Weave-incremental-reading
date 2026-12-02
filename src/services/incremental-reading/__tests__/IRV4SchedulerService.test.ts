import { createStandaloneIRTestApp } from "./standalone-ir-test-app";
import { createDefaultIRBlockV4 } from "../../../types/ir-types";
import * as IRPointScheduleMutator from "../IRPointScheduleMutator";
import * as IRScheduleModeMutationService from "../IRScheduleModeMutationService";
import { IRV4SchedulerService } from "../IRV4SchedulerService";

vi.mock("../../epub-integration/ir-epub-storage-access", () => ({
	getIrEpubStorageService: () => ({
		async ensureSourceIdentity(
			filePath: string,
			options?: { preferredSourceId?: string },
		) {
			return {
				sourceId: options?.preferredSourceId || `src-${filePath}`,
				filePath,
			};
		},
		async resolveSourceFilePath(_sourceId: string, fallbackPath?: string) {
			return fallbackPath || null;
		},
	}),
}));

describe("IRV4SchedulerService bookmark deck fallback", () => {
	it("recordSession 会将 deckPath 归一化为标准 deck.id", async () => {
		const app = createStandaloneIRTestApp() as any;

		const service = new IRV4SchedulerService(app);
		const block = createDefaultIRBlockV4("chunk-1", "notes/source.md");
		const addSession = vi.fn().mockResolvedValue(undefined);

		(service as any).storageAdapterV4 = {
			getDeckById: vi.fn().mockResolvedValue({
				id: "deck-1",
				path: "topics/demo",
			}),
		};
		(service as any).storageService = {
			addSession,
		};

		await (service as any).recordSession(
			block,
			{
				rating: 3,
				readingTimeSeconds: 45,
				priorityUi: 5,
				createdCardCount: 0,
				createdExtractCount: 0,
				createdNoteCount: 0,
			},
			"topics/demo",
			"completed",
		);

		expect((service as any).storageAdapterV4.getDeckById).toHaveBeenCalledWith(
			"topics/demo",
		);
		expect(addSession).toHaveBeenCalledWith(
			expect.objectContaining({
				blockId: "chunk-1",
				deckId: "deck-1",
				action: "completed",
				duration: 45,
			}),
		);
	});

	it("manualRescheduleBlockWithPreviewV4 通过 persistBlockScheduleState 写入", async () => {
		const app = createStandaloneIRTestApp() as any;
		const persistSpy = vi
			.spyOn(IRPointScheduleMutator, "persistBlockScheduleState")
			.mockResolvedValue({ pointId: "legacy-block-1" });
		vi.spyOn(
			IRScheduleModeMutationService,
			"recordScheduleMenuActionInteraction",
		).mockResolvedValue(undefined);

		const service = new IRV4SchedulerService(app);
		await (service as any).initialize();
		const block = createDefaultIRBlockV4("legacy-block-1", "notes/legacy.md");
		block.meta = {
			...(block.meta || {}),
			manualPostponeCount: 2,
		};
		const nextRepDate = block.nextRepDate + 86_400_000;

		await service.manualRescheduleBlockWithPreviewV4(
			block,
			{
				nextRepDate,
				intervalDays: block.intervalDays,
				scheduleStatus: block.status,
			},
			"",
		);

		expect(persistSpy).toHaveBeenCalledWith(
			app,
			block,
			expect.objectContaining({
				nextRepDate,
				meta: expect.objectContaining({
					manualSchedulePinnedDateKey: expect.any(String),
				}),
			}),
		);
		const persisted = persistSpy.mock.calls[0]?.[2] as {
			meta?: { manualPostponeCount?: number };
		};
		expect(persisted.meta?.manualPostponeCount).toBeUndefined();
	});

	it("archiveBlockV4 通过 persistBlockScheduleState 写入 done + archived", async () => {
		const app = createStandaloneIRTestApp() as any;
		const persistSpy = vi
			.spyOn(IRPointScheduleMutator, "persistBlockScheduleState")
			.mockResolvedValue({ pointId: "chunk-archive-1" });

		const service = new IRV4SchedulerService(app);
		await (service as any).initialize();
		(service as any).storageService = {
			markMarkdownSourceArchived: vi.fn().mockResolvedValue(undefined),
		};
		(service as any).recordSession = vi.fn().mockResolvedValue(undefined);

		const block = createDefaultIRBlockV4("chunk-archive-1", "notes/source.md");
		block.status = "queued";

		const result = await service.archiveBlockV4(block);

		expect(result.status).toBe("done");
		expect(result.doneReason).toBe("archived");
		expect(persistSpy).toHaveBeenCalledWith(
			app,
			block,
			expect.objectContaining({
				status: "done",
				doneReason: "archived",
				sourcePath: "notes/source.md",
			}),
		);
		expect(
			(service as any).storageService.markMarkdownSourceArchived,
		).toHaveBeenCalledWith("notes/source.md");
	});
});
