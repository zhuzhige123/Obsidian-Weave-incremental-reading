/**
 * Resolve the vault path used for IR block.sourcePath (archive tagging, etc.).
 * Prefer the user-facing source note over the internal chunk file path.
 */
export function resolveChunkBlockSourcePath(input: {
	sourceOriginalPath?: string | null;
	fallbackSourceFile?: string | null;
	chunkFilePath?: string | null;
}): string {
	const candidates = [
		input.sourceOriginalPath,
		input.fallbackSourceFile,
		input.chunkFilePath,
	];
	for (const candidate of candidates) {
		const normalized = String(candidate || "").trim();
		if (normalized) {
			return normalized;
		}
	}
	return "";
}
