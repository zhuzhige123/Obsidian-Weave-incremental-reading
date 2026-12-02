<script lang="ts">
  import ObsidianIcon from '../../ui/ObsidianIcon.svelte';
  import {
    IR_CALENDAR_TIMER_TICK_MS,
    formatTimerDuration,
  } from '../ir-calendar-timer-utils';

  interface Props {
    timerLabel: string;
    startedAtMs: number;
    baseSeconds: number;
    onPause: () => void;
  }

  let { timerLabel, startedAtMs, baseSeconds, onPause }: Props = $props();

  let nowMs = $state(Date.now());

  $effect(() => {
    nowMs = Date.now();
    const intervalId = window.setInterval(() => {
      nowMs = Date.now();
    }, IR_CALENDAR_TIMER_TICK_MS);
    return () => window.clearInterval(intervalId);
  });

  const timerDurationLabel = $derived(
    formatTimerDuration(
      baseSeconds + Math.max(0, Math.floor((nowMs - startedAtMs) / 1000)),
    ),
  );
</script>

<div class="footer-timer-bar">
  <div class="footer-timer-info">
    <span class="footer-timer-kicker">Active timer</span>
    <span class="footer-timer-title" title={timerLabel}>{timerLabel}</span>
  </div>
  <div class="footer-timer-meta">
    <span class="footer-timer-value">{timerDurationLabel}</span>
    <button
      type="button"
      class="footer-timer-pause"
      onclick={onPause}
      title="Pause timer"
      aria-label="Pause timer"
    >
      <ObsidianIcon name="pause" size={12} />
    </button>
  </div>
</div>
