<script lang="ts">
  import EnhancedActivationForm from "./components/EnhancedActivationForm.svelte";
  import EnhancedLicenseStatusCard from "./components/EnhancedLicenseStatusCard.svelte";
  import LicensePurchaseLink from "./components/LicensePurchaseLink.svelte";
  import {
    getPluginEffectiveLicenseState,
    getPluginActivationRemovalKind,
    getPluginLocalLicenses,
    removePluginActivation,
  } from "../../utils/plugin-license";
  import { emitWeaveLicenseChanged } from "../../utils/license-sync-bridge";
  import { showObsidianConfirm } from "../../utils/obsidian-confirm";
  import { showNotification } from "../../utils/notifications";
  import { writeSystemClipboardText } from "../../utils/system-clipboard";
  import { PremiumFeatureGuard } from "../../services/premium/PremiumFeatureGuard";
  import { resolveEffectiveLicenseState } from "../../utils/license-state";
  import {
    hasPersistedLicenseRecord,
    mapPhaseToRuntimeStatus,
    resolveLicenseUiPhase,
  } from "../../utils/license-ui-phase";
  import type { LicenseValidationIssue } from "../../utils/license-validation-issue";
  import { tr } from "../../utils/i18n";
  import { get } from "svelte/store";
  import { onMount } from "svelte";

  interface Props {
    plugin: any;
  }

  let { plugin }: Props = $props();
  let t = $derived($tr);

  let stateVersion = $state(0);
  let isRemoving = $state(false);
  let isSavingCode = $state(false);
  let isRevalidating = $state(false);
  let runtimePremiumActive = $state(false);
  let verificationPending = $state(false);
  let validationIssue = $state<LicenseValidationIssue | null>(null);
  let offlineGraceExpiresAtMs = $state<number | null>(null);

  function refreshSnapshot(): void {
    stateVersion += 1;
  }

  function syncRuntimeLicenseUi(): void {
    const guard = PremiumFeatureGuard.getInstance();
    runtimePremiumActive = get(guard.isPremiumActive);
    verificationPending = get(guard.isLicenseVerificationPending);
    validationIssue = get(guard.lastValidationIssue);
    offlineGraceExpiresAtMs = get(guard.offlineGraceExpiresAtMs);
    refreshSnapshot();
  }

  onMount(() => {
    syncRuntimeLicenseUi();
    void plugin.refreshPremiumState?.().finally(() => {
      syncRuntimeLicenseUi();
    });

    const guard = PremiumFeatureGuard.getInstance();
    const unsubPremium = guard.isPremiumActive.subscribe(() => syncRuntimeLicenseUi());
    const unsubPending = guard.isLicenseVerificationPending.subscribe(() => syncRuntimeLicenseUi());
    const unsubIssue = guard.lastValidationIssue.subscribe(() => syncRuntimeLicenseUi());
    const unsubOfflineGrace = guard.offlineGraceExpiresAtMs.subscribe(() => syncRuntimeLicenseUi());
    return () => {
      unsubPremium();
      unsubPending();
      unsubIssue();
      unsubOfflineGrace();
    };
  });

  let candidateLicenseState = $derived.by(() => {
    stateVersion;
    return PremiumFeatureGuard.getInstance().getCandidateEffectiveState();
  });

  let hasLocalPremiumCandidate = $derived(candidateLicenseState.isPremiumActive);

  let hasLicenseRecord = $derived.by(() => {
    stateVersion;
    return hasPersistedLicenseRecord({
      localLicenses: getPluginLocalLicenses(plugin),
      inheritedLicenses: plugin.getInheritedLicenses?.() ?? [],
      legacyLicense: plugin.settings?.license,
    });
  });

  let licenseUiPhase = $derived.by(() =>
    resolveLicenseUiPhase({
      hasLicenseRecord,
      runtimePremiumActive,
      verificationPending,
      offlineGraceExpiresAtMs,
    })
  );

  let runtimeStatus = $derived(mapPhaseToRuntimeStatus(licenseUiPhase));

  let displayLicenseState = $derived.by(() => {
    stateVersion;
    if (runtimePremiumActive) {
      return PremiumFeatureGuard.getInstance().getEffectiveState();
    }
    if (hasLocalPremiumCandidate) {
      return candidateLicenseState;
    }
    if (hasLicenseRecord) {
      return resolveEffectiveLicenseState({
        product: plugin.getLicensedProductId(),
        localLicenses: getPluginLocalLicenses(plugin),
        inheritedLicenses: plugin.getInheritedLicenses?.() ?? [],
      });
    }
    return getPluginEffectiveLicenseState(plugin);
  });

  let currentLicense = $derived.by(() => {
    stateVersion;
    return (
      displayLicenseState.primaryLicense ||
      displayLicenseState.localLicenses.find((license) => license.activationCode?.trim()) ||
      displayLicenseState.inheritedLicenses.find((license) => license.activationCode?.trim()) ||
      (plugin.settings?.license?.activationCode ? plugin.settings.license : null) ||
      null
    );
  });

  async function save(): Promise<void> {
    await plugin.saveSettings();
    syncRuntimeLicenseUi();
  }

  async function saveActivationCode(): Promise<void> {
    if (isSavingCode || isRemoving || isRevalidating) {
      return;
    }

    const activationCode = currentLicense?.activationCode?.trim();
    if (!activationCode) {
      showNotification(t("about.license.notices.noSavableCode"), "info");
      return;
    }

    isSavingCode = true;
    try {
      const copied = await writeSystemClipboardText(activationCode);
      showNotification(
        copied
          ? t("about.license.notices.codeCopied")
          : t("about.license.notices.codeCopyFailed"),
        copied ? "success" : "error"
      );
    } finally {
      isSavingCode = false;
    }
  }

  async function revalidateLicense(): Promise<void> {
    if (isRevalidating || isRemoving || isSavingCode) {
      return;
    }

    isRevalidating = true;
    try {
      await plugin.refreshPremiumState?.({ forceCloudValidation: true });
      syncRuntimeLicenseUi();
      const guard = PremiumFeatureGuard.getInstance();
      const premiumActive = get(guard.isPremiumActive);
      const stillOfflineGrace =
        premiumActive &&
        typeof get(guard.offlineGraceExpiresAtMs) === "number" &&
        (get(guard.offlineGraceExpiresAtMs) as number) > Date.now();
      if (premiumActive && !stillOfflineGrace) {
        showNotification(t("about.license.notices.verifySuccess"), "success");
      } else if (stillOfflineGrace) {
        showNotification(t("about.license.statusCard.offlineGraceBadge"), "info");
      } else {
        showNotification(t("about.license.notices.revalidateStillFailed"), "info");
      }
    } catch {
      showNotification(t("about.license.notices.verifyFailed"), "error");
    } finally {
      isRevalidating = false;
      syncRuntimeLicenseUi();
    }
  }

  async function resetLicense(): Promise<void> {
    if (isRemoving || isSavingCode || isRevalidating) {
      return;
    }

    const removalKind = getPluginActivationRemovalKind(plugin, { disableInheritedLicenses: true });

    if (removalKind === "none") {
      await plugin.refreshPremiumState?.();
      syncRuntimeLicenseUi();
      showNotification(t("about.license.notices.noRecord"), "info");
      return;
    }

    const confirmed = await showObsidianConfirm(
      plugin.app,
      t("about.license.notices.resetConfirm"),
      { title: t("about.license.notices.resetConfirmTitle") }
    );

    if (!confirmed) {
      return;
    }

    isRemoving = true;

    try {
      const result = removePluginActivation(plugin, { disableInheritedLicenses: true });
      await plugin.saveSettings();
      await plugin.refreshPremiumState?.();
      emitWeaveLicenseChanged(plugin.app);

      const nextState = result.nextState;
      syncRuntimeLicenseUi();

      if (nextState.isPremiumActive || get(PremiumFeatureGuard.getInstance().isPremiumActive)) {
        showNotification(t("about.license.notices.removeAbnormal"), "error");
        return;
      }

      if (result.removalKind === "inherited-only") {
        showNotification(t("about.license.notices.inheritedDisabled"), "success");
        return;
      }

      showNotification(t("about.license.notices.resetSuccess"), "success");
    } catch {
      showNotification(t("about.license.notices.removeFailed"), "error");
    } finally {
      isRemoving = false;
      syncRuntimeLicenseUi();
    }
  }
</script>

<section class="standalone-ir-license-settings-panel">
  <div class="standalone-ir-license-settings-card">
    <div class="standalone-ir-license-settings-header">
      <div class="section-title-row">
        <h3 class="section-title with-accent-bar accent-purple">{t("about.license.title")}</h3>
        <LicensePurchaseLink app={plugin.app} />
      </div>
      <p class="section-description">{t('about.license.notices.standaloneDescription')}</p>
    </div>

    <div class="standalone-ir-license-settings-content">
    {#if runtimeStatus !== "inactive"}
      <EnhancedLicenseStatusCard
        license={currentLicense}
        {plugin}
        app={plugin.app}
        effectiveState={displayLicenseState}
        runtimeStatus={runtimeStatus}
        validationIssue={validationIssue}
        offlineGraceExpiresAtMs={offlineGraceExpiresAtMs}
        showActions={true}
        isSavingCode={isSavingCode}
        isResetting={isRemoving}
        isRevalidating={isRevalidating}
        onSaveCode={saveActivationCode}
        onVerify={revalidateLicense}
        onReset={resetLicense}
      />
    {:else}
      <EnhancedActivationForm
        {plugin}
        onSave={save}
        onActivationSuccess={() => {
          syncRuntimeLicenseUi();
        }}
        showHeader={false}
        displayState={displayLicenseState}
        standalone={false}
      />
    {/if}
    </div>
  </div>
</section>

<style>
  .standalone-ir-license-settings-panel {
    --ir-license-settings-gap-sm: 0.35rem;
    --ir-license-settings-gap-lg: 1rem;
    --ir-license-settings-panel-padding: 1rem;
    --ir-license-settings-radius-panel: 18px;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .standalone-ir-license-settings-card {
    display: flex;
    flex-direction: column;
    gap: var(--ir-license-settings-gap-lg);
    padding: var(--ir-license-settings-panel-padding);
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--ir-license-settings-radius-panel);
    background: color-mix(in oklab, var(--background-primary), var(--background-secondary) 26%);
  }

  .standalone-ir-license-settings-header {
    display: flex;
    flex-direction: column;
    gap: var(--ir-license-settings-gap-sm);
    min-width: 0;
  }

  .section-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ir-license-settings-gap-lg);
    min-width: 0;
  }

  .section-title-row .section-title {
    flex: 1 1 auto;
    min-width: 0;
  }

  .standalone-ir-license-settings-content {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--ir-license-settings-gap-lg);
  }

  .section-title {
    margin: 0;
    font-size: var(--font-ui-medium, 1rem);
    font-weight: 600;
    color: var(--text-normal);
    line-height: 1.4;
  }

  .section-title.with-accent-bar {
    position: relative;
    padding-left: 16px;
  }

  .section-title.with-accent-bar::before {
    content: "";
    position: absolute;
    left: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 4px;
    height: 80%;
    border-radius: var(--radius-s, 2px);
  }

  .section-title.accent-purple::before {
    background: linear-gradient(
      135deg,
      color-mix(in oklab, var(--color-purple), transparent 20%),
      color-mix(in oklab, var(--color-purple), transparent 40%)
    );
  }

  .section-description {
    margin: 0;
    font-size: var(--font-ui-smaller, 0.85rem);
    color: var(--text-muted);
    line-height: 1.55;
  }

  .standalone-ir-license-settings-content :global(.enhanced-activation-form .activation-form) {
    gap: 1.1rem;
  }

  /* Email rows: label | control. Sponsor block stays full-width stack (Reader parity). */
  .standalone-ir-license-settings-content
    :global(.enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section)) {
    display: grid;
    grid-template-columns: minmax(7rem, 9rem) minmax(0, 1fr);
    column-gap: var(--ir-license-settings-gap-lg);
    row-gap: var(--ir-license-settings-gap-sm);
    align-items: start;
  }

  .standalone-ir-license-settings-content
    :global(
      .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .input-label
    ) {
    display: block;
    grid-column: 1;
    padding-top: 0.4rem;
  }

  .standalone-ir-license-settings-content
    :global(
      .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .input-hint
    ) {
    display: none;
  }

  .standalone-ir-license-settings-content
    :global(
      .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .email-input
    ),
  .standalone-ir-license-settings-content
    :global(
      .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .email-hint
    ) {
    grid-column: 2;
    width: 100%;
  }

  .standalone-ir-license-settings-content :global(.enhanced-activation-form .sponsor-profile-section) {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .standalone-ir-license-settings-content :global(.enhanced-activation-form .sponsor-profile-section .input-label) {
    display: block;
    padding-top: 0;
    grid-column: unset;
  }

  .standalone-ir-license-settings-content :global(.enhanced-activation-form .sponsor-profile-section .email-input),
  .standalone-ir-license-settings-content :global(.enhanced-activation-form .sponsor-profile-section .email-hint) {
    grid-column: unset;
    width: 100%;
  }

  .standalone-ir-license-settings-content :global(.enhanced-activation-form .action-section) {
    justify-content: flex-end;
  }

  @media (max-width: 720px) {
    .standalone-ir-license-settings-card {
      padding: calc(var(--ir-license-settings-panel-padding) - 0.1rem);
      border-radius: var(--radius-l, 14px);
    }

    .section-title-row {
      flex-wrap: wrap;
      row-gap: var(--ir-license-settings-gap-sm);
    }

    .standalone-ir-license-settings-content
      :global(.enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section)) {
      grid-template-columns: 1fr;
      row-gap: 0.25rem;
    }

    .standalone-ir-license-settings-content
      :global(
        .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .input-label
      ),
    .standalone-ir-license-settings-content
      :global(
        .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .email-input
      ),
    .standalone-ir-license-settings-content
      :global(
        .enhanced-activation-form .input-section:not(:first-child):not(.sponsor-profile-section) .email-hint
      ) {
      grid-column: 1;
    }

    .standalone-ir-license-settings-content :global(.enhanced-activation-form .action-section) {
      justify-content: center;
    }
  }
</style>
