import { normalizePath, type App, type TFile } from "obsidian";
import type { IRParagraphWorkbenchRoamSettings } from "../../../types/plugin-settings.d";

export interface ParagraphRoamScope {
	/** Empty = whole vault (minus excludes). Paths without leading/trailing slashes. */
	includeFolders: string[];
	excludeFolders: string[];
}

export const EMPTY_PARAGRAPH_ROAM_SCOPE: ParagraphRoamScope = {
	includeFolders: [],
	excludeFolders: [],
};

export function normalizeParagraphRoamFolderPath(folderPath: string): string {
	const trimmed = String(folderPath || "").trim();
	if (!trimmed || trimmed === "/") {
		return "";
	}
	return normalizePath(trimmed).replace(/^\/+|\/+$/g, "");
}

export function normalizeParagraphRoamFolderList(
	folders: unknown,
): string[] {
	if (!Array.isArray(folders)) {
		return [];
	}
	const seen = new Set<string>();
	const result: string[] = [];
	for (const entry of folders) {
		const normalized = normalizeParagraphRoamFolderPath(String(entry || ""));
		if (!normalized || seen.has(normalized)) {
			continue;
		}
		seen.add(normalized);
		result.push(normalized);
	}
	return result;
}

export function normalizeParagraphRoamScope(
	scope?: Partial<ParagraphRoamScope> | IRParagraphWorkbenchRoamSettings | null,
): ParagraphRoamScope {
	return {
		includeFolders: normalizeParagraphRoamFolderList(scope?.includeFolders),
		excludeFolders: normalizeParagraphRoamFolderList(scope?.excludeFolders),
	};
}

export function resolveParagraphWorkbenchRoamSettings(
	settings?: IRParagraphWorkbenchRoamSettings | null,
): ParagraphRoamScope {
	return normalizeParagraphRoamScope(settings);
}

export function isPathWithinFolder(filePath: string, folderPath: string): boolean {
	const file = normalizePath(String(filePath || "").trim());
	const folder = normalizeParagraphRoamFolderPath(folderPath);
	if (!file) {
		return false;
	}
	if (!folder) {
		return true;
	}
	return file === folder || file.startsWith(`${folder}/`);
}

export function isMarkdownPathInParagraphRoamScope(
	filePath: string,
	scope: ParagraphRoamScope,
): boolean {
	const path = normalizePath(String(filePath || "").trim());
	if (!path || !path.toLowerCase().endsWith(".md")) {
		return false;
	}
	for (const excluded of scope.excludeFolders) {
		if (isPathWithinFolder(path, excluded)) {
			return false;
		}
	}
	if (scope.includeFolders.length === 0) {
		return true;
	}
	return scope.includeFolders.some((folder) => isPathWithinFolder(path, folder));
}

/**
 * Candidate markdown files for roam. Uses vault markdown index (no content I/O).
 * Always excludes the IR data parent folder when provided.
 */
export function listParagraphRoamCandidateFiles(
	app: App,
	scope: ParagraphRoamScope,
	options?: { excludeDataRoot?: string; excludeSourcePath?: string },
): TFile[] {
	const effective = normalizeParagraphRoamScope(scope);
	const dataRoot = normalizeParagraphRoamFolderPath(
		String(options?.excludeDataRoot || ""),
	);
	if (dataRoot && !effective.excludeFolders.includes(dataRoot)) {
		effective.excludeFolders = [...effective.excludeFolders, dataRoot];
	}
	const excludeSource = normalizePath(String(options?.excludeSourcePath || "").trim());
	return app.vault.getMarkdownFiles().filter((file) => {
		if (excludeSource && file.path === excludeSource) {
			return false;
		}
		return isMarkdownPathInParagraphRoamScope(file.path, effective);
	});
}

export function mergeParagraphRoamScope(
	base: ParagraphRoamScope,
	override?: Partial<ParagraphRoamScope> | null,
): ParagraphRoamScope {
	if (!override) {
		return normalizeParagraphRoamScope(base);
	}
	const next = normalizeParagraphRoamScope(base);
	if (override.includeFolders !== undefined) {
		next.includeFolders = normalizeParagraphRoamFolderList(override.includeFolders);
	}
	if (override.excludeFolders !== undefined) {
		next.excludeFolders = normalizeParagraphRoamFolderList(override.excludeFolders);
	}
	return next;
}
