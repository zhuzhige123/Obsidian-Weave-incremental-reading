import { normalizePath } from "obsidian";
import { i18n } from "../../../utils/i18n";
import {
	isParagraphRoamModeActive,
	paragraphRoamContextLabel,
	type ParagraphRoamMode,
} from "./paragraph-roam-mode";
import type { ParagraphRoamScope } from "./paragraph-roam-scope";
import { labelParagraphWorkbenchSurface } from "./paragraph-workbench-maturity";

export interface ParagraphWorkbenchChromeMeta {
	sourcePath: string;
	roamMode: ParagraphRoamMode;
	/** @deprecated Prefer roamMode; true when mode is context or vault. */
	roamNavigationActive: boolean;
	roamBusy: boolean;
	contextScope: ParagraphRoamScope;
}

/** Modal header chrome bridge from the workbench body. */
export interface ParagraphWorkbenchChromeController
	extends ParagraphWorkbenchChromeMeta {
	/** Pure mode switch — does not jump to another paragraph. */
	setRoamMode: (mode: ParagraphRoamMode) => void;
}

/** Basename for modal/view title (no folder prefix). */
export function paragraphWorkbenchSourceFileName(sourcePath: string): string {
	const normalized = normalizePath(String(sourcePath || "").trim());
	if (!normalized) {
		return "";
	}
	const parts = normalized.split("/");
	return parts[parts.length - 1] || normalized;
}

function buildRoamModeTitleSuffix(
	mode: ParagraphRoamMode,
	contextScope: ParagraphRoamScope,
): string {
	if (mode === "off") {
		return i18n.t("irViews.workbench.paragraphSuffix");
	}
	const roam = i18n.t("irViews.workbench.roamModeSuffix");
	if (mode === "vault") {
		return `${roam} · ${i18n.t("irViews.workbench.roamVaultSuffix")}`;
	}
	const contextLabel = paragraphRoamContextLabel(contextScope);
	if (contextLabel) {
		return `${roam} · ${contextLabel}`;
	}
	return `${roam} · ${i18n.t("irViews.workbench.roamContextSuffix")}`;
}

/**
 * Modal / leaf title: tracks current source file; roam mode uses a distinct suffix.
 */
export function buildParagraphWorkbenchChromeTitle(
	meta: Pick<
		ParagraphWorkbenchChromeMeta,
		"sourcePath" | "roamMode" | "contextScope"
	> &
		Partial<Pick<ParagraphWorkbenchChromeMeta, "roamNavigationActive">>,
): string {
	const mode =
		meta.roamMode ??
		(meta.roamNavigationActive ? "context" : ("off" as ParagraphRoamMode));
	const fileName = paragraphWorkbenchSourceFileName(meta.sourcePath);
	const suffix = buildRoamModeTitleSuffix(
		mode,
		meta.contextScope ?? { includeFolders: [], excludeFolders: [] },
	);
	const baseTitle = fileName
		? `${fileName} · ${suffix}`
		: isParagraphRoamModeActive(mode)
			? i18n.t("irViews.workbench.roamModeTitle")
			: i18n.t("irViews.workbench.defaultTitle");
	return labelParagraphWorkbenchSurface(baseTitle);
}
