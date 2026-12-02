<script lang="ts">
	import type { App } from "obsidian";
	import { tr } from "../../../utils/i18n";
	import type { IncrementalReadingSettings } from "../../../types/plugin-settings.d";
	import {
		normalizeParagraphRoamFolderPath,
		resolveParagraphWorkbenchRoamSettings,
	} from "../../../services/incremental-reading/paragraph-workbench/paragraph-roam-scope";
	import { resolveParagraphWorkbenchDisplaySettings } from "../../../services/incremental-reading/paragraph-workbench/paragraph-reading-shell";
	import FolderSearchInput from "../../ui/FolderSearchInput.svelte";

	interface Props {
		app: App;
		settings: { incrementalReading?: IncrementalReadingSettings };
		titleText?: string;
		onRoamFoldersChange: (next: {
			includeFolders: string[];
			excludeFolders: string[];
		}) => void | Promise<void>;
	}

	let { app, settings, titleText, onRoamFoldersChange }: Props = $props();
	let t = $derived($tr);
	let sectionTitle = $derived(
		titleText || t("irParagraphWorkbench.roamSettingsTitle"),
	);

	let includeDraft = $state("");
	let excludeDraft = $state("");

	const roam = $derived(
		resolveParagraphWorkbenchRoamSettings(
			resolveParagraphWorkbenchDisplaySettings(
				settings.incrementalReading?.paragraphWorkbench,
			).roam,
		),
	);

	async function commitInclude(folderPath: string): Promise<void> {
		const normalized = normalizeParagraphRoamFolderPath(folderPath);
		includeDraft = "";
		if (!normalized || roam.includeFolders.includes(normalized)) {
			return;
		}
		await onRoamFoldersChange({
			includeFolders: [...roam.includeFolders, normalized],
			excludeFolders: roam.excludeFolders,
		});
	}

	async function commitExclude(folderPath: string): Promise<void> {
		const normalized = normalizeParagraphRoamFolderPath(folderPath);
		excludeDraft = "";
		if (!normalized || roam.excludeFolders.includes(normalized)) {
			return;
		}
		await onRoamFoldersChange({
			includeFolders: roam.includeFolders,
			excludeFolders: [...roam.excludeFolders, normalized],
		});
	}

	async function removeInclude(folderPath: string): Promise<void> {
		await onRoamFoldersChange({
			includeFolders: roam.includeFolders.filter((path) => path !== folderPath),
			excludeFolders: roam.excludeFolders,
		});
	}

	async function removeExclude(folderPath: string): Promise<void> {
		await onRoamFoldersChange({
			includeFolders: roam.includeFolders,
			excludeFolders: roam.excludeFolders.filter((path) => path !== folderPath),
		});
	}
</script>

<div class="settings-group">
	<h4 class="group-title with-accent-bar accent-purple">{sectionTitle}</h4>
	<p class="setting-item-description">{t("irParagraphWorkbench.roamSettingsDesc")}</p>

	<div class="group-content ir-paragraph-roam-settings">
		<div class="ir-paragraph-roam-settings__block">
			<div class="setting-item-name">{t("irParagraphWorkbench.roamIncludeFoldersLabel")}</div>
			<div class="setting-item-description">{t("irParagraphWorkbench.roamIncludeFoldersDesc")}</div>
			{#if roam.includeFolders.length > 0}
				<ul class="ir-paragraph-roam-settings__list">
					{#each roam.includeFolders as folderPath (folderPath)}
						<li class="ir-paragraph-roam-settings__row">
							<span class="ir-paragraph-roam-settings__path">{folderPath}</span>
							<button
								type="button"
								class="clickable-icon"
								title={t("irParagraphWorkbench.roamRemoveFolder")}
								aria-label={t("irParagraphWorkbench.roamRemoveFolder")}
								onclick={() => void removeInclude(folderPath)}
							>
								×
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="ir-paragraph-roam-settings__add">
				<FolderSearchInput
					{app}
					value={includeDraft}
					savedValue=""
					placeholder={t("irParagraphWorkbench.roamFolderPlaceholder")}
					onInput={(value) => {
						includeDraft = value;
					}}
					onCommit={(value) => void commitInclude(value)}
				/>
				<button
					type="button"
					class="mod-cta ir-paragraph-roam-settings__add-btn"
					disabled={!normalizeParagraphRoamFolderPath(includeDraft)}
					onclick={() => void commitInclude(includeDraft)}
				>
					{t("irParagraphWorkbench.roamAddFolder")}
				</button>
			</div>
		</div>

		<div class="ir-paragraph-roam-settings__block">
			<div class="setting-item-name">{t("irParagraphWorkbench.roamExcludeFoldersLabel")}</div>
			<div class="setting-item-description">{t("irParagraphWorkbench.roamExcludeFoldersDesc")}</div>
			{#if roam.excludeFolders.length > 0}
				<ul class="ir-paragraph-roam-settings__list">
					{#each roam.excludeFolders as folderPath (folderPath)}
						<li class="ir-paragraph-roam-settings__row">
							<span class="ir-paragraph-roam-settings__path">{folderPath}</span>
							<button
								type="button"
								class="clickable-icon"
								title={t("irParagraphWorkbench.roamRemoveFolder")}
								aria-label={t("irParagraphWorkbench.roamRemoveFolder")}
								onclick={() => void removeExclude(folderPath)}
							>
								×
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="ir-paragraph-roam-settings__add">
				<FolderSearchInput
					{app}
					value={excludeDraft}
					savedValue=""
					placeholder={t("irParagraphWorkbench.roamFolderPlaceholder")}
					onInput={(value) => {
						excludeDraft = value;
					}}
					onCommit={(value) => void commitExclude(value)}
				/>
				<button
					type="button"
					class="mod-cta ir-paragraph-roam-settings__add-btn"
					disabled={!normalizeParagraphRoamFolderPath(excludeDraft)}
					onclick={() => void commitExclude(excludeDraft)}
				>
					{t("irParagraphWorkbench.roamAddFolder")}
				</button>
			</div>
		</div>
	</div>
</div>

<style>
	.ir-paragraph-roam-settings {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.ir-paragraph-roam-settings__block {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.ir-paragraph-roam-settings__list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.ir-paragraph-roam-settings__row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 4px 8px;
		border-radius: var(--radius-s);
		background: var(--background-secondary);
	}

	.ir-paragraph-roam-settings__path {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--font-ui-small);
		color: var(--text-normal);
	}

	.ir-paragraph-roam-settings__add {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.ir-paragraph-roam-settings__add :global(.folder-search-input-host) {
		flex: 1;
		min-width: 0;
	}

	.ir-paragraph-roam-settings__add-btn {
		flex-shrink: 0;
	}
</style>
