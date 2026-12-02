export interface CalendarTopicFilterOption {
	id: string;
	name: string;
}

export interface CalendarTopicFilterMenuOptions {
	allTitle: string;
	emptyTitle: string;
	activeDeckId: string;
	topics: CalendarTopicFilterOption[];
	onSelectAll: () => void;
	onSelectTopic: (topic: CalendarTopicFilterOption) => void;
}

interface CalendarMenuItemLike {
	setTitle(title: string): this;
	setIcon(icon: string): this;
	setDisabled(disabled: boolean): this;
	setChecked?(checked: boolean): this;
	onClick(callback: () => void): this;
}

interface CalendarMenuLike {
	addItem(callback: (item: CalendarMenuItemLike) => void): unknown;
	addSeparator?(): unknown;
}

/**
 * Populate an Obsidian Menu for switching the calendar topic filter
 * between "all topics" and a specific topic.
 */
export function populateCalendarTopicFilterMenu(
	menu: CalendarMenuLike,
	options: CalendarTopicFilterMenuOptions,
): void {
	const activeDeckId = String(options.activeDeckId || "").trim();

	menu.addItem((item) => {
		item
			.setTitle(options.allTitle)
			.setIcon("layers")
			.setChecked?.(activeDeckId.length === 0)
			.onClick(() => {
				options.onSelectAll();
			});
	});

	if (options.topics.length === 0) {
		menu.addSeparator?.();
		menu.addItem((item) => {
			item.setTitle(options.emptyTitle).setIcon("inbox").setDisabled(true);
		});
		return;
	}

	menu.addSeparator?.();

	for (const topic of options.topics) {
		const topicId = String(topic.id || "").trim();
		if (!topicId) {
			continue;
		}
		menu.addItem((item) => {
			item
				.setTitle(String(topic.name || topicId).trim() || topicId)
				.setIcon("book-marked")
				.setChecked?.(topicId === activeDeckId)
				.onClick(() => {
					options.onSelectTopic({
						id: topicId,
						name: String(topic.name || "").trim() || topicId,
					});
				});
		});
	}
}
