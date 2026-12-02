/** 常见云同步冲突副本命名模式（覆盖 JSON 与 Weave 结构化真源扩展名） */
export const SYNC_STRUCTURED_EXTENSIONS = "(?:json|wdeck|irdeck|qbank)";

export const SYNC_CONFLICT_FILE_PATTERNS: RegExp[] = [
	new RegExp(` \\d+\\.${SYNC_STRUCTURED_EXTENSIONS}$`),
	new RegExp(` \\(\\d+\\)\\.${SYNC_STRUCTURED_EXTENSIONS}$`),
	new RegExp(`-[A-Z0-9]{7,}\\.${SYNC_STRUCTURED_EXTENSIONS}$`),
	new RegExp(
		`\\.sync-conflict-\\d{8}-\\d{6}-[A-Z0-9]+\\.${SYNC_STRUCTURED_EXTENSIONS}$`,
	),
	new RegExp(` \\(SyncConflict\\)\\.${SYNC_STRUCTURED_EXTENSIONS}$`, "i"),
	new RegExp(
		` \\(conflicted copy .+\\)\\.${SYNC_STRUCTURED_EXTENSIONS}$`,
		"i",
	),
	new RegExp(`-conflict-\\d+\\.${SYNC_STRUCTURED_EXTENSIONS}$`),
];

const STRUCTURED_EXTENSION_RE = /\.(json|wdeck|irdeck|qbank)$/i;

export function isSyncConflictFileName(fileName: string): boolean {
	return SYNC_CONFLICT_FILE_PATTERNS.some((pattern) => pattern.test(fileName));
}

/**
 * 从冲突副本文件名推断正式文件名，保留原扩展名（.wdeck / .irdeck 等）。
 */
export function resolveCanonicalFileNameFromConflictName(
	fileName: string,
): string | null {
	const trimmed = String(fileName || "").trim();
	if (!trimmed || !isSyncConflictFileName(trimmed)) {
		return null;
	}

	const extensionMatch = trimmed.match(STRUCTURED_EXTENSION_RE);
	const extension = extensionMatch ? extensionMatch[0] : ".json";

	for (const pattern of SYNC_CONFLICT_FILE_PATTERNS) {
		const match = trimmed.match(pattern);
		if (!match || match.index === undefined) {
			continue;
		}
		const baseName = trimmed.substring(0, match.index);
		if (!baseName) {
			continue;
		}
		return `${baseName}${extension}`;
	}

	return null;
}

export function resolveCanonicalPathFromConflictPath(
	conflictPath: string,
): string | null {
	const normalized = String(conflictPath || "")
		.replace(/\\/g, "/")
		.trim();
	if (!normalized) {
		return null;
	}
	const slash = normalized.lastIndexOf("/");
	const dir = slash >= 0 ? normalized.slice(0, slash) : "";
	const fileName = slash >= 0 ? normalized.slice(slash + 1) : normalized;
	const canonicalName = resolveCanonicalFileNameFromConflictName(fileName);
	if (!canonicalName) {
		return null;
	}
	return dir ? `${dir}/${canonicalName}` : canonicalName;
}
