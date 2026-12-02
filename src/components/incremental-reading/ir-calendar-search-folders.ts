import { TFolder } from "obsidian";

/** Vault folder paths for `folder:` suggestions. Iterative walk; cache at the caller. */
export function collectVaultFolderPaths(root: TFolder): string[] {
	const folders = new Set<string>(["/"]);
	const stack: TFolder[] = [root];

	while (stack.length > 0) {
		const folder = stack.pop();
		if (!folder) {
			continue;
		}
		for (const child of folder.children) {
			if (child instanceof TFolder) {
				folders.add(child.path);
				stack.push(child);
			}
		}
	}

	return Array.from(folders).sort((left, right) =>
		left.localeCompare(right, "zh-CN"),
	);
}
