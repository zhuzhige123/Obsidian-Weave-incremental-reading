import { Notice, TFile, TFolder, type EventRef, type Menu } from "obsidian";
import type { WeavePlugin } from "../../../main";
import { i18n } from "../../../utils/i18n";
import { logger } from "../../../utils/logger";
import {
	PremiumFeatureGuard,
	PREMIUM_FEATURES,
} from "../../premium/PremiumFeatureGuard";
import { ensureIRPremiumFeature } from "../../premium/ir-premium";
import {
	buildParagraphRoamOpenInput,
	pickRandomParagraphRoam,
} from "./paragraph-roam-picker";
import { buildParagraphRoamContextScope } from "./paragraph-roam-mode";
import {
	normalizeParagraphRoamScope,
	resolveParagraphWorkbenchRoamSettings,
} from "./paragraph-roam-scope";
import { resolveParagraphWorkbenchDisplaySettings } from "./paragraph-reading-shell";

/** Align with Weave Review / Obsidian file-explorer section ids. */
const FILE_EXPLORER_MENU_SECTION = {
	action: "action",
} as const;

function isMarkdownFile(file: TFile): boolean {
	return file.extension === "md";
}

function resolveDefaultRoamScope(plugin: WeavePlugin) {
	return resolveParagraphWorkbenchRoamSettings(
		resolveParagraphWorkbenchDisplaySettings(
			plugin.settings.incrementalReading?.paragraphWorkbench,
		).roam,
	);
}

/**
 * File explorer context menu → open paragraph workbench / folder roam.
 * @see https://docs.obsidian.md/Plugins/User+interface/Context+menus
 * @see Weave Review `file-explorer-create-deck-menu.ts`
 */
export function registerFileExplorerParagraphWorkbenchMenu(
	plugin: WeavePlugin,
): EventRef {
	return plugin.app.workspace.on("file-menu", (menu, file, source) => {
		if (source !== "file-explorer-context-menu") {
			return;
		}
		const guard = PremiumFeatureGuard.getInstance();
		const canUse = guard.canUseFeature(PREMIUM_FEATURES.PARAGRAPH_WORKBENCH);
		const showEntry = guard.shouldShowFeatureEntry(
			PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
		);
		if (!canUse && !showEntry) {
			return;
		}
		if (file instanceof TFile && isMarkdownFile(file)) {
			addOpenFileItem(menu, plugin, file);
			return;
		}
		if (file instanceof TFolder) {
			addOpenFolderRoamItem(menu, plugin, file);
		}
	});
}

function addOpenFileItem(menu: Menu, plugin: WeavePlugin, file: TFile): void {
	const title = PremiumFeatureGuard.getInstance().getFeatureEntryTitle(
		i18n.t("irParagraphWorkbench.fileMenuOpenFile"),
		PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
	);
	menu.addItem((item) => {
		item
			.setTitle(title)
			.setIcon("book-open-check")
			.setSection(FILE_EXPLORER_MENU_SECTION.action)
			.onClick(() => {
				if (
					!ensureIRPremiumFeature(
						plugin.app,
						PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
					)
				) {
					return;
				}
				const defaults = resolveDefaultRoamScope(plugin);
				void plugin
					.openParagraphReadingWorkbench({
						sourceType: "markdown",
						sourcePath: file.path,
						roamScope: buildParagraphRoamContextScope({
							entryPath: file.path,
							excludeFolders: defaults.excludeFolders,
						}),
						roamMode: "off",
					})
					.catch((error) => {
						logger.error(
							"[FileExplorerParagraphWorkbench] open file failed:",
							error,
						);
						new Notice(i18n.t("irParagraphWorkbench.roamOpenFailed"));
					});
			});
	});
}

function addOpenFolderRoamItem(
	menu: Menu,
	plugin: WeavePlugin,
	folder: TFolder,
): void {
	const title = PremiumFeatureGuard.getInstance().getFeatureEntryTitle(
		i18n.t("irParagraphWorkbench.fileMenuOpenFolderRoam"),
		PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
	);
	menu.addItem((item) => {
		item
			.setTitle(title)
			.setIcon("shuffle")
			.setSection(FILE_EXPLORER_MENU_SECTION.action)
			.onClick(() => {
				if (
					!ensureIRPremiumFeature(
						plugin.app,
						PREMIUM_FEATURES.PARAGRAPH_WORKBENCH,
					)
				) {
					return;
				}
				void openFolderRoam(plugin, folder.path);
			});
	});
}

async function openFolderRoam(
	plugin: WeavePlugin,
	folderPath: string,
): Promise<void> {
	const defaults = resolveDefaultRoamScope(plugin);
	const scope = normalizeParagraphRoamScope({
		includeFolders: [folderPath],
		excludeFolders: defaults.excludeFolders,
	});
	try {
		const pick = await pickRandomParagraphRoam(plugin.app, {
			scope,
			excludeDataRoot: plugin.settings.weaveParentFolder,
		});
		if (!pick) {
			new Notice(i18n.t("irParagraphWorkbench.roamEmpty"), 3500);
			return;
		}
		await plugin.openParagraphReadingWorkbench(
			buildParagraphRoamOpenInput(pick, scope, "context"),
		);
	} catch (error) {
		logger.error(
			"[FileExplorerParagraphWorkbench] open folder roam failed:",
			error,
		);
		new Notice(i18n.t("irParagraphWorkbench.roamOpenFailed"));
	}
}
