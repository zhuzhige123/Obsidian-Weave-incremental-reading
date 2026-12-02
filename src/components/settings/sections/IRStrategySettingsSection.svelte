<script lang="ts">
  import { tr } from '../../../utils/i18n';
  import type { IncrementalReadingSettings } from '../../../types/plugin-settings.d';
  import ObsidianSettingToggle from '../components/ObsidianSettingToggle.svelte';
  import ObsidianSettingSlider from '../components/ObsidianSettingSlider.svelte';

  interface Props {
    settings: { incrementalReading?: IncrementalReadingSettings };
    handleFlowStretchChange: (value: number) => void;
    handleLoadBasedDeferChange: (enabled: boolean) => void;
    handleHorizonSmoothingChange: (enabled: boolean) => void;
    handleHorizonSpreadDaysChange: (value: number) => void;
    handleMaxAppearancesChange: (value: number) => void;
    showSection?: boolean;
    strategyTitle?: string;
    maxAppearancesLabel?: string;
  }

  let {
    settings,
    handleFlowStretchChange,
    handleLoadBasedDeferChange,
    handleHorizonSmoothingChange,
    handleHorizonSpreadDaysChange,
    handleMaxAppearancesChange,
    showSection = true,
    strategyTitle,
    maxAppearancesLabel
  }: Props = $props();

  let t = $derived($tr);
</script>

{#if showSection}
<div class="settings-group">
  <h4 class="group-title with-accent-bar accent-purple">{strategyTitle ?? t('irSettings.strategyTitle')}</h4>

  <div class="group-content">
    <ObsidianSettingToggle
      name={t('irSettings.enableLoadDeferLabel')}
      desc={t('irSettings.enableLoadDeferDesc')}
      value={settings.incrementalReading?.enableLoadBasedDefer !== false}
      onChange={handleLoadBasedDeferChange}
    />

    <ObsidianSettingSlider
      name={t('irSettings.flowStretchLabel')}
      desc={t('irSettings.flowStretchDesc')}
      min={0}
      max={40}
      step={5}
      value={settings.incrementalReading?.flowStretchPercent ?? 15}
      disabled={settings.incrementalReading?.enableLoadBasedDefer === false}
      onChange={handleFlowStretchChange}
      formatValue={(value) => `${value}%`}
    />

    <ObsidianSettingToggle
      name={t('irSettings.enableHorizonSmoothingLabel')}
      desc={t('irSettings.enableHorizonSmoothingDesc')}
      value={settings.incrementalReading?.enableHorizonSmoothing !== false}
      onChange={handleHorizonSmoothingChange}
    />

    <ObsidianSettingSlider
      name={t('irSettings.horizonSpreadDaysLabel')}
      desc={t('irSettings.horizonSpreadDaysDesc')}
      min={5}
      max={14}
      step={1}
      value={settings.incrementalReading?.horizonSpreadDays ?? 7}
      disabled={settings.incrementalReading?.enableHorizonSmoothing === false}
      onChange={handleHorizonSpreadDaysChange}
      formatValue={(value) => `${value}${t('irSettings.unitDays')}`}
    />

    <ObsidianSettingSlider
      name={maxAppearancesLabel ?? t('irSettings.maxAppearancesLabel')}
      desc={t('irSettings.maxAppearancesDesc')}
      min={1}
      max={5}
      step={1}
      value={settings.incrementalReading?.maxAppearancesPerDay ?? 2}
      onChange={handleMaxAppearancesChange}
      formatValue={(value) => `${value}${t('irSettings.unitTimes')}`}
    />
  </div>
</div>
{/if}

<style>
  :global(.weave-settings .accent-purple) {
    --accent-color: #8b5cf6;
  }

  :global(.weave-settings .with-accent-bar.accent-purple::before) {
    background: linear-gradient(180deg, #8b5cf6, #7c3aed);
  }
</style>
