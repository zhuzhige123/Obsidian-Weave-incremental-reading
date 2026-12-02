import type { App } from "obsidian";
import type { IRTagGroupService } from "../../../services/incremental-reading/IRTagGroupService";
import type { IncrementalReadingSettings } from "../../../types/plugin-settings.d";

export interface IncrementalReadingSettingsHost {
	app: App;
	manifest?: {
		name?: string;
		version?: string;
	};
	settings: {
		weaveParentFolder?: string;
		incrementalReading?: IncrementalReadingSettings;
		showPremiumFeaturesPreview?: boolean;
		uiLanguage?: import("../../../utils/i18n").PluginUiLanguagePreference;
		calendarTutorialDismissed?: boolean;
	};
	irTagGroupService?: IRTagGroupService;
	getIncrementalReadingSettings(): IncrementalReadingSettings;
	saveIncrementalReadingSettings(
		settings: IncrementalReadingSettings,
		options?: { syncFolderSubscription?: boolean },
	): Promise<IncrementalReadingSettings>;
	saveSettings(): Promise<void>;
	openDataManagementModal?: () => void | Promise<void>;
	syncIncrementalReadingFolderSubscriptionFromSettings?: (options?: {
		trigger?: "startup" | "settings" | "file-change" | "manual";
		filePaths?: string[];
	}) => Promise<number>;
}
