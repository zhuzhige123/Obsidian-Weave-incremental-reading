<script lang="ts">
  import ObsidianIcon from '../../ui/ObsidianIcon.svelte';
  import { obsidianIcon } from '../../../utils/obsidian-icon-action';
  import type { IRCalendarSelectedDayLoadStats } from '../ir-calendar-sidebar-types';

  interface Props {
    t: (key: string, vars?: Record<string, string | number>) => string;
    /**
     * ItemView.containerEl (`.workspace-leaf-content`). Toolbar must live here as a
     * sibling of `.view-content`, matching file-explorer, so Obsidian phone/theme
     * rules for `.nav-header` / `.nav-buttons-container` apply unchanged.
     */
    leafContentEl?: HTMLElement | null;
    showTodayAllDoneHeaderChip: boolean;
    showDayLoadInfoButton: boolean;
    selectedDayLoadStats: IRCalendarSelectedDayLoadStats | null;
    dayLoadPopoverOpen: boolean;
    showSearchPanel: boolean;
    dayLoadTriggerEl?: HTMLButtonElement | null;
    calendarToolsTriggerEl?: HTMLButtonElement | null;
    onAddReadingTarget: () => void;
    onScanTopics: () => void;
    onToggleDayLoadPopover: (event: MouseEvent) => void;
    onToggleSearchPanel: () => void;
    onShowMonthCalendarToolsMenu: (event: MouseEvent) => void;
  }

  let {
    t,
    leafContentEl = null,
    showTodayAllDoneHeaderChip,
    showDayLoadInfoButton,
    selectedDayLoadStats,
    dayLoadPopoverOpen,
    showSearchPanel,
    dayLoadTriggerEl = $bindable(null),
    calendarToolsTriggerEl = $bindable(null),
    onAddReadingTarget,
    onScanTopics,
    onToggleDayLoadPopover,
    onToggleSearchPanel,
    onShowMonthCalendarToolsMenu,
  }: Props = $props();

  let todayCompleteHintPinned = $state(false);
  let todayCompleteChipEl = $state<HTMLButtonElement | null>(null);
  let rootEl = $state<HTMLDivElement | null>(null);

  function toggleTodayCompleteHint(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    todayCompleteHintPinned = !todayCompleteHintPinned;
  }

  $effect(() => {
    if (!showTodayAllDoneHeaderChip) {
      todayCompleteHintPinned = false;
    }
  });

  $effect(() => {
    if (!todayCompleteHintPinned) {
      return;
    }

    function handlePointerDown(event: PointerEvent): void {
      const target = event.target;
      if (target instanceof Node && todayCompleteChipEl?.contains(target)) {
        return;
      }
      todayCompleteHintPinned = false;
    }

    activeDocument.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      activeDocument.removeEventListener('pointerdown', handlePointerDown, true);
    };
  });

  /**
   * File-explorer contract:
   *   .workspace-leaf-content > .nav-header > .nav-buttons-container
   *   .workspace-leaf-content > .view-content | .nav-files-container
   * Keep that sibling relationship so platform CSS (phone bottom pin, theme
   * `position: static` restore) owns placement — no plugin absolute/order hacks.
   */
  $effect(() => {
    const host = leafContentEl;
    const el = rootEl;
    if (!(host instanceof HTMLElement) || !(el instanceof HTMLElement)) {
      return;
    }

    const viewContent = host.querySelector(':scope > .view-content');
    if (viewContent instanceof HTMLElement) {
      if (el.parentElement !== host || el.nextElementSibling !== viewContent) {
        host.insertBefore(el, viewContent);
      }
    } else if (el.parentElement !== host) {
      host.appendChild(el);
    }

    return () => {
      el.remove();
    };
  });
</script>

<!--
  Official classes only: nav-header > nav-buttons-container > clickable-icon.nav-action-button.
  DOM is portaled to leafContentEl (sibling of .view-content), same as file-explorer.
-->
<div
  bind:this={rootEl}
  class="nav-header calendar-top-tools"
  role="toolbar"
  aria-label={t('irSidebar.calendar.topToolbarAria')}
>
  <div class="nav-buttons-container">
    <button
      class="clickable-icon nav-action-button"
      type="button"
      onclick={onAddReadingTarget}
      title={t('irCommands.addReadingTarget')}
      aria-label={t('irCommands.addReadingTarget')}
      use:obsidianIcon={'plus'}
    ></button>
    <button
      class="clickable-icon nav-action-button"
      type="button"
      onclick={onScanTopics}
      title={t('irSidebar.calendar.scanTopics')}
      aria-label={t('irSidebar.calendar.scanTopics')}
      use:obsidianIcon={'scan-search'}
    ></button>
    {#if showDayLoadInfoButton}
      <button
        class="clickable-icon nav-action-button day-load-trigger-btn"
        class:day-load-trigger-btn--warning={selectedDayLoadStats?.overloadLevel === 'warning'}
        class:day-load-trigger-btn--overloaded={selectedDayLoadStats?.overloadLevel === 'overloaded'}
        type="button"
        bind:this={dayLoadTriggerEl}
        onclick={onToggleDayLoadPopover}
        title={t('irSidebar.calendar.dayLoadInfoTitle')}
        aria-label={t('irSidebar.calendar.dayLoadInfo')}
        aria-expanded={dayLoadPopoverOpen}
        aria-haspopup="dialog"
        use:obsidianIcon={'gauge'}
      ></button>
    {/if}
    <button
      class="clickable-icon nav-action-button"
      type="button"
      class:is-active={showSearchPanel}
      onclick={onToggleSearchPanel}
      title={t('irSidebar.calendar.searchMaterials')}
      aria-label={t('irSidebar.calendar.searchMaterials')}
      use:obsidianIcon={'search'}
    ></button>
    <button
      class="clickable-icon nav-action-button"
      type="button"
      bind:this={calendarToolsTriggerEl}
      onclick={onShowMonthCalendarToolsMenu}
      title={t('irSidebar.calendar.moreActions')}
      aria-label={t('irSidebar.calendar.moreActions')}
      use:obsidianIcon={'settings'}
    ></button>
    {#if showTodayAllDoneHeaderChip}
      <button
        type="button"
        class="calendar-day-complete-chip clickable-icon nav-action-button"
        class:is-hint-visible={todayCompleteHintPinned}
        bind:this={todayCompleteChipEl}
        aria-label={t('irSidebar.calendar.todayAllDoneShort')}
        aria-describedby="calendar-day-complete-chip-hint"
        aria-expanded={todayCompleteHintPinned}
        onclick={toggleTodayCompleteHint}
      >
        <span
          id="calendar-day-complete-chip-hint"
          class="calendar-day-complete-chip__hint"
          role="tooltip"
        >
          <span class="calendar-day-complete-chip__hint-title">{t('irSidebar.calendar.todayAllDoneShort')}</span>
          <span class="calendar-day-complete-chip__hint-detail">{t('irSidebar.calendar.todayAllDone')}</span>
        </span>
        <ObsidianIcon name="check-circle" size={14} />
      </button>
    {/if}
  </div>
</div>
