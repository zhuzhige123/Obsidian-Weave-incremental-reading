import {
	FileSystemAdapter,
	Platform,
	normalizePath,
	type App,
	type TAbstractFile,
} from "obsidian";

type FileExplorerInstance = {
	revealInFolder?: (file: TAbstractFile) => void;
};

type InternalPluginsAccessor = {
	internalPlugins?: {
		getPluginById?: (id: string) => { instance?: FileExplorerInstance } | null;
	};
};

type NodeRequire = (id: string) => unknown;

/**
 * Reveal a vault file or folder in Obsidian's built-in file explorer.
 * Returns false when the path is missing or the file explorer plugin is unavailable.
 */
export function revealVaultPathInExplorer(app: App, vaultPath: string): boolean {
	const normalized = normalizePath(String(vaultPath || "").trim());
	if (!normalized) {
		return false;
	}

	const abstractFile = app.vault.getAbstractFileByPath(normalized);
	if (!abstractFile) {
		return false;
	}

	const explorer = (
		app as unknown as InternalPluginsAccessor
	).internalPlugins?.getPluginById?.("file-explorer");
	const revealInFolder = explorer?.instance?.revealInFolder;
	if (typeof revealInFolder !== "function") {
		return false;
	}

	revealInFolder(abstractFile);
	return true;
}

function getNodeRequire(): NodeRequire | null {
	try {
		const req = (window as unknown as { require?: NodeRequire }).require;
		return typeof req === "function" ? req : null;
	} catch {
		return null;
	}
}

/**
 * Reveal a vault path in the OS file manager (Explorer / Finder / Files).
 * Desktop only; returns false on mobile or when Electron shell is unavailable.
 */
export function revealVaultPathInSystemExplorer(
	app: App,
	vaultPath: string,
): boolean {
	if (!Platform.isDesktopApp) {
		return false;
	}

	const normalized = normalizePath(String(vaultPath || "").trim());
	if (!normalized) {
		return false;
	}

	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) {
		return false;
	}

	let absoluteOsPath = "";
	try {
		absoluteOsPath = adapter.getFullPath(normalized);
	} catch {
		return false;
	}
	if (!absoluteOsPath) {
		return false;
	}

	try {
		const req = getNodeRequire();
		const electron = req?.("electron") as
			| { shell?: { showItemInFolder?: (fullPath: string) => void } }
			| undefined;
		const showItemInFolder = electron?.shell?.showItemInFolder;
		if (typeof showItemInFolder !== "function") {
			return false;
		}
		showItemInFolder(absoluteOsPath);
		return true;
	} catch {
		return false;
	}
}

/**
 * Best-effort reveal: OS file manager first, then Obsidian file explorer.
 */
export function revealVaultPathBestEffort(app: App, vaultPath: string): boolean {
	if (revealVaultPathInSystemExplorer(app, vaultPath)) {
		return true;
	}
	return revealVaultPathInExplorer(app, vaultPath);
}
