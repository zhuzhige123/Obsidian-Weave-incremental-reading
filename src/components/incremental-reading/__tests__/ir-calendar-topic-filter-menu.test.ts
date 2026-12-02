import { Menu, type MenuItem } from "../../../tests/mocks/obsidian";
import { populateCalendarTopicFilterMenu } from "../ir-calendar-topic-filter-menu";

type TrackingMenu = Menu & {
	findItemByTitle(title: string): MenuItem | undefined;
};

describe("populateCalendarTopicFilterMenu", () => {
	it("勾选「全部」并在选择专题时回调", () => {
		const menu = new Menu() as TrackingMenu;
		const onSelectAll = vi.fn();
		const onSelectTopic = vi.fn();

		populateCalendarTopicFilterMenu(menu, {
			allTitle: "全部专题",
			emptyTitle: "暂无专题",
			activeDeckId: "",
			topics: [
				{ id: "deck-a", name: "基础阅读点" },
				{ id: "deck-b", name: "进阶" },
			],
			onSelectAll,
			onSelectTopic,
		});

		expect(menu.findItemByTitle("全部专题")?.isChecked()).toBe(true);
		expect(menu.findItemByTitle("基础阅读点")?.isChecked()).toBe(false);

		menu.findItemByTitle("基础阅读点")?.trigger();
		expect(onSelectTopic).toHaveBeenCalledWith({
			id: "deck-a",
			name: "基础阅读点",
		});
		expect(onSelectAll).not.toHaveBeenCalled();
	});

	it("当前专题勾选，选「全部」时清空筛选", () => {
		const menu = new Menu() as TrackingMenu;
		const onSelectAll = vi.fn();
		const onSelectTopic = vi.fn();

		populateCalendarTopicFilterMenu(menu, {
			allTitle: "全部专题",
			emptyTitle: "暂无专题",
			activeDeckId: "deck-b",
			topics: [
				{ id: "deck-a", name: "基础阅读点" },
				{ id: "deck-b", name: "进阶" },
			],
			onSelectAll,
			onSelectTopic,
		});

		expect(menu.findItemByTitle("全部专题")?.isChecked()).toBe(false);
		expect(menu.findItemByTitle("进阶")?.isChecked()).toBe(true);

		menu.findItemByTitle("全部专题")?.trigger();
		expect(onSelectAll).toHaveBeenCalledTimes(1);
		expect(onSelectTopic).not.toHaveBeenCalled();
	});

	it("无专题时展示禁用空态", () => {
		const menu = new Menu() as TrackingMenu;

		populateCalendarTopicFilterMenu(menu, {
			allTitle: "全部专题",
			emptyTitle: "暂无专题",
			activeDeckId: "",
			topics: [],
			onSelectAll: vi.fn(),
			onSelectTopic: vi.fn(),
		});

		expect(menu.findItemByTitle("全部专题")?.isChecked()).toBe(true);
		expect(menu.findItemByTitle("暂无专题")?.isDisabled()).toBe(true);
	});
});
