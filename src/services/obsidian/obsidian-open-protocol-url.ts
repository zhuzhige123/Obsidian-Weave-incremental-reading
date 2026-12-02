import type { App } from "obsidian";
import {
	EPUB_READER_PLUGIN_ID,
	isEpubReaderPluginAvailable,
	notifyEpubReaderUnavailable,
} from "../../utils/epub-reader-access";

/** Reader protocol actions that require weave-epub-reader to be installed/enabled. */
const EPUB_READER_PROTOCOL_ACTIONS = new Set([
	EPUB_READER_PLUGIN_ID,
	"weave-epub",
]);

export function isObsidianProtocolUrl(value: string): boolean {
	return /^obsidian:\/\//i.test(String(value || "").trim());
}

export function getObsidianProtocolAction(value: string): string {
	const match = String(value || "")
		.trim()
		.match(/^obsidian:\/\/([^/?#]+)/i);
	return String(match?.[1] || "")
		.trim()
		.toLowerCase();
}

export function isEpubReaderProtocolUrl(value: string): boolean {
	return EPUB_READER_PROTOCOL_ACTIONS.has(getObsidianProtocolAction(value));
}

/** 从 bare URL、Markdown 外链或 wikilink 中提取可打开的链接文本。 */
export function resolveResumeLinkForOpen(raw: string): string {
	const trimmed = String(raw || "").trim();
	if (!trimmed) {
		return "";
	}
	if (isObsidianProtocolUrl(trimmed)) {
		return trimmed;
	}

	const protocolMatches = [...trimmed.matchAll(/\((obsidian:\/\/[^)]+)\)/gi)];
	if (protocolMatches.length > 0) {
		return protocolMatches[protocolMatches.length - 1][1];
	}

	return trimmed
		.replace(/^!?\[\[/, "")
		.replace(/\]\]$/, "")
		.split("|")[0]
		.trim();
}

/**
 * 触发 Obsidian 内置 obsidian:// 协议处理（等同点击 Markdown 外链）。
 * 不可对协议 URL 使用 workspace.openLinkText，否则会误走 vault 路径解析并触发非法字符报错。
 *
 * EPUB 阅读器协议在未安装/未启用时直接提示安装，避免 Obsidian 原生
 * 「无法识别的 URI 操作」提示。
 */
export function openObsidianProtocolUrl(app: App, url: string): boolean {
	const normalized = resolveResumeLinkForOpen(url);
	if (!isObsidianProtocolUrl(normalized)) {
		return false;
	}

	if (
		isEpubReaderProtocolUrl(normalized) &&
		!isEpubReaderPluginAvailable(app)
	) {
		notifyEpubReaderUnavailable(app);
		return false;
	}

	if (typeof activeDocument === "undefined") {
		return false;
	}

	const anchor = activeDocument.body.createEl("a", {
		cls: "internal-link weave-protocol-open-anchor",
		attr: { href: normalized },
	});
	anchor.click();
	anchor.remove();
	return true;
}

/** @deprecated Use {@link resolveResumeLinkForOpen} */
export const resolveLinkTextForOpen = resolveResumeLinkForOpen;

export async function openResumeLink(
	app: App,
	rawLink: string,
): Promise<boolean> {
	const linkToOpen = resolveResumeLinkForOpen(rawLink);
	if (!linkToOpen) {
		return false;
	}
	if (isObsidianProtocolUrl(linkToOpen)) {
		return openObsidianProtocolUrl(app, linkToOpen);
	}

	const contextPath = app.workspace.getActiveFile()?.path ?? "";
	await app.workspace.openLinkText(linkToOpen, contextPath, false);
	return true;
}
