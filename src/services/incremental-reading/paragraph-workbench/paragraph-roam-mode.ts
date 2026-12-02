import { normalizePath } from "obsidian";
import {
	normalizeParagraphRoamScope,
	type ParagraphRoamScope,
} from "./paragraph-roam-scope";

/** Header roam control: off = in-doc sequential; context/vault = random roam. */
export type ParagraphRoamMode = "off" | "context" | "vault";

export const PARAGRAPH_ROAM_MODES: readonly ParagraphRoamMode[] = [
	"off",
	"context",
	"vault",
] as const;

export function normalizeParagraphRoamMode(value: unknown): ParagraphRoamMode {
	const raw = String(value || "")
		.trim()
		.toLowerCase();
	if (raw === "context" || raw === "vault" || raw === "off") {
		return raw;
	}
	return "off";
}

export function isParagraphRoamModeActive(
	mode: ParagraphRoamMode,
): mode is Exclude<ParagraphRoamMode, "off"> {
	return mode === "context" || mode === "vault";
}

/**
 * Active pick scope for the current mode.
 * Vault ignores includeFolders; always keeps excludeFolders from the entry/settings scope.
 */
export function resolveParagraphRoamScopeForMode(
	mode: Exclude<ParagraphRoamMode, "off">,
	contextScope: ParagraphRoamScope,
): ParagraphRoamScope {
	const base = normalizeParagraphRoamScope(contextScope);
	if (mode === "vault") {
		return {
			includeFolders: [],
			excludeFolders: base.excludeFolders,
		};
	}
	return base;
}

/** Short label for title / menu (basename of first include, or empty). */
export function paragraphRoamContextLabel(scope: ParagraphRoamScope): string {
	const first = scope.includeFolders[0];
	if (!first) {
		return "";
	}
	const normalized = normalizePath(first);
	const parts = normalized.split("/");
	return parts[parts.length - 1] || normalized;
}

/**
 * Build entry context from a folder or a single markdown file path.
 * File paths are stored in includeFolders so scope matching keeps only that note.
 */
export function buildParagraphRoamContextScope(options: {
	entryPath: string;
	excludeFolders?: readonly string[] | null;
}): ParagraphRoamScope {
	const entry = normalizePath(String(options.entryPath || "").trim()).replace(
		/^\/+|\/+$/g,
		"",
	);
	return normalizeParagraphRoamScope({
		includeFolders: entry ? [entry] : [],
		excludeFolders: options.excludeFolders ? [...options.excludeFolders] : [],
	});
}

export function paragraphRoamModesEquivalentForScope(
	left: ParagraphRoamScope,
	right: ParagraphRoamScope,
): boolean {
	const a = normalizeParagraphRoamScope(left);
	const b = normalizeParagraphRoamScope(right);
	return (
		a.includeFolders.join("\0") === b.includeFolders.join("\0") &&
		a.excludeFolders.join("\0") === b.excludeFolders.join("\0")
	);
}
