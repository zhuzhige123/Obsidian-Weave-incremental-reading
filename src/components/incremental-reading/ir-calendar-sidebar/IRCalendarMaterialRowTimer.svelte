<script lang="ts">
  import type { ScheduleItem } from '../../../services/incremental-reading/IRCalendarScheduleItem';
  import type { IRCalendarActiveReadingTimerState } from '../../../stores/ir-calendar-timer-store';
  import ObsidianIcon from '../../ui/ObsidianIcon.svelte';
  import {
    IR_CALENDAR_TIMER_TICK_MS,
    formatCompactTimerDuration,
    formatTimerDuration,
    getDisplayedTimerSeconds,
    getReadingTimerButtonTitle,
  } from '../ir-calendar-timer-utils';

  interface Props {
    material: ScheduleItem;
    completed: boolean;
    busy: boolean;
    activeReadingTimer: IRCalendarActiveReadingTimerState | null;
    timerTotalsByBlockId: Record<string, number>;
    t: (key: string, vars?: Record<string, string | number>) => string;
    onToggle: (material: ScheduleItem) => void;
  }

  let {
    material,
    completed,
    busy,
    activeReadingTimer,
    timerTotalsByBlockId,
    t,
    onToggle,
  }: Props = $props();

  let nowMs = $state(Date.now());
  const isRunning = $derived(activeReadingTimer?.blockId === material.id);

  $effect(() => {
    if (!isRunning) {
      return;
    }
    nowMs = Date.now();
    const intervalId = window.setInterval(() => {
      nowMs = Date.now();
    }, IR_CALENDAR_TIMER_TICK_MS);
    return () => window.clearInterval(intervalId);
  });

  const displayedSeconds = $derived(
    getDisplayedTimerSeconds({
      blockId: material.id,
      activeReadingTimer,
      timerNowMs: isRunning ? nowMs : 0,
      timerTotalsByBlockId,
    })
  );

  const buttonTitle = $derived.by(() => {
    if (completed) {
      return t('irSidebar.calendar.timerDisabledCompleted');
    }
    return getReadingTimerButtonTitle({
      blockId: material.id,
      activeReadingTimer,
      timerNowMs: isRunning ? nowMs : 0,
      timerTotalsByBlockId,
      labels: {
        pauseReadingTimer: t('irSidebar.controls.pauseReadingTimer'),
        resumeTimer: (duration) => t('irSidebar.controls.resumeTimer', { duration }),
        startTimer: t('irSidebar.controls.startTimer'),
      },
    });
  });

  const ariaLabel = $derived.by(() => {
    if (completed) {
      return t('irSidebar.calendar.timerDisabledCompleted');
    }
    return isRunning
      ? t('irSidebar.controls.pauseReadingTimer')
      : t('irSidebar.controls.startTimer');
  });
</script>

<button
  type="button"
  class="clickable-icon reading-timer-btn"
  class:active={isRunning}
  class:tracked={!isRunning && displayedSeconds > 0}
  class:is-completed-locked={completed}
  aria-label={ariaLabel}
  title={buttonTitle}
  disabled={busy || completed}
  onclick={() => {
    void onToggle(material);
  }}
>
  <ObsidianIcon name={isRunning ? 'pause' : 'timer'} size={12} />
</button>
{#if displayedSeconds > 0}
  <span
    class="reading-timer-chip"
    class:active={isRunning}
    class:tracked={!isRunning}
    title={t('irSidebar.controls.recordedDuration', { duration: formatTimerDuration(displayedSeconds) })}
  >
    {formatCompactTimerDuration(displayedSeconds, {
      hoursShort: t('irSidebar.controls.timerHoursShort'),
      minutesShort: t('irSidebar.controls.timerMinutesShort'),
    })}
  </span>
{/if}

<style>
  .reading-timer-btn {
    width: 18px;
    height: 18px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--text-faint);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: all 0.15s ease;
  }

  .reading-timer-btn:hover:not(:disabled) {
    color: var(--text-normal);
    background: var(--background-modifier-hover);
  }

  .reading-timer-btn.tracked {
    color: var(--interactive-accent);
  }

  .reading-timer-btn.active {
    color: var(--color-red);
    background: color-mix(in srgb, var(--color-red) 14%, transparent);
  }

  .reading-timer-btn:disabled {
    opacity: 0.55;
    cursor: wait;
  }

  .reading-timer-btn:disabled.is-completed-locked {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .reading-timer-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 42px;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--background-modifier-border) 85%, transparent);
    background: color-mix(in srgb, var(--weave-ir-sidebar-elevated-background) 92%, transparent);
    color: var(--text-muted);
    font-size: 10px;
    font-weight: 600;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .reading-timer-chip.tracked {
    color: var(--interactive-accent);
    border-color: color-mix(in srgb, var(--interactive-accent) 32%, var(--background-modifier-border));
    background: color-mix(in srgb, var(--interactive-accent) 9%, var(--weave-ir-sidebar-surface-background));
  }

  .reading-timer-chip.active {
    color: var(--color-red);
    border-color: color-mix(in srgb, var(--color-red) 35%, var(--background-modifier-border));
    background: color-mix(in srgb, var(--color-red) 10%, var(--weave-ir-sidebar-surface-background));
  }
</style>
