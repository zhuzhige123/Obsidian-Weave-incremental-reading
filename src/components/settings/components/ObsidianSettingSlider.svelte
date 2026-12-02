<!--
  Mounts an Obsidian native Setting slider inside Svelte settings panels.
-->
<script lang="ts">
  import { Setting } from "obsidian";

  interface Props {
    name: string;
    desc?: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    disabled?: boolean;
    /** Optional value label shown beside the slider (units / formatting). */
    formatValue?: (value: number) => string;
    onChange: (value: number) => void;
    className?: string;
  }

  let {
    name,
    desc = "",
    value,
    min,
    max,
    step = 1,
    disabled = false,
    formatValue,
    onChange,
    className = "",
  }: Props = $props();

  let host = $state<HTMLElement | null>(null);

  $effect(() => {
    const el = host;
    if (!el) {
      return;
    }

    const current = value;
    void name;
    void desc;
    void min;
    void max;
    void step;
    void disabled;
    void formatValue;

    el.replaceChildren();
    const setting = new Setting(el).setName(name);
    if (desc) {
      setting.setDesc(desc);
    }
    setting.addSlider((slider) => {
      slider.setLimits(min, max, step).setValue(current).setDisabled(disabled).onChange(onChange);
      // Avoid Obsidian's raw numeric label when we already render a unit-aware value.
      if (!formatValue) {
        slider.setDynamicTooltip();
      }
    });
    if (formatValue) {
      setting.controlEl.createSpan({
        cls: "ir-obsidian-setting-slider-value",
        text: formatValue(current),
      });
    }
  });
</script>

<div
  class={`ir-obsidian-setting-slider-host${className ? ` ${className}` : ""}`}
  class:is-disabled={disabled}
  bind:this={host}
></div>

<style>
  .ir-obsidian-setting-slider-host {
    width: 100%;
  }

  .ir-obsidian-setting-slider-host :global(.setting-item) {
    border: none;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    padding: 0.65em 0;
  }

  .ir-obsidian-setting-slider-host :global(.setting-item-name) {
    color: var(--text-normal);
  }

  .ir-obsidian-setting-slider-host :global(.setting-item-description) {
    color: var(--text-muted);
  }

  .ir-obsidian-setting-slider-host :global(.ir-obsidian-setting-slider-value) {
    min-width: 3.25rem;
    text-align: right;
    color: var(--text-muted);
    font-size: var(--font-ui-smaller);
    font-variant-numeric: tabular-nums;
  }

  /* Hide Obsidian's inline raw value when we render a unit-aware label. */
  .ir-obsidian-setting-slider-host :global(.setting-item-control > span:not(.ir-obsidian-setting-slider-value)),
  .ir-obsidian-setting-slider-host :global(.setting-item-control > .tooltip) {
    display: none;
  }

  .ir-obsidian-setting-slider-host.is-disabled {
    opacity: 0.55;
  }
</style>
