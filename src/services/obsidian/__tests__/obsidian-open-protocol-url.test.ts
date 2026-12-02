import { beforeEach, describe, expect, it, vi } from "vitest";

const {
	isEpubReaderPluginAvailableMock,
	notifyEpubReaderUnavailableMock,
} = vi.hoisted(() => ({
	isEpubReaderPluginAvailableMock: vi.fn(() => true),
	notifyEpubReaderUnavailableMock: vi.fn(),
}));

vi.mock("../../../utils/epub-reader-access", () => ({
	EPUB_READER_PLUGIN_ID: "weave-epub-reader",
	isEpubReaderPluginAvailable: isEpubReaderPluginAvailableMock,
	notifyEpubReaderUnavailable: notifyEpubReaderUnavailableMock,
}));

import {
	isEpubReaderProtocolUrl,
	isObsidianProtocolUrl,
	openResumeLink,
	resolveResumeLinkForOpen,
} from "../obsidian-open-protocol-url";

describe("obsidian-open-protocol-url", () => {
	beforeEach(() => {
		isEpubReaderPluginAvailableMock.mockReset();
		notifyEpubReaderUnavailableMock.mockReset();
		isEpubReaderPluginAvailableMock.mockReturnValue(true);
	});

	it("detects weave epub reader protocol links", () => {
		expect(
			isObsidianProtocolUrl(
				"obsidian://weave-epub-reader?file=Books/demo.epub&href=OEBPS/Text/part0017.xhtml&chapter=3&sid=epubsrc-demo",
			),
		).toBe(true);
		expect(
			isEpubReaderProtocolUrl(
				"obsidian://weave-epub-reader?file=Books/demo.epub&cfi=epubcfi(/6/2)",
			),
		).toBe(true);
		expect(isEpubReaderProtocolUrl("obsidian://open?file=Notes/a.md")).toBe(
			false,
		);
	});

	it("rejects vault file paths", () => {
		expect(isObsidianProtocolUrl("附件/如何学习.epub")).toBe(false);
	});

	it("extracts protocol URLs from markdown resume links", () => {
		const protocolUrl =
			"obsidian://weave-epub-reader?file=Books/demo.epub&href=OEBPS/Text/part0017.xhtml&chapter=3&sid=epubsrc-demo";
		expect(
			resolveResumeLinkForOpen(`[如何学习 · 第三部分](${protocolUrl})`),
		).toBe(protocolUrl);
	});

	it("opens obsidian protocol links without workspace.openLinkText", async () => {
		const protocolUrl =
			"obsidian://weave-epub-reader?file=Books/demo.epub&href=OEBPS/Text/part0017.xhtml&chapter=3&sid=epubsrc-demo";
		const openLinkText = vi.fn(async () => undefined);
		const click = vi.fn();
		const remove = vi.fn();
		const createEl = vi.fn((_tag: string, options?: { attr?: { href?: string } }) => {
			const anchor = {
				href: options?.attr?.href || "",
				click,
				remove,
			};
			return anchor;
		});
		(document.body as unknown as { createEl: typeof createEl }).createEl = createEl;

		const app = {
			workspace: { openLinkText, getActiveFile: () => null },
		} as never;

		await expect(openResumeLink(app, protocolUrl)).resolves.toBe(true);
		expect(openLinkText).not.toHaveBeenCalled();
		expect(createEl).toHaveBeenCalledWith(
			"a",
			expect.objectContaining({
				attr: { href: protocolUrl },
			}),
		);
		expect(click).toHaveBeenCalled();
		expect(remove).toHaveBeenCalled();
		expect(notifyEpubReaderUnavailableMock).not.toHaveBeenCalled();
	});

	it("notifies install Weave Reader instead of opening when plugin is missing", async () => {
		isEpubReaderPluginAvailableMock.mockReturnValue(false);
		const protocolUrl =
			"obsidian://weave-epub-reader?file=Books/demo.epub&cfi=epubcfi(/6/2)";
		const openLinkText = vi.fn(async () => undefined);
		const createEl = vi.fn();
		(document.body as unknown as { createEl: typeof createEl }).createEl = createEl;
		const app = {
			workspace: { openLinkText, getActiveFile: () => null },
		} as never;

		await expect(openResumeLink(app, protocolUrl)).resolves.toBe(false);
		expect(notifyEpubReaderUnavailableMock).toHaveBeenCalledWith(app);
		expect(createEl).not.toHaveBeenCalled();
		expect(openLinkText).not.toHaveBeenCalled();
	});
});
