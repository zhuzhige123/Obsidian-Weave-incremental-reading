<script lang="ts">
  import { logger } from '../../../utils/logger';
  import { writeSystemClipboardText } from '../../../utils/system-clipboard';

  /**
   * 增强的激活表单组件
   * 统一的激活码输入和验证界面
   */
  
  import {
    ACTIVATION_CODE_FORMAT,
    ACTIVATION_CODE_UI,
    ACTIVATION_HELP_TEXT,
    cleanActivationCodeInput,
    isActivationCodeLengthValid,
    isActivationCodeFormatValid
  } from '../constants/activation-constants';
  
  import { licenseManager, ActivationAttemptLimiter } from '../../../utils/licenseManager';
  import { PremiumFeatureGuard } from '../../../services/premium/PremiumFeatureGuard';
  import {
    clearPluginLocalLicenses,
    getPluginEffectiveLicenseState,
    getPluginInheritedLicenses,
    getPluginLicensedProduct,
    getPluginLocalLicenses,
    syncPluginLicenseSettings,
    upsertPluginLocalLicense
  } from '../../../utils/plugin-license';
  import { emitWeaveLicenseChanged } from '../../../utils/license-sync-bridge';

  import { ActivationErrorCode } from '../../../utils/types/license-types';
  import type { EffectiveLicenseState } from '../../../types/license';
  import Icon from '../../ui/Icon.svelte';
  import { showNotification } from '../../../utils/notifications';
  import { showObsidianConfirm } from '../../../utils/obsidian-confirm';
  import { currentLanguage, tr, trArray } from '../../../utils/i18n';
  import {
    resolveLicenseDevicePoolKind,
    resolveLicenseDeviceStats,
  } from '../../../utils/license-device-stats';
  import { isCloudLicenseNetworkError } from '../../../utils/license-cloud-network';
  import type { SponsorDisplayPreference } from '../../../types/license';
  import {
    SPONSOR_NICKNAME_MAX_LENGTH,
    isValidSponsorNickname,
    normalizeSponsorNickname,
  } from '../../../utils/sponsor-nickname';

  // ==================== Props ====================
  
  interface Props {
    plugin: any; // PluginExtended type
    onSave: () => Promise<void>;
    onActivationSuccess?: (licenseInfo: any) => void;
    onActivationError?: (error: any) => void;
    standalone?: boolean; // 是否独立显示（显示容器装饰），默认true
    showHeader?: boolean;
    displayState?: EffectiveLicenseState | null;
    /** settings = 设置页完整表单；gate = 高级功能闸门 */
    presentation?: "settings" | "gate";
  }

  let { 
    plugin, 
    onSave, 
    onActivationSuccess, 
    onActivationError,
    standalone = true,
    showHeader = true,
    displayState = null,
    presentation = "settings",
  }: Props = $props();
  let isGate = $derived(presentation === "gate");

  // ==================== State Management ====================
  
  let activationCode = $state('');
  let email = $state('');
  let emailConfirm = $state('');
  let sponsorNickname = $state('');
  let sponsorNicknameLocked = $state(false);
  let sponsorDisplayMode = $state<SponsorDisplayPreference>('named');
  let isActivating = $state(false);
  let validationState = $state<'idle' | 'validating' | 'valid' | 'invalid'>('idle');
  let emailValidationState = $state<'idle' | 'valid' | 'invalid'>('idle');
  let activationError = $state<string | null>(null);
  let activationSuccess = $state(false);
  let showOfflineActivateOption = $state(false);
  let offlineActivated = $state(false);
  let showHelp = $state(false);
  let remainingAttempts = $state<number | null>(null);
  let showActivationCodeFull = $state(false);
  let t = $derived($tr);
  let locale = $derived($currentLanguage);
  let helpInputTips = $derived($trArray('about.license.activation.helpInputTips'));
  let helpTroubleshootingTips = $derived($trArray('about.license.activation.helpTroubleshootingTips'));

  // ==================== Derived State ====================
  
  let cleanedCode = $derived(cleanActivationCodeInput(activationCode));

  let isValidLength = $derived(cleanedCode ? isActivationCodeLengthValid(cleanedCode) : false);

  let isValidFormat = $derived(cleanedCode ? isActivationCodeFormatValid(cleanedCode) : false);

  let isEmailValid = $derived.by(() => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  });

  let isEmailMatching = $derived(email && emailConfirm && email.toLowerCase().trim() === emailConfirm.toLowerCase().trim());

  let isSponsorChoiceValid = $derived.by(() => {
    if (sponsorNicknameLocked) {
      return true;
    }
    if (sponsorDisplayMode === 'anonymous') {
      return true;
    }
    return isValidSponsorNickname(sponsorNickname);
  });

  let canActivate = $derived(
    isValidLength &&
      isValidFormat &&
      isEmailValid &&
      (isGate || isEmailMatching) &&
      isSponsorChoiceValid &&
      !isActivating
  );

  let characterCount = $derived(cleanedCode.length);

  let isInOptimalRange = $derived.by(() => {
    const [min, max] = ACTIVATION_CODE_FORMAT.OPTIMAL_LENGTH_RANGE;
    return characterCount >= min && characterCount <= max;
  });

  // ==================== License Status ====================

  let effectiveLicenseState = $derived.by(() => displayState ?? getPluginEffectiveLicenseState(plugin));
  let currentLicenseInfo = $derived(effectiveLicenseState.primaryLicense || plugin?.settings?.license || null);
  let deviceStats = $derived(resolveLicenseDeviceStats(currentLicenseInfo, plugin?.app));
  let devicePoolKind = $derived(resolveLicenseDevicePoolKind(currentLicenseInfo));
  let isLicenseActive = $derived(effectiveLicenseState.isPremiumActive);

  /** 未激活时从本地草稿预填，避免云端失败后用户重新翻找激活码 */
  let hasAppliedCredentialDraft = $state(false);

  function findStoredCredentialDraft(): { activationCode: string; email: string } | null {
    const licenses = getPluginLocalLicenses(plugin);
    const draft =
      licenses.find((license) => license.activationCode?.trim() && !license.isActivated) ||
      licenses.find((license) => license.activationCode?.trim()) ||
      plugin?.settings?.license ||
      null;
    const code = draft?.activationCode?.trim() || '';
    if (!code) {
      return null;
    }
    return {
      activationCode: code,
      email: String(draft?.boundEmail || '').trim(),
    };
  }

  function applyStoredCredentialDraft(): void {
    if (isLicenseActive || hasAppliedCredentialDraft || activationCode.trim() || email.trim()) {
      return;
    }
    const draft = findStoredCredentialDraft();
    if (!draft) {
      return;
    }
    activationCode = draft.activationCode;
    if (draft.email) {
      email = draft.email;
      emailConfirm = draft.email;
      emailValidationState = 'valid';
    }
    hasAppliedCredentialDraft = true;
    validateInput();
  }

  // ==================== Event Handlers ====================
  
  function handleInput(event: Event) {
    const target = event.target as HTMLTextAreaElement;
    activationCode = target.value;
    hasAppliedCredentialDraft = true;
    
    // 清除之前的错误状态
    if (activationError) {
      activationError = null;
    }
    showOfflineActivateOption = false;
    
    // 实时验证
    if (ACTIVATION_CODE_UI.FEEDBACK.SHOW_REAL_TIME) {
      validateInput();
    }
  }

  function handlePaste(event: ClipboardEvent) {
    // 允许粘贴，然后清理格式
    window.setTimeout(() => {
      activationCode = cleanActivationCodeInput(activationCode);
      validateInput();
    }, 0);
  }

  function validateInput() {
    if (!cleanedCode) {
      validationState = 'idle';
      return;
    }

    validationState = 'validating';
    
    // 模拟验证延迟
    window.setTimeout(() => {
      if (isValidLength && isValidFormat) {
        validationState = 'valid';
      } else {
        validationState = 'invalid';
      }
    }, ACTIVATION_CODE_UI.FEEDBACK.DEBOUNCE_MS);
  }

  // ==================== Activation Logic ====================

  async function persistActivatedLicense(licenseInfo: NonNullable<Awaited<ReturnType<typeof licenseManager.activateLicense>>['licenseInfo']>) {
    upsertPluginLocalLicense(plugin, licenseInfo);
    syncPluginLicenseSettings(plugin);

    activationSuccess = true;
    activationCode = '';
    email = '';
    emailConfirm = '';
    validationState = 'idle';
    emailValidationState = 'idle';
    activationError = null;
    showOfflineActivateOption = false;

    // Gate thanks screen first, then flip premium — avoids parent subscribers
    // tearing down the modal before panel can switch to 「感谢支持」.
    if (onActivationSuccess) {
      onActivationSuccess(licenseInfo);
    }

    PremiumFeatureGuard.getInstance().applyResolvedLicenses({
      product: getPluginLicensedProduct(plugin),
      localLicenses: getPluginLocalLicenses(plugin),
      inheritedLicenses: getPluginInheritedLicenses(plugin),
    });
    let callbackAlreadyUsedForSave = false;
    if (typeof plugin?.saveSettings === 'function') {
      await plugin.saveSettings();
    } else {
      await onSave();
      callbackAlreadyUsedForSave = true;
    }
    if (!callbackAlreadyUsedForSave) {
      await onSave();
    }
    emitWeaveLicenseChanged(plugin.app);
  }

  function isBrowserOffline(): boolean {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  function findExistingSponsorNicknameForCode(code: string): string {
    const normalizedCode = code.trim();
    if (!normalizedCode) {
      return '';
    }
    const match = getPluginLocalLicenses(plugin).find(
      (license) => license.activationCode?.trim() === normalizedCode
    );
    return normalizeSponsorNickname(match?.sponsorNickname);
  }

  function handleSponsorNicknameInput(event: Event): void {
    if (sponsorNicknameLocked || sponsorDisplayMode !== 'named') {
      return;
    }
    const target = event.target as HTMLInputElement;
    sponsorNickname = normalizeSponsorNickname(target.value);
    showOfflineActivateOption = false;
  }

  function setSponsorDisplayMode(mode: SponsorDisplayPreference): void {
    if (sponsorNicknameLocked || isActivating) {
      return;
    }
    sponsorDisplayMode = mode;
    showOfflineActivateOption = false;
  }

  function resolveActivationSponsorOptions(existingSponsorNickname?: string): {
    sponsorNickname?: string;
    existingSponsorNickname?: string;
    sponsorDisplayPreference?: SponsorDisplayPreference;
  } {
    if (existingSponsorNickname) {
      return {
        sponsorNickname: existingSponsorNickname,
        existingSponsorNickname,
        sponsorDisplayPreference: 'named',
      };
    }
    if (sponsorDisplayMode === 'anonymous') {
      return { sponsorDisplayPreference: 'anonymous' };
    }
    const nickname = normalizeSponsorNickname(sponsorNickname);
    return {
      sponsorNickname: nickname || undefined,
      sponsorDisplayPreference: nickname ? 'named' : undefined,
    };
  }
  
  async function handleActivation() {
    if (isGate) {
      emailConfirm = email;
    }
    if (!canActivate) return;

    // 闸门：已断网时直接走离线激活，避免先失败再二次点击
    if (isGate && isBrowserOffline()) {
      showOfflineActivateOption = true;
      await handleOfflineActivation();
      return;
    }

    // 检查激活尝试限制
    const attemptCheck = await ActivationAttemptLimiter.canAttemptActivation();
    if (!attemptCheck.canAttempt) {
      activationError = attemptCheck.error || t('about.license.activation.tooManyAttempts');
      validationState = 'invalid';
      return;
    }

    isActivating = true;
    activationError = null;
    activationSuccess = false;
    offlineActivated = false;
    showOfflineActivateOption = false;

    try {
      const previousLocal = getPluginLocalLicenses(plugin).find(
        (license) =>
          license.activationCode?.trim() === cleanedCode &&
          Boolean(license.deviceFingerprint?.trim())
      );
      const existingSponsorNickname =
        normalizeSponsorNickname(previousLocal?.sponsorNickname) ||
        findExistingSponsorNicknameForCode(cleanedCode);
      const result = await licenseManager.activateLicense(cleanedCode, email, {
        targetProduct: getPluginLicensedProduct(plugin),
        previousDeviceFingerprint: previousLocal?.deviceFingerprint,
        ...resolveActivationSponsorOptions(existingSponsorNickname || undefined),
      });

      // 网络失败不计入防刷，避免断网环境被锁死而无法走离线激活
      if (result.success) {
        await ActivationAttemptLimiter.recordAttempt(true);
      } else if (!result.is_network_error) {
        await ActivationAttemptLimiter.recordAttempt(false);
      }

      if (result.success && result.licenseInfo) {
        await persistActivatedLicense(result.licenseInfo);

        if (result.cloudInfo?.mergedPreviousDevice) {
          showNotification(t('about.license.activation.deviceMerged'), 'info');
        } else if (result.cloudInfo?.replacedOldDevice) {
          showNotification(t('about.license.activation.deviceReplaced'), 'info');
        }
        
        showSuccessNotification();
      } else {
        // 激活失败 — keep code/email so the user can retry after network blips
        activationError = result.error || t('about.license.activation.activationFailed');
        validationState = 'invalid';
        showOfflineActivateOption = Boolean(result.is_network_error);
        
        // 调用错误回调
        if (onActivationError) {
          onActivationError(result.error);
        }
        
        // 更新剩余尝试次数
        await updateRemainingAttempts();
      }
    } catch (error) {
      // 未预期的错误 — never clear local license store on activate failure
      const networkError = isCloudLicenseNetworkError(error);
      activationError = error instanceof Error ? error.message : t('about.license.activation.unknownError');
      validationState = 'invalid';
      showOfflineActivateOption = networkError;
      
      // 网络失败不计入防刷
      if (!networkError) {
        await ActivationAttemptLimiter.recordAttempt(false);
      }
    } finally {
      isActivating = false;
    }
  }

  async function handleOfflineActivation() {
    if (isGate) {
      emailConfirm = email;
    }
    if (!canActivate || !showOfflineActivateOption) return;

    const attemptCheck = await ActivationAttemptLimiter.canAttemptActivation();
    if (!attemptCheck.canAttempt) {
      activationError = attemptCheck.error || t('about.license.activation.tooManyAttempts');
      validationState = 'invalid';
      return;
    }

    isActivating = true;
    activationError = null;
    activationSuccess = false;
    offlineActivated = false;

    try {
      const existingSponsorNickname = findExistingSponsorNicknameForCode(cleanedCode);
      const result = await licenseManager.activateLicenseOffline(cleanedCode, email, {
        targetProduct: getPluginLicensedProduct(plugin),
        ...resolveActivationSponsorOptions(existingSponsorNickname || undefined),
      });

      await ActivationAttemptLimiter.recordAttempt(result.success);

      if (result.success && result.licenseInfo) {
        offlineActivated = true;
        await persistActivatedLicense(result.licenseInfo);
        showSuccessNotification();
      } else {
        activationError = result.error || t('about.license.activation.activationFailed');
        validationState = 'invalid';
        if (onActivationError) {
          onActivationError(result.error);
        }
        await updateRemainingAttempts();
      }
    } catch (error) {
      activationError = error instanceof Error ? error.message : t('about.license.activation.unknownError');
      validationState = 'invalid';
      await ActivationAttemptLimiter.recordAttempt(false);
    } finally {
      isActivating = false;
    }
  }

  // ==================== Helper Functions ====================
  
  function showSuccessNotification() {
    // 这里可以集成通知系统
    // 成功通知已由调用方处理
  }

  function toggleHelp() {
    showHelp = !showHelp;
  }

  function clearInput() {
    activationCode = '';
    email = '';
    emailConfirm = '';
    if (!sponsorNicknameLocked) {
      sponsorNickname = '';
      sponsorDisplayMode = 'named';
    }
    validationState = 'idle';
    emailValidationState = 'idle';
    activationError = null;
    showOfflineActivateOption = false;
  }

  function validateEmail() {
    if (!email) {
      emailValidationState = 'idle';
      return;
    }
    emailValidationState = isEmailValid ? 'valid' : 'invalid';
    showOfflineActivateOption = false;
  }

  function handleEmailConfirmInput() {
    showOfflineActivateOption = false;
  }

  async function updateRemainingAttempts() {
    try {
      const attemptCheck = await ActivationAttemptLimiter.canAttemptActivation();
      // 根据限制器的逻辑计算剩余次数
      remainingAttempts = attemptCheck.canAttempt ? 5 : 0;
    } catch (error) {
      logger.warn('无法获取剩余尝试次数:', error);
      remainingAttempts = null;
    }
  }

  // 复制激活码到剪贴板
  async function handleCopyActivationCode() {
    if (!currentLicenseInfo?.activationCode) return;

    const copied = await writeSystemClipboardText(currentLicenseInfo.activationCode);
    if (copied) {
      showNotification(t('about.license.activation.codeCopied'), 'success');
      return;
    }

    logger.error('复制失败');
    showNotification(t('about.license.activation.copyFailed'), 'error');
  }

  // 格式化激活码显示
  function formatActivationCodeDisplay(code: string, showFull: boolean = false): string {
    if (!code) return '';

    if (showFull) {
      // 每64个字符换行，便于阅读
      return code.match(/.{1,64}/g)?.join('\n') || code;
    } else {
      // 显示前20个字符，后面用省略号
      return code.length > 20 ? `${code.substring(0, 20)}...` : code;
    }
  }

  // ==================== Deactivation Logic ====================
  
  async function handleDeactivation() {
    const confirmed = await showObsidianConfirm(
      plugin.app,
      t('about.license.activation.confirmDeactivate'),
      { title: t('about.license.activation.confirmDeactivateTitle') }
    );
    if (!confirmed) {
      return;
    }

    try {
      const result = licenseManager.deactivateLicense();
      
      if (result.success) {
        clearPluginLocalLicenses(plugin);
        syncPluginLicenseSettings(plugin);
        await onSave();
        
        // 显示成功消息
        showNotification(result.message || t('about.license.activation.deactivated'), 'success');
        
        // 修复失焦问题：延迟恢复焦点到激活码输入框
        window.setTimeout(() => {
          const activationCodeInput = activeDocument.getElementById('activation-code');
          if (activationCodeInput) {
            activationCodeInput.focus();
          } else {
            // 如果找不到输入框，尝试恢复到当前活动元素
            activeDocument.body.focus();
            activeDocument.body.blur();
          }
        }, 100);
      } else {
        showNotification(result.error || t('about.license.activation.deactivateFailed'), 'error');
      }
    } catch (error) {
      logger.error('移除激活状态出错:', error);
      showNotification(t('about.license.activation.deactivateError'), 'error');
    }
  }

  // ==================== Lifecycle ====================
  
  // 组件挂载时更新尝试次数；未激活时预填保留的激活码/邮箱
  $effect(() => {
    updateRemainingAttempts();
  });

  $effect(() => {
    if (isLicenseActive) {
      hasAppliedCredentialDraft = false;
      return;
    }
    applyStoredCredentialDraft();
  });
</script>

<!-- 激活表单容器 -->
<div class="enhanced-activation-form" class:standalone class:enhanced-activation-form--gate={isGate}>
  <!-- 表单标题 -->
  {#if showHeader && !isGate}
    <div class="form-header">
      <h3 class="form-title">
        {t('about.license.activation.formTitle')}
      </h3>
      <p class="form-description">
        {t('about.license.activation.formDesc')}
      </p>
    </div>
  {/if}

  {#if isLicenseActive}
    <!-- 已激活状态 -->
    <div class="activation-success-state">
      <div class="success-content">
        <h4 class="success-title">{t('about.license.activation.licensed')}</h4>
        {#if currentLicenseInfo}
          <p class="success-details">
            {t('about.license.activation.activatedAt')}{new Date(currentLicenseInfo.activatedAt).toLocaleString(locale)}
          </p>
          <p class="success-details">
            {t('about.license.activation.licenseType')}{currentLicenseInfo.licenseType === 'lifetime' ? t('about.license.activation.lifetime') : t('about.license.activation.subscription')}
          </p>
          {#if currentLicenseInfo.boundEmail}
            <p class="success-details">
              {t('about.license.activation.boundEmail')}{currentLicenseInfo.boundEmail}
            </p>
          {/if}
          {#if currentLicenseInfo.sponsorNickname}
            <p class="success-details">
              {t('about.license.activation.sponsorNickname')}: {currentLicenseInfo.sponsorNickname}
              <span class="sponsor-nickname-public-tag">{t('about.license.activation.sponsorNicknamePublicTag')}</span>
            </p>
          {/if}
          {#if deviceStats}
            <p class="success-details">
              {t('about.license.activation.activatedDevices', {
                used: deviceStats.used,
                max: deviceStats.max,
              })}
            </p>
            <p class="success-details">
              {devicePoolKind === 'suite'
                ? t('about.license.activation.deviceSeatHintSuite')
                : t('about.license.activation.deviceSeatHintStandalone')}
            </p>
          {/if}
          
          <!-- 激活码查看和复制区域 -->
          {#if currentLicenseInfo.activationCode}
            <div class="activation-code-section">
              <div class="activation-code-header">
                <span class="code-label">{t('about.license.activation.codeLabel')}</span>
                <div class="code-actions">
                  <button
                    class="action-button"
                    onclick={() => showActivationCodeFull = !showActivationCodeFull}
                    title={showActivationCodeFull ? t('about.license.activation.collapseCode') : t('about.license.activation.viewCode')}
                  >
                    <Icon name={showActivationCodeFull ? 'file' : 'eye'} size={14} ariaHidden={true} />
                  </button>
                  <button
                    class="action-button"
                    onclick={handleCopyActivationCode}
                    title={t('about.license.activation.copyCode')}
                  >
                    <Icon name="copy" size={14} ariaHidden={true} />
                  </button>
                </div>
              </div>
              
              <div class="activation-code-display">
                <code class="activation-code-text" class:full={showActivationCodeFull}>
                  {formatActivationCodeDisplay(currentLicenseInfo.activationCode, showActivationCodeFull)}
                </code>
              </div>
            </div>
          {/if}
          
          <!-- 移除激活按钮 -->
          <div class="deactivation-section">
            <button 
              class="deactivate-button"
              onclick={handleDeactivation}
            >
              {t('about.license.activation.deactivate')}
            </button>
          </div>
        {/if}
      </div>
    </div>
  {:else if isGate}
    <div class="weave-ir-license-gate__form">
      <div class="weave-ir-license-gate__field">
        <label class="weave-ir-license-gate__label" for="ir-license-gate-code"
          >{t('about.license.activation.codeLabel')}</label
        >
        <div
          class="weave-ir-license-gate__control"
          class:is-valid={validationState === 'valid'}
          class:is-invalid={validationState === 'invalid'}
        >
          <input
            id="ir-license-gate-code"
            class="weave-ir-license-gate__input"
            type="text"
            spellcheck="false"
            autocomplete="off"
            maxlength={ACTIVATION_CODE_UI.INPUT.MAX_LENGTH_ATTR}
            placeholder={t('ir.premium.activationPrompt.gate.codePlaceholder')}
            bind:value={activationCode}
            oninput={handleInput}
            onpaste={handlePaste}
            disabled={isActivating}
          />
        </div>
      </div>

      <div class="weave-ir-license-gate__field">
        <label class="weave-ir-license-gate__label" for="ir-license-gate-email"
          >{t('ir.premium.activationPrompt.gate.emailLabel')}</label
        >
        <div
          class="weave-ir-license-gate__control"
          class:is-valid={emailValidationState === 'valid'}
          class:is-invalid={emailValidationState === 'invalid'}
        >
          <input
            id="ir-license-gate-email"
            class="weave-ir-license-gate__input"
            type="email"
            autocomplete="email"
            placeholder={t('ir.premium.activationPrompt.gate.emailPlaceholder')}
            bind:value={email}
            oninput={validateEmail}
            disabled={isActivating}
          />
        </div>
      </div>

      <div class="weave-ir-license-gate__field weave-ir-license-gate__field--sponsor">
        <div class="weave-ir-license-gate__sponsor-head">
          <span class="weave-ir-license-gate__label"
            >{t('ir.premium.activationPrompt.gate.sponsorNicknameLabel')}</span
          >
          <div
            class="weave-ir-license-gate__sponsor-toggle"
            role="group"
            aria-label={t('ir.premium.activationPrompt.gate.sponsorNicknameLabel')}
          >
            <button
              type="button"
              class="weave-ir-license-gate__sponsor-toggle-btn"
              class:is-active={sponsorDisplayMode === 'named'}
              disabled={isActivating || sponsorNicknameLocked}
              aria-pressed={sponsorDisplayMode === 'named'}
              onclick={() => setSponsorDisplayMode('named')}
            >
              {t('ir.premium.activationPrompt.gate.sponsorModeNamed')}
            </button>
            <button
              type="button"
              class="weave-ir-license-gate__sponsor-toggle-btn"
              class:is-active={sponsorDisplayMode === 'anonymous'}
              disabled={isActivating || sponsorNicknameLocked}
              aria-pressed={sponsorDisplayMode === 'anonymous'}
              onclick={() => setSponsorDisplayMode('anonymous')}
            >
              {t('ir.premium.activationPrompt.gate.sponsorModeAnonymous')}
            </button>
          </div>
        </div>

        {#if sponsorDisplayMode === 'named'}
          <div class="weave-ir-license-gate__control">
            <input
              id="ir-license-gate-sponsor-nickname"
              class="weave-ir-license-gate__input"
              type="text"
              autocomplete="nickname"
              maxlength={SPONSOR_NICKNAME_MAX_LENGTH}
              placeholder={t('ir.premium.activationPrompt.gate.sponsorNicknamePlaceholder')}
              value={sponsorNickname}
              oninput={handleSponsorNicknameInput}
              disabled={isActivating || sponsorNicknameLocked}
              readonly={sponsorNicknameLocked}
            />
          </div>
          <p class="weave-ir-license-gate__field-hint">
            {sponsorNicknameLocked
              ? t('ir.premium.activationPrompt.gate.sponsorNicknameLockedHint')
              : t('ir.premium.activationPrompt.gate.sponsorNicknameHint')}
          </p>
        {:else}
          <p class="weave-ir-license-gate__anonymous-note">
            {t('ir.premium.activationPrompt.gate.sponsorAnonymousNote')}
          </p>
        {/if}
      </div>

      <div class="weave-ir-license-gate__actions">
        <button
          type="button"
          class="weave-ir-license-gate__btn weave-ir-license-gate__btn--primary"
          class:is-loading={isActivating}
          disabled={!canActivate}
          onclick={handleActivation}
        >
          {#if isActivating}
            <span class="weave-ir-license-gate__spinner" aria-hidden="true"></span>
            {t('about.license.activation.activating')}
          {:else}
            {t('ir.premium.activationPrompt.gate.activateNow')}
          {/if}
        </button>
      </div>

      {#if activationError}
        <div class="weave-ir-license-gate__alert" role="alert">
          <p class="weave-ir-license-gate__alert-text">{activationError}</p>
          {#if showOfflineActivateOption}
            <button
              type="button"
              class="weave-ir-license-gate__btn weave-ir-license-gate__btn--primary weave-ir-license-gate__btn--offline"
              disabled={!canActivate || isActivating}
              onclick={handleOfflineActivation}
            >
              {t('ir.premium.activationPrompt.gate.offlineActivate')}
            </button>
            <p class="weave-ir-license-gate__alert-hint">
              {t('ir.premium.activationPrompt.gate.offlineActivateHint')}
            </p>
          {/if}
        </div>
      {/if}
    </div>
  {:else}
    <!-- 激活表单 -->
    <div class="activation-form">
      <!-- 激活码输入区域 -->
      <div class="input-section">
        <label for="activation-code" class="input-label">
          {t('about.license.activation.codeLabel')}
          <span class="input-hint">{t('about.license.activation.codeHint')}</span>
        </label>
        
        <div class="input-container" 
             class:valid={validationState === 'valid'} 
             class:invalid={validationState === 'invalid'}
             class:validating={validationState === 'validating'}>
          
          <textarea
            id="activation-code"
            class="activation-textarea"
            placeholder={t('about.license.activation.codePlaceholder')}
            rows={ACTIVATION_CODE_UI.INPUT.TEXTAREA_ROWS}
            maxlength={ACTIVATION_CODE_UI.INPUT.MAX_LENGTH_ATTR}
            bind:value={activationCode}
            oninput={handleInput}
            onpaste={handlePaste}
            disabled={isActivating}
          ></textarea>
          
          <!-- 验证状态指示器 -->
          <div class="validation-indicator">
            {#if validationState === 'validating'}
              <span class="indicator validating">{t('about.license.activation.validating')}</span>
            {:else if validationState === 'valid'}
              <span class="indicator valid">{t('about.license.activation.formatValid')}</span>
            {:else if validationState === 'invalid'}
              <span class="indicator invalid">{t('about.license.activation.formatInvalid')}</span>
            {/if}
          </div>
          
          <!-- 清除按钮 -->
          {#if activationCode}
            <button 
              class="clear-button" 
              onclick={clearInput}
              disabled={isActivating}
              title={t('about.license.activation.clearInput')}
            >
              {t('about.license.activation.clear')}
            </button>
          {/if}
        </div>
        
        <!-- 字符计数和格式提示 -->
        {#if ACTIVATION_CODE_UI.FEEDBACK.SHOW_CHARACTER_COUNT}
          <div class="input-feedback">
            <span class="character-count" class:optimal={isInOptimalRange}>
              {characterCount} / {ACTIVATION_CODE_FORMAT.MAX_LENGTH} {t('about.license.activation.chars')}
            </span>
            {#if ACTIVATION_CODE_UI.FEEDBACK.SHOW_FORMAT_HINTS && cleanedCode}
              <span class="format-hint">
                {#if isValidLength && isValidFormat}
                  {t('about.license.activation.formatValid')}
                {:else if !isValidLength}
                  {t('about.license.activation.lengthInvalid')}
                {:else if !isValidFormat}
                  {t('about.license.activation.formatIncorrect')}
                {/if}
              </span>
            {/if}
          </div>
        {/if}
      </div>
      
      <!-- 邮箱输入区域 -->
      <div class="input-section">
        <label for="email" class="input-label">
          {t('about.license.activation.emailLabel')}
          <span class="input-hint">{t('about.license.activation.emailHint')}</span>
        </label>
        
        <input
          id="email"
          type="email"
          class="email-input"
          class:valid={emailValidationState === 'valid'}
          class:invalid={emailValidationState === 'invalid'}
          placeholder={t('about.license.activation.emailPlaceholder')}
          bind:value={email}
          oninput={validateEmail}
          disabled={isActivating}
          autocomplete="email"
        />
        
        {#if email}
          <p class="email-hint">
            {#if isEmailValid}
              <span class="hint-valid">{t('about.license.activation.emailValid')}</span>
            {:else}
              <span class="hint-invalid">{t('about.license.activation.emailInvalid')}</span>
            {/if}
          </p>
        {/if}
      </div>
      
      <!-- 确认邮箱输入区域 -->
      <div class="input-section">
        <label for="email-confirm" class="input-label">
          {t('about.license.activation.confirmEmail')}
          <span class="input-hint">{t('about.license.activation.confirmEmailHint')}</span>
        </label>
        
        <input
          id="email-confirm"
          type="email"
          class="email-input"
          class:valid={isEmailMatching}
          class:invalid={emailConfirm && !isEmailMatching}
          placeholder={t('about.license.activation.confirmEmailPlaceholder')}
          bind:value={emailConfirm}
          oninput={handleEmailConfirmInput}
          disabled={isActivating}
          autocomplete="email"
        />
        
        {#if emailConfirm}
          <p class="email-hint">
            {#if isEmailMatching}
              <span class="hint-valid">{t('about.license.activation.emailMatch')}</span>
            {:else}
              <span class="hint-invalid">{t('about.license.activation.emailMismatch')}</span>
            {/if}
          </p>
        {/if}
      </div>

      <!-- 赞助署名 -->
      <div class="input-section sponsor-profile-section">
        <div class="sponsor-profile-head">
          <label class="input-label" for="ir-settings-sponsor-nickname">
            {t('about.license.activation.sponsorNickname')}
          </label>
          <div
            class="sponsor-profile-toggle"
            role="group"
            aria-label={t('about.license.activation.sponsorNickname')}
          >
            <button
              type="button"
              class="sponsor-profile-toggle-btn"
              class:is-active={sponsorDisplayMode === 'named'}
              disabled={isActivating || sponsorNicknameLocked}
              aria-pressed={sponsorDisplayMode === 'named'}
              onclick={() => setSponsorDisplayMode('named')}
            >
              {t('ir.premium.activationPrompt.gate.sponsorModeNamed')}
            </button>
            <button
              type="button"
              class="sponsor-profile-toggle-btn"
              class:is-active={sponsorDisplayMode === 'anonymous'}
              disabled={isActivating || sponsorNicknameLocked}
              aria-pressed={sponsorDisplayMode === 'anonymous'}
              onclick={() => setSponsorDisplayMode('anonymous')}
            >
              {t('ir.premium.activationPrompt.gate.sponsorModeAnonymous')}
            </button>
          </div>
        </div>

        {#if sponsorDisplayMode === 'named'}
          <input
            id="ir-settings-sponsor-nickname"
            type="text"
            class="email-input"
            autocomplete="nickname"
            maxlength={SPONSOR_NICKNAME_MAX_LENGTH}
            placeholder={t('about.license.activation.sponsorNicknamePlaceholder')}
            value={sponsorNickname}
            oninput={handleSponsorNicknameInput}
            disabled={isActivating || sponsorNicknameLocked}
            readonly={sponsorNicknameLocked}
          />
          <p class="email-hint">
            <span class="hint-valid">
              {sponsorNicknameLocked
                ? t('about.license.activation.sponsorNicknameLockedHint')
                : t('about.license.activation.sponsorNicknameHint')}
            </span>
          </p>
        {:else}
          <p class="email-hint">
            <span class="hint-valid">{t('ir.premium.activationPrompt.gate.sponsorAnonymousNote')}</span>
          </p>
        {/if}
      </div>

      <!-- 操作按钮区域 -->
      <div class="action-section">
        <button 
          class="activate-button"
          class:loading={isActivating}
          disabled={!canActivate}
          onclick={handleActivation}
        >
          {#if isActivating}
            <span class="loading-spinner"></span>
            {t('about.license.activation.activating')}
          {:else}
            {t('about.license.activation.activateLicense')}
          {/if}
        </button>
        
        <button 
          class="help-button"
          onclick={toggleHelp}
          disabled={isActivating}
        >
          {showHelp ? t('about.license.activation.hideHelp') : t('about.license.activation.showHelp')}
        </button>
      </div>
    </div>
  {/if}

  <!-- 帮助信息区域 -->
  {#if showHelp && !isGate}
    <div class="help-section">
      <div class="help-content">
        <h4>{t('about.license.activation.helpFormatTitle')}</h4>
        <p>{t('about.license.activation.helpFormatBody')}</p>

        <h4>{t('about.license.activation.helpInputTitle')}</h4>
        <ul>
          {#each helpInputTips as tip}
            <li>{tip}</li>
          {/each}
        </ul>

        <h4>{t('about.license.activation.helpTroubleshootTitle')}</h4>
        <ul>
          {#each helpTroubleshootingTips as tip}
            <li>{tip}</li>
          {/each}
        </ul>

        <h4>{t('about.license.activation.helpContactTitle')}</h4>
        <p>
          {t('about.license.activation.helpContactMsg')}
          <a href="mailto:{ACTIVATION_HELP_TEXT.CONTACT_INFO.email}?subject={ACTIVATION_HELP_TEXT.CONTACT_INFO.subject}">
            {ACTIVATION_HELP_TEXT.CONTACT_INFO.email}
          </a>
        </p>
      </div>
    </div>
  {/if}

  <!-- 错误信息显示（闸门自有 alert，避免设置页样式串入） -->
  {#if activationError && !isGate}
    <div class="error-section">
      <div class="error-header">
        <span class="error-title">{t('about.license.activation.errorTitle')}</span>
      </div>
      <div class="error-message">{activationError}</div>
      {#if showOfflineActivateOption}
        <button
          class="offline-activate-button"
          type="button"
          disabled={!canActivate || isActivating}
          onclick={handleOfflineActivation}
        >
          {t('about.license.activation.offlineActivate')}
        </button>
      {/if}
      {#if remainingAttempts !== null && remainingAttempts > 0}
        <div class="remaining-attempts">
          {t('about.license.activation.remainingAttempts', { count: remainingAttempts })}
        </div>
      {/if}
    </div>
  {/if}

  <!-- 成功信息显示（闸门改走感谢页，不在此重复） -->
  {#if activationSuccess && !isGate}
    <div class="success-section">
      <div class="success-header">
        <span class="success-title">{t('about.license.activation.successTitle')}</span>
      </div>
      <div class="success-message">
        {offlineActivated
          ? t('about.license.activation.offlineSuccessMsg')
          : t('about.license.activation.successMsg')}
      </div>
    </div>
  {/if}
</div>

<!-- ==================== Styles ==================== -->

<style>
  .enhanced-activation-form {
    width: 100%;
  }

  /* 独立模式样式（有容器装饰） */
  .enhanced-activation-form.standalone {
    max-width: 700px;
    margin: 0 auto 2rem auto;
    padding: 2rem;
    background: linear-gradient(135deg,
      var(--background-primary) 0%,
      color-mix(in oklab, var(--background-primary), var(--background-secondary) 10%) 100%);
    border-radius: var(--radius-l);
    border: 1px solid var(--background-modifier-border);
    box-shadow: 0 4px 12px color-mix(in oklab, var(--background-modifier-border), transparent 50%);
  }

  /* 表单标题 */
  .form-header {
    text-align: center;
    margin-bottom: 1.5rem;
  }

  .enhanced-activation-form.standalone .form-header {
    margin-bottom: 2rem;
  }

  .form-title {
    margin: 0 0 0.5rem 0;
    font-size: var(--font-ui-larger);
    font-weight: 600;
    color: var(--text-normal);
  }

  .form-description {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
  }

  /* 已激活状态 */
  .activation-success-state {
    padding: 1.5rem;
    background: color-mix(in oklab, var(--color-green), transparent 90%);
    border: 1px solid color-mix(in oklab, var(--color-green), transparent 70%);
    border-radius: var(--radius-m);
  }

  .success-content h4 {
    margin: 0 0 0.5rem 0;
    color: var(--color-green);
    font-size: var(--font-ui-medium);
  }

  .success-details {
    margin: 0.25rem 0;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
  }

  /* 激活码查看区域样式 */
  .activation-code-section {
    background: var(--background-secondary);
    border-radius: var(--radius-m);
    padding: 1rem;
    margin-top: 1rem;
    border: 1px solid var(--background-modifier-border);
  }

  /* 移除激活区域 */
  .deactivation-section {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--background-modifier-border);
  }

  .deactivate-button {
    width: 100%;
    padding: 0.75rem 1.5rem;
    background: var(--background-secondary);
    color: var(--text-error);
    border: 1px solid color-mix(in oklab, var(--color-red), transparent 70%);
    border-radius: var(--radius-s);
    font-size: var(--font-ui-small);
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .deactivate-button:hover {
    background: color-mix(in oklab, var(--color-red), transparent 90%);
    border-color: var(--color-red);
  }

  .deactivate-button:active {
    transform: scale(0.98);
  }

  .activation-code-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.5rem;
  }

  .code-label {
    font-weight: 500;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
  }

  .code-actions {
    display: flex;
    gap: 0.25rem;
  }

  .action-button {
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--radius-s);
    background: var(--background-primary);
    color: var(--text-normal);
    cursor: pointer;
    transition: all 0.15s ease;
    font-size: var(--font-ui-small);
  }

  .action-button:hover {
    background: var(--background-modifier-hover);
    transform: translateY(-1px);
  }

  .activation-code-display {
    background: var(--background-primary);
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--radius-s);
    padding: 0.75rem;
  }

  .activation-code-text {
    font-family: var(--font-monospace);
    font-size: var(--font-ui-smaller);
    color: var(--text-muted);
    word-break: break-all;
    line-height: 1.4;
    display: block;
    margin: 0;
  }

  .activation-code-text.full {
    white-space: pre-wrap;
  }

  /* 激活表单 */
  .activation-form {
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }

  /* 输入区域 */
  .input-section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .input-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-weight: 500;
    color: var(--text-normal);
  }

  .input-hint {
    font-size: var(--font-ui-smaller);
    color: var(--text-muted);
    font-weight: normal;
  }

  .input-container {
    position: relative;
    display: flex;
    align-items: stretch;
  }

  .activation-textarea {
    flex: 1;
    padding: 0.75rem;
    border: 2px solid var(--background-modifier-border);
    border-radius: var(--radius-s);
    background: var(--background-primary);
    color: var(--text-normal);
    font-family: var(--font-monospace);
    font-size: var(--font-ui-smaller);
    line-height: 1.4;
    resize: vertical;
    min-height: 100px;
    transition: all 0.2s ease;
  }

  .activation-textarea:focus {
    outline: none;
    border-color: var(--interactive-accent);
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--interactive-accent), transparent 80%);
  }

  .input-container.valid .activation-textarea {
    border-color: var(--color-green);
  }

  .input-container.invalid .activation-textarea {
    border-color: var(--color-red);
  }

  .input-container.validating .activation-textarea {
    border-color: var(--color-orange);
  }

  .validation-indicator {
    position: absolute;
    right: 0.5rem;
    top: 0.5rem;
    font-size: var(--font-ui-medium);
  }

  .clear-button {
    position: absolute;
    right: 0.5rem;
    bottom: 0.5rem;
    padding: 0.25rem 0.5rem;
    border: none;
    background: var(--background-modifier-hover);
    color: var(--text-muted);
    border-radius: var(--radius-s);
    cursor: pointer;
    font-size: var(--font-ui-smaller);
    transition: all 0.2s ease;
  }

  .clear-button:hover {
    background: var(--background-modifier-border);
    color: var(--text-normal);
  }

  /* 邮箱输入框 */
  .email-input {
    width: 100%;
    padding: 0.75rem;
    border: 2px solid var(--background-modifier-border);
    border-radius: var(--radius-s);
    background: var(--background-primary);
    color: var(--text-normal);
    font-size: var(--font-ui-small);
    transition: all 0.2s ease;
  }

  .email-input:focus {
    outline: none;
    border-color: var(--interactive-accent);
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--interactive-accent), transparent 80%);
  }

  .email-input.valid {
    border-color: var(--color-green);
  }

  .email-input.invalid {
    border-color: var(--color-red);
  }

  .email-hint {
    margin: 0.5rem 0 0 0;
    font-size: var(--font-ui-smaller);
  }

  .hint-valid {
    color: var(--color-green);
  }

  .hint-invalid {
    color: var(--color-red);
  }

  /* 输入反馈 */
  .input-feedback {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: var(--font-ui-smaller);
    color: var(--text-muted);
  }

  .character-count.optimal {
    color: var(--color-green);
  }

  .format-hint {
    font-weight: 500;
  }

  /* 操作按钮 */
  .action-section {
    display: flex;
    gap: 1rem;
    justify-content: center;
  }

  .activate-button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.75rem 2rem;
    background: var(--interactive-accent);
    color: var(--text-on-accent);
    border: none;
    border-radius: var(--radius-s);
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;
    min-width: 150px;
  }

  .activate-button:hover:not(:disabled) {
    background: var(--interactive-accent-hover);
    transform: translateY(-1px);
  }

  .activate-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none;
  }

  .help-button {
    padding: 0.75rem 1.5rem;
    background: var(--background-secondary);
    color: var(--text-normal);
    border: 1px solid var(--background-modifier-border);
    border-radius: var(--radius-s);
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .help-button:hover:not(:disabled) {
    background: var(--background-modifier-hover);
  }

  /* 加载动画 */
  .loading-spinner {
    width: 1rem;
    height: 1rem;
    border: 2px solid transparent;
    border-top: 2px solid currentColor;
    border-radius: 50%;
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .sponsor-profile-section {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .sponsor-profile-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    min-width: 0;
  }

  .sponsor-profile-head .input-label {
    flex: 0 1 auto;
    white-space: nowrap;
  }

  .sponsor-profile-toggle {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: 999px;
    border: 1px solid var(--background-modifier-border);
    background: transparent;
    flex: 0 0 auto;
  }

  :global(.sponsor-profile-toggle-btn),
  :global(button.sponsor-profile-toggle-btn) {
    appearance: none;
    -webkit-appearance: none;
    margin: 0;
    padding: 4px 10px;
    min-height: 0;
    height: auto;
    border: none;
    border-radius: 999px;
    background: transparent;
    box-shadow: none;
    color: var(--text-faint);
    font: inherit;
    font-size: var(--font-ui-smaller);
    font-weight: 500;
    line-height: 1.2;
    cursor: pointer;
  }

  .sponsor-profile-toggle-btn.is-active {
    background: var(--background-modifier-hover);
    color: var(--text-normal);
  }

  .sponsor-profile-toggle-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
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

  /* 帮助区域 */
  .help-section {
    margin-top: 1.5rem;
    padding: 1.5rem;
    background: var(--background-secondary);
    border-radius: var(--radius-m);
    border: 1px solid var(--background-modifier-border);
  }

  .help-content h4 {
    margin: 1rem 0 0.5rem 0;
    font-size: var(--font-ui-medium);
    font-weight: 600;
    color: var(--text-normal);
  }

  .help-content h4:first-child {
    margin-top: 0;
  }

  .help-content ul {
    margin: 0.5rem 0 1rem 0;
    padding-left: 1.5rem;
  }

  .help-content li {
    margin: 0.25rem 0;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
  }

  .help-content p {
    margin: 0.5rem 0;
    color: var(--text-muted);
    font-size: var(--font-ui-small);
    line-height: 1.4;
  }

  .help-content a {
    color: var(--text-accent);
    text-decoration: none;
  }

  .help-content a:hover {
    text-decoration: underline;
  }

  /* 错误区域 */
  .error-section {
    margin-top: 1rem;
    padding: 1rem;
    background: color-mix(in oklab, var(--color-red), transparent 90%);
    border: 1px solid color-mix(in oklab, var(--color-red), transparent 70%);
    border-radius: var(--radius-s);
  }

  .error-header {
    margin-bottom: 0.5rem;
  }

  .error-title {
    font-weight: 600;
    font-size: var(--font-ui-medium);
    color: var(--color-red);
  }

  .error-message {
    color: var(--text-normal);
    margin-bottom: 0.5rem;
    line-height: 1.5;
  }

  .remaining-attempts {
    margin-top: 0.5rem;
    padding: 0.5rem;
    background: color-mix(in oklab, var(--color-orange), transparent 90%);
    border-radius: var(--radius-s);
    color: var(--color-orange);
    font-weight: 500;
    font-size: var(--font-ui-small);
  }

  .offline-activate-button {
    display: inline-flex;
    align-items: center;
    margin-top: 0.75rem;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text-accent);
    cursor: pointer;
    font-size: var(--font-ui-small);
    text-decoration: underline;
    text-underline-offset: 0.15em;
  }

  .offline-activate-button:hover:not(:disabled) {
    color: var(--text-accent-hover, var(--text-accent));
  }

  .offline-activate-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  /* 成功区域 */
  .success-section {
    margin-top: 1rem;
    padding: 1rem;
    background: color-mix(in oklab, var(--color-green), transparent 90%);
    border: 1px solid color-mix(in oklab, var(--color-green), transparent 70%);
    border-radius: var(--radius-s);
  }

  .success-header {
    margin-bottom: 0.5rem;
  }

  .success-title {
    font-weight: 600;
    font-size: var(--font-ui-medium);
    color: var(--color-green);
  }

  .success-message {
    color: var(--text-normal);
    margin-bottom: 0.5rem;
  }

  /* 响应式设计 */
  @media (max-width: 768px) {
    .enhanced-activation-form.standalone {
      margin: 0 0 1rem 0;
      padding: 1.5rem;
    }

    .form-title {
      font-size: var(--font-ui-larger);
    }

    .activation-textarea {
      font-size: var(--font-ui-smaller);
    }

    .action-section {
      flex-direction: column;
    }

    .activate-button {
      min-width: auto;
    }
  }
</style>
