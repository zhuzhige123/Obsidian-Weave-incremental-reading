<script lang="ts">
  /**
   * 增强的许可证状态卡片组件
   * 提供清晰、突出的激活状态显示
  */
  
  import type { EffectiveLicenseState } from '../../../types/license';
  import type { LicenseInfo } from '../../../types/license';
  import { currentLanguage, tr } from '../../../utils/i18n';
  import {
    formatLicenseDeviceStats,
    resolveLicenseDeviceStats,
  } from '../../../utils/license-device-stats';
  import type { LicenseValidationIssue } from '../../../utils/license-validation-issue';
  import { getOfflineGraceRemainingDays } from '../../../utils/offline-grace-remaining';
  import { showNotification } from '../../../utils/notifications';
  import type { LicenseCapablePluginLike } from '../../../utils/plugin-license';
  import {
    SPONSOR_NICKNAME_MAX_LENGTH,
    licenseCanSubmitSponsorNickname,
    normalizeSponsorDisplayPreference,
  } from '../../../utils/sponsor-nickname';
  import {
    submitSponsorAnonymous,
    submitSponsorNickname,
  } from '../../../utils/sponsor-profile';
  
  interface Props {
    license: LicenseInfo | null;
    plugin?: LicenseCapablePluginLike;
    app?: import('obsidian').App;
    effectiveState?: EffectiveLicenseState;
    runtimeStatus?: 'active' | 'pending' | 'failed' | 'inactive';
    validationIssue?: LicenseValidationIssue | null;
    offlineGraceExpiresAtMs?: number | null;
    showActions?: boolean;
    isSavingCode?: boolean;
    isResetting?: boolean;
    isRevalidating?: boolean;
    onSaveCode?: () => Promise<void>;
    onVerify?: () => Promise<void>;
    onReset?: () => Promise<void>;
  }
  
  let {
    license,
    plugin,
    app,
    effectiveState,
    runtimeStatus = 'inactive',
    validationIssue = null,
    offlineGraceExpiresAtMs = null,
    showActions = true,
    isSavingCode = false,
    isResetting = false,
    isRevalidating = false,
    onSaveCode,
    onVerify,
    onReset,
  }: Props = $props();
  let t = $derived($tr);
  let locale = $derived($currentLanguage);
  let sponsorDraftNickname = $state('');
  let sponsorSubmitting = $state(false);
 
  function formatLicenseSourcePluginName(sourcePluginId: string | undefined): string {
    if (sourcePluginId === 'weave') {
      return t('about.license.statusCard.weaveReview');
    }
    if (sourcePluginId === 'weave-epub-reader') {
      return t('about.license.statusCard.epubReader');
    }
    return t('about.license.statusCard.relatedProduct');
  }
  
  // 状态计算
  let localLicenseCount = $derived(effectiveState?.localLicenses.length ?? (license?.activationCode ? 1 : 0));

  let inheritedLicenseCount = $derived(effectiveState?.inheritedLicenses.length ?? 0);

  let displayLicense = $derived(effectiveState?.primaryLicense ?? license ?? null);

  let showsLicenseDetails = $derived(runtimeStatus !== 'inactive');

  let sponsorPreference = $derived(
    normalizeSponsorDisplayPreference(displayLicense?.sponsorDisplayPreference)
  );

  let showsAnonymousSponsor = $derived(
    !displayLicense?.sponsorNickname && sponsorPreference === 'anonymous'
  );

  let canFillSponsorNickname = $derived(
    runtimeStatus === 'active' &&
      Boolean(plugin) &&
      displayLicense?.source !== 'inherited' &&
      licenseCanSubmitSponsorNickname(displayLicense)
  );

  async function handleSubmitSponsorNickname(): Promise<void> {
    if (!plugin || sponsorSubmitting || !displayLicense) {
      return;
    }
    sponsorSubmitting = true;
    try {
      const result = await submitSponsorNickname(plugin, sponsorDraftNickname, displayLicense);
      if (!result.success) {
        showNotification(
          result.error || t('about.license.sponsorPrompt.submitFailed'),
          'error'
        );
        return;
      }
      sponsorDraftNickname = '';
      showNotification(
        result.deferredForNetwork
          ? t('about.license.sponsorPrompt.savedPendingSync')
          : t('about.license.sponsorPrompt.namedSuccess'),
        result.deferredForNetwork ? 'info' : 'success'
      );
    } finally {
      sponsorSubmitting = false;
    }
  }

  async function handleSubmitSponsorAnonymous(): Promise<void> {
    if (!plugin || sponsorSubmitting || !displayLicense) {
      return;
    }
    sponsorSubmitting = true;
    try {
      const result = await submitSponsorAnonymous(plugin, displayLicense);
      if (!result.success) {
        showNotification(
          result.error || t('about.license.sponsorPrompt.submitFailed'),
          'error'
        );
        return;
      }
      showNotification(
        result.deferredForNetwork
          ? t('about.license.sponsorPrompt.savedPendingSync')
          : t('about.license.sponsorPrompt.anonymousSuccess'),
        result.deferredForNetwork ? 'info' : 'success'
      );
    } finally {
      sponsorSubmitting = false;
    }
  }

  let isOfflineGrace = $derived(
    runtimeStatus === 'active' &&
      typeof offlineGraceExpiresAtMs === 'number' &&
      offlineGraceExpiresAtMs > Date.now()
  );

  let offlineGraceRemainingDays = $derived(
    isOfflineGrace && typeof offlineGraceExpiresAtMs === 'number'
      ? getOfflineGraceRemainingDays(offlineGraceExpiresAtMs)
      : 0
  );

  let licenseSourceLabel = $derived.by(() => {
    if (!displayLicense) return t('about.license.statusCard.notActivated');
    if (displayLicense.source === 'inherited') {
      return displayLicense.sourcePluginId
				? t('about.license.statusCard.sharedLicenseFrom', { product: formatLicenseSourcePluginName(displayLicense.sourcePluginId) })
				: t('about.license.statusCard.sharedLicense');
    }
    return t('about.license.statusCard.currentProductLicense');
  });

  let hasLocalLicense = $derived(localLicenseCount > 0);

  let isInheritedOnly = $derived(
    runtimeStatus === 'active' && !hasLocalLicense && inheritedLicenseCount > 0
  );

  let statusBadgeText = $derived.by(() => {
    if (runtimeStatus === 'pending') {
      return t('about.license.statusCard.verificationPending');
    }
    if (runtimeStatus === 'failed') {
      return t('about.license.statusCard.verificationFailed');
    }
    if (isInheritedOnly) {
      return t('about.license.statusCard.sharedLicense');
    }
    if (isOfflineGrace) {
      return t('about.license.statusCard.offlineGraceBadge');
    }
    if (runtimeStatus === 'active') {
      return t('about.license.statusCard.activated');
    }
    return t('about.license.statusCard.notActivated');
  });

  let statusBadgeClass = $derived.by(() => {
    if (runtimeStatus === 'pending') return 'pending';
    if (runtimeStatus === 'failed') return 'warning';
    if (isInheritedOnly) return 'inherited';
    if (isOfflineGrace) return 'offline-grace';
    if (runtimeStatus === 'active') return 'success';
    return 'inactive';
  });

  let cardClass = $derived.by(() => {
    if (isOfflineGrace) return 'offline-grace';
    if (runtimeStatus === 'active') return 'activated';
    if (runtimeStatus === 'pending' || runtimeStatus === 'failed') return 'verification-issue';
    return 'not-activated';
  });

  let issueMessage = $derived.by(() => {
    if (runtimeStatus === 'pending') {
      return t('about.license.statusCard.verificationPendingMessage');
    }
    if (runtimeStatus !== 'failed') {
      return '';
    }
    const kind = validationIssue?.kind ?? 'generic';
    if (kind === 'network') {
      return t('about.license.statusCard.networkIssue');
    }
    if (kind === 'device') {
      return t('about.license.statusCard.deviceIssue');
    }
    if (kind === 'incomplete') {
      return t('about.license.statusCard.incompleteIssue');
    }
    if (validationIssue?.detail) {
      return t('about.license.statusCard.genericIssue', {
        detail: validationIssue.detail,
      });
    }
    return t('about.license.statusCard.genericIssueFallback');
  });

  let offlineGraceMessage = $derived.by(() => {
    if (!isOfflineGrace) return '';
    if (offlineGraceRemainingDays <= 1) {
      return t('about.license.statusCard.offlineGraceMessageLessThanOneDay');
    }
    return t('about.license.statusCard.offlineGraceMessage', {
      days: String(offlineGraceRemainingDays),
    });
  });
  
  // 许可证类型显示
  let licenseTypeInfo = $derived.by(() => {
    if (!displayLicense?.licenseType) return { text: t('about.license.statusCard.unknown'), color: 'gray' };

    switch (displayLicense.licenseType) {
      case 'lifetime':
        return { text: t('about.license.statusCard.lifetimeBuyout'), color: 'premium' };
      case 'subscription':
        return { text: t('about.license.statusCard.subscriptionLicense'), color: 'subscription' };
      default:
        return { text: t('about.license.statusCard.license'), color: 'default' };
    }
  });
  
  // 到期状态
  let expiryInfo = $derived.by(() => {
    if (!displayLicense?.expiresAt) return null;
    
    const expiryDate = new Date(displayLicense.expiresAt);
    const now = new Date();
    const daysUntilExpiry = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysUntilExpiry < 0) {
      return { status: 'expired', text: t('about.license.statusCard.expired'), color: 'red' };
    } else if (daysUntilExpiry <= 30) {
      return { status: 'expiring', text: t('about.license.statusCard.daysUntilExpiry', { days: daysUntilExpiry }), color: 'orange' };
    } else if (daysUntilExpiry <= 365) {
      return { status: 'active', text: t('about.license.statusCard.daysUntilExpiry', { days: daysUntilExpiry }), color: 'green' };
    } else {
      return { status: 'long-term', text: t('about.license.statusCard.longTermValid'), color: 'green' };
    }
  });

  let deviceStats = $derived(resolveLicenseDeviceStats(displayLicense, app));
  
</script>

{#if showsLicenseDetails}
  <!-- 激活 / 待验证 / 验证失败 -->
  <div class="license-status-card {cardClass}">
    <!-- 状态头部 -->
    <div class="status-header">
      <div class="status-badge {statusBadgeClass}">
        <span class="badge-text">{statusBadgeText}</span>
      </div>
    </div>

    {#if issueMessage}
      <div class="verification-issue-message" role="status">
        <p>{issueMessage}</p>
      </div>
    {/if}

    {#if offlineGraceMessage}
      <div class="offline-grace-message" role="status">
        <p>{offlineGraceMessage}</p>
      </div>
    {/if}
    
    <!-- 许可证详情 -->
    <div class="license-details">
      <div class="detail-grid">
        <!-- 许可证类型 -->
        <div class="detail-item">
          <div class="detail-label">{t('about.license.statusCard.licenseType')}</div>
          <div class="detail-value">
            <span class="license-type-badge {licenseTypeInfo.color}">
              {licenseTypeInfo.text}
            </span>
          </div>
        </div>

        <div class="detail-item">
          <div class="detail-label">{t('about.license.statusCard.licenseSource')}</div>
          <div class="detail-value">{licenseSourceLabel}</div>
        </div>

        <div class="detail-item">
          <div class="detail-label">{t('about.license.statusCard.currentProductLicenseCount')}</div>
          <div class="detail-value">{localLicenseCount}</div>
        </div>

        {#if inheritedLicenseCount > 0}
          <div class="detail-item">
            <div class="detail-label">{t('about.license.statusCard.sharedLicenseCount')}</div>
            <div class="detail-value">{inheritedLicenseCount}</div>
          </div>
        {/if}

        {#if deviceStats}
          <div class="detail-item">
            <div class="detail-label">{t('about.license.statusCard.deviceUsage')}</div>
            <div class="detail-value">{formatLicenseDeviceStats(deviceStats)}</div>
          </div>
          <div class="detail-item detail-item-wide">
            <div class="detail-label">{t('about.license.statusCard.deviceRule')}</div>
            <div class="detail-value detail-value-muted">
              {t('about.license.statusCard.deviceSeatHint')}
            </div>
          </div>
        {/if}

        {#if displayLicense?.sponsorNickname}
          <div class="detail-item">
            <div class="detail-label">{t('about.license.statusCard.sponsorNickname')}</div>
            <div class="detail-value">
              {displayLicense.sponsorNickname}
              <span class="sponsor-nickname-public-tag">{t('about.license.activation.sponsorNicknamePublicTag')}</span>
            </div>
          </div>
        {:else if showsAnonymousSponsor}
          <div class="detail-item">
            <div class="detail-label">{t('about.license.statusCard.sponsorNickname')}</div>
            <div class="detail-value detail-value-muted">
              {t('about.license.sponsorPrompt.anonymousLabel')}
            </div>
          </div>
        {/if}
        
        <!-- 激活时间 -->
        <div class="detail-item">
          <div class="detail-label">{t('about.license.statusCard.activatedAt')}</div>
          <div class="detail-value">
            {displayLicense?.activatedAt ? new Date(displayLicense.activatedAt).toLocaleString(locale) : '-'}
          </div>
        </div>
        
        <!-- 到期时间 -->
        {#if displayLicense?.expiresAt && displayLicense.licenseType !== 'lifetime'}
          <div class="detail-item">
            <div class="detail-label">{t('about.license.statusCard.expiresAt')}</div>
            <div class="detail-value">
              <span class="expiry-date {expiryInfo?.color}">
                {new Date(displayLicense.expiresAt).toLocaleString(locale)}
              </span>
              {#if expiryInfo}
                <span class="expiry-status {expiryInfo?.color ?? ''}">
                  ({expiryInfo?.text ?? ''})
                </span>
              {/if}
            </div>
          </div>
        {/if}
        
        <!-- 产品版本 -->
        <div class="detail-item">
          <div class="detail-label">{t('about.license.statusCard.productVersion')}</div>
          <div class="detail-value">
            {displayLicense?.productVersion || 'v0.5.0'}
          </div>
        </div>
      </div>

      {#if canFillSponsorNickname}
        <div class="sponsor-profile-fill">
          <p class="sponsor-profile-fill__title">
            {showsAnonymousSponsor
              ? t('about.license.sponsorPrompt.settingsFillAfterAnonymousTitle')
              : t('about.license.sponsorPrompt.settingsFillTitle')}
          </p>
          <p class="sponsor-profile-fill__hint">
            {t('about.license.sponsorPrompt.settingsFillHint')}
          </p>
          <div class="sponsor-profile-fill__row">
            <input
              class="sponsor-profile-fill__input"
              type="text"
              maxlength={SPONSOR_NICKNAME_MAX_LENGTH}
              placeholder={t('about.license.sponsorPrompt.nicknamePlaceholder')}
              bind:value={sponsorDraftNickname}
              disabled={sponsorSubmitting}
              autocomplete="nickname"
            />
            <button
              type="button"
              class="action-button sponsor-profile-fill__submit"
              disabled={sponsorSubmitting || !sponsorDraftNickname.trim()}
              onclick={handleSubmitSponsorNickname}
            >
              {t('about.license.sponsorPrompt.submitNamed')}
            </button>
          </div>
          {#if !showsAnonymousSponsor}
            <button
              type="button"
              class="action-button sponsor-profile-fill__anonymous"
              disabled={sponsorSubmitting}
              onclick={handleSubmitSponsorAnonymous}
            >
              {t('about.license.sponsorPrompt.submitAnonymous')}
            </button>
          {/if}
        </div>
      {/if}
      
    </div>
    
    <!-- 操作按钮 -->
    {#if showActions}
      <div class="license-actions">
        <div class="license-actions-left">
          {#if onVerify}
            <button
              class="action-button"
              onclick={onVerify}
              disabled={isSavingCode || isResetting || isRevalidating}
            >
              {isRevalidating
                ? t('about.license.statusCard.revalidating')
                : t('about.license.statusCard.verifyLicense')}
            </button>
          {/if}
          {#if onSaveCode}
            <button
              class="action-button"
              onclick={onSaveCode}
              disabled={isSavingCode || isResetting || isRevalidating}
            >
              {t('about.license.statusCard.saveCode')}
            </button>
          {/if}
        </div>
        <div class="license-actions-right">
          {#if onReset}
            <button
              class="action-button secondary"
              onclick={onReset}
              disabled={isSavingCode || isResetting || isRevalidating}
            >
              {t('about.license.statusCard.resetLicense')}
            </button>
          {/if}
        </div>
      </div>
    {/if}
  </div>
{:else}
  <!-- 未激活状态 -->
  <div class="license-status-card not-activated">
    <div class="status-header">
      <div class="status-badge inactive">
        <span class="badge-text">{t('about.license.statusCard.notActivated')}</span>
      </div>
    </div>
    
    <div class="inactive-message">
      <p>{t('about.license.statusCard.inactiveMsg')}</p>
    </div>
  </div>
{/if}

<style>
  .license-status-card {
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--radius-m);
    padding: 1rem 1.1rem;
    background: var(--background-primary);
  }
  
  .license-status-card.activated {
    border-color: var(--color-green);
    background: color-mix(in srgb, var(--background-primary) 92%, var(--color-green));
  }

  .license-status-card.offline-grace {
    border-color: var(--color-orange);
    background: color-mix(in srgb, var(--background-primary) 92%, var(--color-orange));
  }

  .license-status-card.verification-issue {
    border-color: var(--color-orange);
    background: color-mix(in srgb, var(--background-primary) 92%, var(--color-orange));
  }
  
  .license-status-card.not-activated {
    border-color: var(--color-orange);
    background: color-mix(in srgb, var(--background-primary) 92%, var(--color-orange));
  }

  .verification-issue-message,
  .offline-grace-message {
    margin: 0 0 0.85rem;
    color: var(--text-muted);
    line-height: 1.55;
    font-size: var(--font-ui-small);
  }

  .verification-issue-message p,
  .offline-grace-message p {
    margin: 0;
  }
  
  .status-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }
  
  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.625rem;
    border-radius: var(--radius-s);
    font-weight: 600;
    font-size: var(--font-ui-small);
  }
  
  .status-badge.success {
    background: color-mix(in srgb, var(--background-secondary) 72%, var(--color-green));
    color: var(--color-green);
    border: 1px solid color-mix(in srgb, var(--background-modifier-border) 60%, var(--color-green));
  }

  .status-badge.offline-grace,
  .status-badge.pending,
  .status-badge.warning {
    background: color-mix(in srgb, var(--background-secondary) 72%, var(--color-orange));
    color: var(--color-orange);
    border: 1px solid color-mix(in srgb, var(--background-modifier-border) 60%, var(--color-orange));
  }

  .status-badge.inherited {
    background: color-mix(in srgb, var(--background-secondary) 72%, var(--color-purple, #8b5cf6));
    color: var(--color-purple, #7c3aed);
    border: 1px solid color-mix(in srgb, var(--background-modifier-border) 60%, var(--color-purple, #8b5cf6));
  }
  
  .status-badge.inactive {
    background: color-mix(in srgb, var(--background-secondary) 72%, var(--color-orange));
    color: var(--color-orange);
    border: 1px solid color-mix(in srgb, var(--background-modifier-border) 60%, var(--color-orange));
  }
  
  .license-type-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.2rem 0.55rem;
    border-radius: var(--radius-s);
    font-weight: 500;
    font-size: var(--font-ui-smaller);
    border: 1px solid var(--background-modifier-border);
  }
  
  .license-type-badge.premium {
    background: color-mix(in srgb, var(--background-secondary) 76%, var(--color-purple));
    color: var(--text-normal);
  }
  
  .license-type-badge.standard {
    background: color-mix(in srgb, var(--background-secondary) 76%, var(--color-blue));
    color: var(--text-normal);
  }
  
  .license-type-badge.trial {
    background: color-mix(in srgb, var(--background-secondary) 76%, var(--color-orange));
    color: var(--text-normal);
  }

  .license-type-badge.subscription {
    background: color-mix(in srgb, var(--background-secondary) 76%, var(--color-green));
    color: var(--text-normal);
  }
  
  .detail-grid {
    display: grid;
    gap: 0;
    margin-bottom: 1rem;
  }
  
  .detail-item {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding: 0.75rem 0;
    background: transparent;
    border-radius: 0;
    border-top: 1px solid var(--background-modifier-border-hover);
  }

  .detail-item-wide {
    flex-direction: column;
    align-items: stretch;
    gap: 0.35rem;
  }

  .detail-value-muted {
    color: var(--text-muted);
    font-size: var(--font-ui-small);
    font-weight: 400;
    text-align: left;
    line-height: 1.45;
  }

  .detail-grid .detail-item:first-child {
    border-top: none;
    padding-top: 0;
  }
  
  .detail-label {
    font-weight: 500;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
  }
  
  .detail-value {
    font-weight: 600;
    color: var(--text-normal);
    text-align: right;
  }
  
  .license-type-display {
    font-weight: 600;
  }
  
  .license-type-display.premium {
    color: var(--color-purple);
  }
  
  .lifetime-badge {
    display: inline-block;
    margin-left: 0.5rem;
    padding: 0.125rem 0.5rem;
    background: linear-gradient(135deg, #10B981 0%, #059669 100%);
    color: white;
    border-radius: var(--radius-s);
    font-size: var(--font-ui-smaller);
    font-weight: 700;
  }
  
  .expiry-status.green {
    color: var(--color-green);
  }
  
  .expiry-status.orange {
    color: var(--color-orange);
  }
  
  .expiry-status.red {
    color: var(--color-red);
  }
  
  
  .license-actions {
    display: flex;
    gap: 0.75rem;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
  }

  .license-actions-left,
  .license-actions-right {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  
  .action-button {
    padding: 0.5rem 1rem;
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--button-radius, var(--radius-s));
    background: var(--background-secondary);
    color: var(--text-normal);
    cursor: pointer;
    transition: all 0.15s ease;
    font-size: var(--font-ui-small);
  }
  
  .action-button:hover {
    background: var(--background-modifier-hover);
  }
  
  .action-button.primary {
    background: var(--interactive-accent);
    color: var(--text-on-accent);
    border-color: var(--interactive-accent);
  }
  
  .action-button.primary:hover {
    background: var(--interactive-accent-hover);
  }
  
  .inactive-message {
    color: var(--text-muted);
    line-height: 1.6;
  }

  .sponsor-nickname-public-tag {
    display: inline-block;
    margin-left: 0.35rem;
    padding: 0.05rem 0.4rem;
    border-radius: var(--radius-s);
    border: 1px solid var(--background-modifier-border);
    font-size: var(--font-ui-smaller);
    color: var(--text-muted);
    vertical-align: middle;
  }

  .sponsor-profile-fill {
    margin: 0.25rem 0 1rem;
    padding: 0.85rem 0 0;
    border-top: 1px solid var(--background-modifier-border-hover);
  }

  .sponsor-profile-fill__title {
    margin: 0 0 0.25rem;
    font-size: var(--font-ui-small);
    font-weight: 600;
    color: var(--text-normal);
  }

  .sponsor-profile-fill__hint {
    margin: 0 0 0.65rem;
    font-size: var(--font-ui-smaller);
    color: var(--text-faint);
    line-height: 1.4;
  }

  .sponsor-profile-fill__row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .sponsor-profile-fill__input {
    flex: 1 1 auto;
    min-width: 0;
  }

  .sponsor-profile-fill__submit,
  .sponsor-profile-fill__anonymous {
    flex: 0 0 auto;
  }

  .sponsor-profile-fill__anonymous {
    margin-top: 0.5rem;
  }
</style>
