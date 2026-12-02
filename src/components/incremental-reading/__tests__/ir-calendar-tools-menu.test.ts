import { Menu, type MenuItem } from "../../../tests/mocks/obsidian";
import {
	populateCalendarFolderSubscriptionSyncMenu,
	populateCalendarMaterialImportMenu,
	populateCalendarPointDeckScanMenu,
	populateCalendarTodayBacklogRebalanceMenu,
	populateCalendarViewModeMenu,
} from "../ir-calendar-tools-menu";

type TrackingMenu = Menu & {
	findItemByTitle(title: string): MenuItem | undefined;
};

describe("populateCalendarViewModeMenu", () => {
	it("用父项子菜单承载三种月历视图并勾选当前模式", () => {
		const menu = new Menu() as TrackingMenu;
		const onSelectMode = vi.fn();

		populateCalendarViewModeMenu(menu, {
			viewModeTitle: "月历视图",
			currentMode: "one-row",
			modes: [
				{ mode: "one-row", title: "单行月历视图", icon: "minus" },
				{ mode: "two-row", title: "双行月历视图", icon: "list" },
				{ mode: "full", title: "完整月历视图", icon: "calendar" },
			],
			onSelectMode,
		});

		const parent = menu.findItemByTitle("月历视图");
		const submenu = parent?.getSubmenu() as TrackingMenu | null;
		expect(submenu).toBeTruthy();
		expect(submenu?.findItemByTitle("单行月历视图")?.isChecked()).toBe(true);
		expect(submenu?.findItemByTitle("双行月历视图")?.isChecked()).toBe(false);
		expect(submenu?.findItemByTitle("完整月历视图")?.isChecked()).toBe(false);

		submenu?.findItemByTitle("双行月历视图")?.trigger();
		expect(onSelectMode).toHaveBeenCalledWith("two-row");
	});
});

describe("populateCalendarPointDeckScanMenu", () => {
	it("提供扫描库中增量阅读专题文件入口", () => {
		const menu = new Menu() as TrackingMenu;
		const onScan = vi.fn();

		populateCalendarPointDeckScanMenu(menu, {
			scanTitle: "扫描库中增量阅读专题文件",
			onScan,
		});

		menu.findItemByTitle("扫描库中增量阅读专题文件")?.trigger();
		expect(onScan).toHaveBeenCalledTimes(1);
	});
});

describe("populateCalendarFolderSubscriptionSyncMenu", () => {
	it("提供更新订阅文件夹入口", () => {
		const menu = new Menu() as TrackingMenu;
		const onSync = vi.fn();

		populateCalendarFolderSubscriptionSyncMenu(menu, {
			syncTitle: "更新订阅文件夹",
			onSync,
		});

		menu.findItemByTitle("更新订阅文件夹")?.trigger();
		expect(onSync).toHaveBeenCalledTimes(1);
	});
});

describe("populateCalendarMaterialImportMenu", () => {
	it("提供导入阅读材料入口", () => {
		const menu = new Menu() as TrackingMenu;
		const onOpenImport = vi.fn();

		populateCalendarMaterialImportMenu(menu, {
			importTitle: "导入阅读材料",
			onOpenImport,
		});

		menu.findItemByTitle("导入阅读材料")?.trigger();
		expect(onOpenImport).toHaveBeenCalledTimes(1);
	});
});

describe("populateCalendarTodayBacklogRebalanceMenu", () => {
	it("提供整理今日积压入口", () => {
		const menu = new Menu() as TrackingMenu;
		const onRebalance = vi.fn();

		populateCalendarTodayBacklogRebalanceMenu(menu, {
			rebalanceTitle: "整理今日积压…",
			onRebalance,
		});

		menu.findItemByTitle("整理今日积压…")?.trigger();
		expect(onRebalance).toHaveBeenCalledTimes(1);
	});
});
