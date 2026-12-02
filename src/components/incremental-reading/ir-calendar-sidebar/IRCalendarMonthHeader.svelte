<script lang="ts">
  import ObsidianIcon from '../../ui/ObsidianIcon.svelte';
  import type { IRCalendarDataPhase } from '../ir-calendar-sidebar-types';

  interface Props {
    t: (key: string, vars?: Record<string, string | number>) => string;
    monthNumber: number;
    monthYear: number;
    topicFilterLabel: string;
    showTopicFilter: boolean;
    sourceFilePath: string;
    showCalendarTools: boolean;
    hasContinueReadingSuggestionOffer: boolean;
    calendarDataPhase: IRCalendarDataPhase;
    continueReadingTriggerEl?: HTMLButtonElement | null;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onGoToToday: () => void;
    onOpenContinueReadingSuggestions: () => void;
    onOpenTopicFilterMenu: (event: MouseEvent) => void;
  }

  let {
    t,
    monthNumber,
    monthYear,
    topicFilterLabel,
    showTopicFilter,
    sourceFilePath,
    showCalendarTools,
    hasContinueReadingSuggestionOffer,
    calendarDataPhase,
    continueReadingTriggerEl = $bindable(null),
    onPrevMonth,
    onNextMonth,
    onGoToToday,
    onOpenContinueReadingSuggestions,
    onOpenTopicFilterMenu,
  }: Props = $props();
</script>

<!-- Not a file-explorer nav-header: keep month/topic chrome out of that contract. -->
<div class="calendar-header">
  <div class="calendar-title-group">
    <span class="month-title">
      <span class="month-title__month">{monthNumber}</span>
      <span class="month-title__year">{monthYear}</span>
    </span>
    {#if showTopicFilter}
      <button
        type="button"
        class="month-focus-topic clickable-icon"
        title={sourceFilePath || topicFilterLabel}
        aria-label={t('irSidebar.header.topicFilterAriaLabel')}
        aria-haspopup="menu"
        onclick={onOpenTopicFilterMenu}
      >
        <span class="month-focus-topic__label">
          {t('irSidebar.header.topicPrefix')}：{topicFilterLabel}
        </span>
        <ObsidianIcon name="chevron-down" size={12} />
      </button>
    {/if}
  </div>
  <div class="calendar-header-actions">
    <div class="month-nav" aria-label={t('irSidebar.title')}>
      <button
        class="calendar-tool-btn clickable-icon nav-btn"
        type="button"
        onclick={onPrevMonth}
        aria-label={t('irSidebar.header.prevMonth')}
        title={t('irSidebar.header.prevMonth')}
      >
        <ObsidianIcon name="chevron-left" size={14} />
      </button>
      <button class="today-btn clickable-icon" type="button" onclick={onGoToToday} title={t('irSidebar.header.today')}>
        {t('irSidebar.header.today')}
      </button>
      <button
        class="calendar-tool-btn clickable-icon nav-btn"
        type="button"
        onclick={onNextMonth}
        aria-label={t('irSidebar.header.nextMonth')}
        title={t('irSidebar.header.nextMonth')}
      >
        <ObsidianIcon name="chevron-right" size={14} />
      </button>
    </div>
    {#if showCalendarTools}
      <div class="calendar-tools" role="toolbar" aria-label={t('irSidebar.title')}>
        {#if hasContinueReadingSuggestionOffer}
          <button
            class="today-btn clickable-icon continue-reading-trigger-btn"
            type="button"
            bind:this={continueReadingTriggerEl}
            onclick={onOpenContinueReadingSuggestions}
            title={t('irSidebar.calendar.openContinueReading')}
            aria-label={t('irSidebar.calendar.openContinueReading')}
          >
            {t('irSidebar.calendar.suggestionsShort')}
          </button>
        {/if}
        {#if calendarDataPhase === 'degraded'}
          <span
            class="calendar-sync-status calendar-sync-status--degraded"
            aria-live="polite"
            title={t('irSidebar.calendar.performanceGuardTitle')}
          >
            <ObsidianIcon name="gauge" size={14} />
            <span class="calendar-sync-status__label">{t('irSidebar.calendar.performanceGuardLabel')}</span>
          </span>
        {:else if calendarDataPhase === 'error_recoverable'}
          <span
            class="calendar-sync-status calendar-sync-status--recoverable"
            aria-live="polite"
            title={t('irSidebar.calendar.backgroundRetryTitle')}
          >
            <ObsidianIcon name="alert-triangle" size={14} />
            <span class="calendar-sync-status__label">{t('irSidebar.calendar.backgroundRetryLabel')}</span>
          </span>
        {/if}
      </div>
    {/if}
  </div>
</div>
