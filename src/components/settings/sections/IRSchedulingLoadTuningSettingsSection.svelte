<script lang="ts">
  import { tr } from "../../../utils/i18n";
  import type { IncrementalReadingSettings } from "../../../types/plugin-settings.d";
  import ObsidianSettingSlider from "../components/ObsidianSettingSlider.svelte";
  import ObsidianSettingDropdown from "../components/ObsidianSettingDropdown.svelte";

  type DropdownOption = { id: string; label: string; desc?: string };

  interface Props {
    settings: { incrementalReading?: IncrementalReadingSettings };
    agingOptions: DropdownOption[];
    postponeOptions: DropdownOption[];
    handleAgingStrengthChange: (value: string) => void;
    handlePostponeStrategyChange: (value: string) => void;
    handlePriorityHalfLifeChange: (value: number) => void;
  }

  let {
    settings,
    agingOptions,
    postponeOptions,
    handleAgingStrengthChange,
    handlePostponeStrategyChange,
    handlePriorityHalfLifeChange,
  }: Props = $props();

  let t = $derived($tr);
  const agingDropdownOptions = $derived(
    agingOptions.map((opt) => ({ id: opt.id, label: opt.label })),
  );
  const postponeDropdownOptions = $derived(
    postponeOptions.map((opt) => ({ id: opt.id, label: opt.label })),
  );
</script>

<div class="settings-group">
  <h4 class="group-title with-accent-bar accent-rose">
    {t("irSettings.loadTuningTitle")}
  </h4>

  <div class="group-content">
    <ObsidianSettingDropdown
      name={t("irSettings.agingStrengthLabel")}
      desc={t("irSettings.agingStrengthDesc")}
      options={agingDropdownOptions}
      value={settings.incrementalReading?.agingStrength ?? "low"}
      onChange={handleAgingStrengthChange}
    />

    <ObsidianSettingDropdown
      name={t("irSettings.postponeLabel")}
      desc={t("irSettings.postponeDesc")}
      options={postponeDropdownOptions}
      value={settings.incrementalReading?.autoPostponeStrategy ?? "gentle"}
      onChange={handlePostponeStrategyChange}
    />

    <ObsidianSettingSlider
      name={t("irSettings.priorityHalfLifeLabel")}
      desc={t("irSettings.priorityHalfLifeDesc")}
      min={3}
      max={30}
      step={1}
      value={settings.incrementalReading?.priorityHalfLifeDays ?? 7}
      onChange={handlePriorityHalfLifeChange}
      formatValue={(value) => `${value}${t("irSettings.unitDays")}`}
    />
  </div>
</div>

<style>
  :global(.weave-settings .accent-rose) {
    --accent-color: #f43f5e;
  }

  :global(.weave-settings .with-accent-bar.accent-rose::before) {
    background: linear-gradient(180deg, #f43f5e, #e11d48);
  }
</style>
