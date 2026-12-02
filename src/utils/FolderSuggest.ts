/**
 * 文件夹建议器
 * 使用 Obsidian 原生 API 提供文件夹选择功能。
 */

import { AbstractInputSuggest, App, TAbstractFile, TFolder } from "obsidian";

export class FolderSuggest extends AbstractInputSuggest<TFolder> {
	private inputElement: HTMLInputElement;
	private readonly onSelectFolder?: (folder: TFolder) => void;

	constructor(
		app: App,
		inputEl: HTMLInputElement,
		onSelectFolder?: (folder: TFolder) => void,
	) {
		super(app, inputEl);
		this.inputElement = inputEl;
		this.onSelectFolder = onSelectFolder;
	}

	getSuggestions(inputStr: string): TFolder[] {
		const abstractFiles = this.app.vault.getAllLoadedFiles();
		const folders: TFolder[] = [];
		const lowerCaseInputStr = inputStr.toLowerCase();

		abstractFiles.forEach((file: TAbstractFile) => {
			if (
				file instanceof TFolder &&
				file.path.toLowerCase().includes(lowerCaseInputStr)
			) {
				folders.push(file);
			}
		});

		return folders;
	}

	renderSuggestion(folder: TFolder, el: HTMLElement): void {
		el.setText(folder.path);
	}

	selectSuggestion(folder: TFolder): void {
		this.inputElement.value = folder.path;
		this.inputElement.trigger("input");
		this.close();
		this.onSelectFolder?.(folder);
	}
}
