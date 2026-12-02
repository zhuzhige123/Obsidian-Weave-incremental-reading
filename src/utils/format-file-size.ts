const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/**
 * Format a byte count for compact UI display (e.g. topic file size columns).
 */
export function formatFileSize(bytes: number): string {
	const value = Number(bytes);
	if (!Number.isFinite(value) || value < 0) {
		return "—";
	}
	if (value < 1024) {
		return `${Math.round(value)} B`;
	}

	let size = value;
	let unitIndex = 0;
	while (size >= 1024 && unitIndex < UNITS.length - 1) {
		size /= 1024;
		unitIndex += 1;
	}

	const digits = size >= 100 || unitIndex === 0 ? 0 : size >= 10 ? 1 : 2;
	return `${size.toFixed(digits)} ${UNITS[unitIndex]}`;
}
