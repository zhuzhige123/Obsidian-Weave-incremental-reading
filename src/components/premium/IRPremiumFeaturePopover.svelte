<script lang="ts">
	import { Platform, setIcon, type App } from 'obsidian';
	import { onMount, tick } from 'svelte';
	import { CURRENT_PLUGIN_ID } from '../../config/plugin-runtime';
	import { getIRPremiumFeaturePreviewContent } from '../../services/premium/ir-premium';
	import { getIncrementalReadingPlugin } from '../../services/incremental-reading/ir-runtime';
	import { currentLanguage, tr } from '../../utils/i18n';
	import { injectMobileBoundsCSSVariables } from '../../utils/mobile-modal-bounds';
	import LicensePurchaseLink from '../settings/components/LicensePurchaseLink.svelte';
	import EnhancedActivationForm from '../settings/components/EnhancedActivationForm.svelte';
	import { openLicensePurchaseCommunityPromoModal } from '../../modals/LicensePurchaseCommunityPromoModal';
	import {
		formatActivationCodeTail,
		formatMaskedActivationCode,
		normalizeSponsorNickname,
	} from '../../utils/sponsor-nickname';

	interface Props {
		app: App;
		open: boolean;
		featureId: string | null;
		onClose: () => void;
		onOpenSettings?: () => void;
	}

	interface CatalogueRow {
		key: string;
		index: number;
		badge: 'shared' | 'plus';
		name: string;
		description?: string;
		featureId?: string;
		isIncludesAllBasic?: boolean;
	}

	type GatePanel = 'activate' | 'compare' | 'thanks' | 'success';

	let {
		app,
		open,
		featureId,
		onClose,
		onOpenSettings: _onOpenSettings,
	}: Props = $props();
	let t = $derived($tr);

	let popoverEl: HTMLDivElement | undefined = $state(undefined);
	let panel = $state<GatePanel>('activate');
	let compareReturnPanel = $state<'activate' | 'thanks' | 'success'>('activate');
	let thanksEmail = $state('');
	let thanksCodeTail = $state('');
	let thanksNickname = $state('');
	let thanksMaskedCode = $state('');

	let plugin = $derived.by(() => {
		void open;
		const standalone = app.plugins.getPlugin(CURRENT_PLUGIN_ID);
		if (standalone) {
			return standalone;
		}
		return getIncrementalReadingPlugin(app);
	});

	let previewContent = $derived.by(() => {
		void $currentLanguage;
		return getIRPremiumFeaturePreviewContent(String(featureId || '').trim());
	});

	let basicRows = $derived.by((): CatalogueRow[] => {
		void $currentLanguage;
		return previewContent.freeFeatures.map((item, i) => ({
			key: `basic-${i}-${item.title}`,
			index: i + 1,
			badge: 'shared' as const,
			name: item.title,
			description: item.description,
			featureId: item.featureId,
		}));
	});

	let premiumRows = $derived.by((): CatalogueRow[] => {
		void $currentLanguage;
		const basicCount = previewContent.freeFeatures.length;
		const includesAll: CatalogueRow = {
			key: 'premium-includes-all-basic',
			index: 1,
			badge: 'shared',
			name: t('ir.premium.activationPrompt.catalogue.includesAllBasic'),
			isIncludesAllBasic: true,
		};
		const plusRows = previewContent.premiumFeatures.map((item, i) => ({
			key: `premium-${item.featureId ?? i}-${item.title}`,
			index: basicCount + 1 + i,
			badge: 'plus' as const,
			name: item.title,
			description: item.description,
			featureId: item.featureId,
		}));
		return [includesAll, ...plusRows];
	});

	function icon(node: HTMLElement, name: string) {
		setIcon(node, name);
		return {
			update(newName: string) {
				// /skip innerHTML is used to clear the trusted icon container before setIcon rerenders it
				node.innerHTML = '';
				setIcon(node, newName);
			},
		};
	}

	function formatIndex(index: number): string {
		return String(index).padStart(2, '0');
	}

	function isActiveFeature(row: CatalogueRow): boolean {
		const current = String(featureId || '').trim();
		if (!current || !row.featureId) {
			return false;
		}
		return row.featureId === current;
	}

	function isExemptOutsideTarget(target: EventTarget | null): boolean {
		if (!(target instanceof Element)) {
			return false;
		}
		return Boolean(
			target.closest('.menu') ||
				target.closest('.modal-container') ||
				target.closest('.ir-license-purchase-community-promo-overlay') ||
				target.closest('.ir-license-purchase-link')
		);
	}

	function handlePointerDownOutside(event: MouseEvent) {
		if (!open || !popoverEl) {
			return;
		}
		const target = event.target;
		if (target instanceof Node && popoverEl.contains(target)) {
			return;
		}
		if (isExemptOutsideTarget(target)) {
			return;
		}
		onClose();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (!open || !popoverEl) {
			return;
		}
		const target = event.target;
		if (!(target instanceof Node) || !popoverEl.contains(target)) {
			return;
		}
		if (event.key === 'Escape') {
			if (
				activeDocument.querySelector('.modal-container') ||
				activeDocument.querySelector('.ir-license-purchase-community-promo-overlay')
			) {
				return;
			}
			if (panel === 'compare') {
				panel = compareReturnPanel;
				return;
			}
			onClose();
		}
	}

	function handleOverlayClick(event: MouseEvent) {
		if (event.target === event.currentTarget) {
			onClose();
		}
	}

	function handleOverlayKeydown(event: KeyboardEvent) {
		if (event.target !== event.currentTarget) {
			return;
		}
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onClose();
		}
	}

	function focusPopover(): void {
		if (!open || !popoverEl) {
			return;
		}
		try {
			popoverEl.focus({ preventScroll: true });
		} catch {
			popoverEl.focus();
		}
	}

	async function scrollActiveRowIntoView(): Promise<void> {
		if (!open || !popoverEl || panel !== 'compare') {
			return;
		}
		await tick();
		const active = popoverEl.querySelector(
			'.weave-ir-premium-feature-popover__row.is-active',
		);
		if (!(active instanceof HTMLElement)) {
			return;
		}
		const containerRect = popoverEl.getBoundingClientRect();
		const rowRect = active.getBoundingClientRect();
		const padding = 12;
		if (rowRect.top < containerRect.top + padding) {
			popoverEl.scrollTop -= containerRect.top + padding - rowRect.top;
		} else if (rowRect.bottom > containerRect.bottom - padding) {
			popoverEl.scrollTop += rowRect.bottom - (containerRect.bottom - padding);
		}
	}

	async function persistLicenseSettings(): Promise<void> {
		if (!plugin) {
			return;
		}
		const host = plugin as { saveSettings?: () => void | Promise<void> };
		if (typeof host.saveSettings === 'function') {
			await host.saveSettings();
		}
	}

	function handleActivationSuccess(licenseInfo?: {
		boundEmail?: string;
		activationCode?: string;
		sponsorNickname?: string;
	}): void {
		thanksEmail = String(licenseInfo?.boundEmail || '').trim();
		thanksCodeTail = formatActivationCodeTail(String(licenseInfo?.activationCode || ''));
		thanksMaskedCode = formatMaskedActivationCode(String(licenseInfo?.activationCode || ''));
		thanksNickname = normalizeSponsorNickname(licenseInfo?.sponsorNickname);
		if (thanksNickname) {
			compareReturnPanel = 'success';
			panel = 'success';
			return;
		}
		compareReturnPanel = 'thanks';
		panel = 'thanks';
	}

	function openCompareFrom(source: 'activate' | 'thanks' | 'success'): void {
		compareReturnPanel = source;
		panel = 'compare';
	}

	$effect(() => {
		if (!open) {
			panel = 'activate';
			compareReturnPanel = 'activate';
			thanksEmail = '';
			thanksCodeTail = '';
			thanksNickname = '';
			thanksMaskedCode = '';
			return;
		}
		if (Platform.isMobile) {
			injectMobileBoundsCSSVariables();
		}
		queueMicrotask(() => {
			focusPopover();
			void scrollActiveRowIntoView();
		});
	});

	$effect(() => {
		if (panel === 'compare') {
			void scrollActiveRowIntoView();
		}
	});

	function portalToBody(node: HTMLElement) {
		if (activeDocument.body && node.parentNode !== activeDocument.body) {
			activeDocument.body.appendChild(node);
		}
		return {
			destroy() {
				if (node.isConnected) {
					node.remove();
				}
			},
		};
	}

	onMount(() => {
		activeDocument.addEventListener('mousedown', handlePointerDownOutside);
		return () => {
			activeDocument.removeEventListener('mousedown', handlePointerDownOutside);
		};
	});
</script>

{#if open && featureId}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="weave-ir-premium-feature-popover-overlay"
		use:portalToBody
		onclick={handleOverlayClick}
		onkeydown={handleOverlayKeydown}
		role="dialog"
		aria-modal="true"
		tabindex="-1"
	>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_static_element_interactions -->
		<div
			class="weave-ir-premium-feature-popover weave-ir-license-gate"
			class:weave-ir-license-gate--compare={panel === 'compare'}
			class:weave-ir-license-gate--thanks={panel === 'thanks'}
			class:weave-ir-license-gate--success={panel === 'success'}
			bind:this={popoverEl}
			tabindex="-1"
			role="document"
			onkeydown={handleKeydown}
		>
			<button
				type="button"
				class="clickable-icon weave-ir-license-gate__close"
				onclick={onClose}
				aria-label={t('ir.premium.activationPrompt.close')}
				title={t('ir.premium.activationPrompt.close')}
			>
				<span use:icon={'x'}></span>
			</button>

			{#if panel === 'activate'}
				<div class="weave-ir-license-gate__brand">
					<p class="weave-ir-license-gate__eyebrow">
						{t('ir.premium.activationPrompt.gate.brandTitle')}
					</p>
					<h2 class="weave-ir-license-gate__title">
						{t('ir.premium.activationPrompt.gate.heading')}
					</h2>
					<p class="weave-ir-license-gate__subtitle">
						{t('ir.premium.activationPrompt.gate.subtitle')}
					</p>
				</div>

				{#if plugin}
					<EnhancedActivationForm
						{plugin}
						presentation="gate"
						standalone={false}
						showHeader={false}
						onSave={persistLicenseSettings}
						onActivationSuccess={handleActivationSuccess}
					/>
				{:else}
					<p class="weave-ir-license-gate__missing-plugin">
						{t('ir.premium.activationPrompt.gate.pluginUnavailable')}
					</p>
				{/if}

				<div class="weave-ir-license-gate__secondary">
					<button
						type="button"
						class="weave-ir-license-gate__btn weave-ir-license-gate__btn--ghost"
						onclick={() => openCompareFrom('activate')}
					>
						{t('ir.premium.activationPrompt.gate.featureCompare')}
					</button>
					<button
						type="button"
						class="weave-ir-license-gate__btn weave-ir-license-gate__btn--ghost"
						onclick={() => openLicensePurchaseCommunityPromoModal(app)}
					>
						{t('ir.premium.activationPrompt.gate.shareRedeem')}
					</button>
					<LicensePurchaseLink
						{app}
						class="weave-ir-license-gate__buy-link"
						label={t('ir.premium.activationPrompt.gate.buyLicense')}
					/>
				</div>

				<p class="weave-ir-license-gate__assurance">
					{t('ir.premium.activationPrompt.gate.offlineAssurance')}
				</p>
			{:else if panel === 'thanks'}
				<div class="weave-ir-license-gate__thanks">
					<p class="weave-ir-license-gate__eyebrow">
						{t('ir.premium.activationPrompt.gate.brandTitle')}
					</p>
					<div class="weave-ir-license-gate__thanks-icon" aria-hidden="true">
						<span use:icon={'check'}></span>
					</div>
					<h2 class="weave-ir-license-gate__title weave-ir-license-gate__title--center">
						{t('ir.premium.activationPrompt.gate.thanksHeading')}
					</h2>
					<p class="weave-ir-license-gate__subtitle weave-ir-license-gate__subtitle--center">
						{t('ir.premium.activationPrompt.gate.thanksSubtitle')}
					</p>
					{#if thanksEmail || thanksCodeTail}
						<p class="weave-ir-license-gate__thanks-meta">
							{t('ir.premium.activationPrompt.gate.thanksMeta', {
								email: thanksEmail || '—',
								tail: thanksCodeTail || '----',
							})}
						</p>
					{/if}
					<button
						type="button"
						class="weave-ir-license-gate__btn weave-ir-license-gate__btn--primary"
						onclick={onClose}
					>
						{t('ir.premium.activationPrompt.gate.startUsing')}
					</button>
					<button
						type="button"
						class="weave-ir-license-gate__text-link"
						onclick={() => openCompareFrom('thanks')}
					>
						{t('ir.premium.activationPrompt.gate.viewCompare')}
					</button>
					<p class="weave-ir-license-gate__assurance">
						{t('ir.premium.activationPrompt.gate.thanksFooter')}
					</p>
				</div>
			{:else if panel === 'success'}
				<div class="weave-ir-license-gate__success">
					<p class="weave-ir-license-gate__eyebrow">
						{t('ir.premium.activationPrompt.gate.brandTitle')}
					</p>
					<div class="weave-ir-license-gate__success-head">
						<div
							class="weave-ir-license-gate__thanks-icon weave-ir-license-gate__thanks-icon--inline"
							aria-hidden="true"
						>
							<span use:icon={'check'}></span>
						</div>
						<div class="weave-ir-license-gate__success-head-copy">
							<h2 class="weave-ir-license-gate__title">
								{t('ir.premium.activationPrompt.gate.successHeading')}
							</h2>
							<p class="weave-ir-license-gate__subtitle">
								{t('ir.premium.activationPrompt.gate.successSubtitle')}
							</p>
						</div>
					</div>

					{#if thanksNickname}
						<p
							class="weave-ir-license-gate__thanks-attribution weave-ir-license-gate__thanks-attribution--success"
						>
							{t('ir.premium.activationPrompt.gate.thanksAttribution', {
								nickname: thanksNickname,
							})}
						</p>
					{/if}

					<div class="weave-ir-license-gate__receipt" role="list">
						<div class="weave-ir-license-gate__receipt-row" role="listitem">
							<span class="weave-ir-license-gate__receipt-label"
								>{t('ir.premium.activationPrompt.gate.receipt.version')}</span
							>
							<span class="weave-ir-license-gate__receipt-value">
								{t('ir.premium.activationPrompt.gate.receipt.premium')}
								<span class="weave-ir-license-gate__receipt-badge"
									>{t('ir.premium.activationPrompt.gate.receipt.activatedBadge')}</span
								>
							</span>
						</div>
						{#if thanksEmail}
							<div class="weave-ir-license-gate__receipt-row" role="listitem">
								<span class="weave-ir-license-gate__receipt-label"
									>{t('ir.premium.activationPrompt.gate.emailLabel')}</span
								>
								<span class="weave-ir-license-gate__receipt-value">{thanksEmail}</span>
							</div>
						{/if}
						{#if thanksNickname}
							<div class="weave-ir-license-gate__receipt-row" role="listitem">
								<span class="weave-ir-license-gate__receipt-label"
									>{t('ir.premium.activationPrompt.gate.sponsorNicknameShort')}</span
								>
								<span class="weave-ir-license-gate__receipt-value">
									{thanksNickname}
									<span class="weave-ir-license-gate__receipt-public-tag"
										>{t('ir.premium.activationPrompt.gate.sponsorNicknamePublicTag')}</span
									>
								</span>
							</div>
						{/if}
						{#if thanksMaskedCode}
							<div class="weave-ir-license-gate__receipt-row" role="listitem">
								<span class="weave-ir-license-gate__receipt-label"
									>{t('about.license.activation.codeLabel')}</span
								>
								<span
									class="weave-ir-license-gate__receipt-value weave-ir-license-gate__receipt-mono"
									>{thanksMaskedCode}</span
								>
							</div>
						{/if}
						<div class="weave-ir-license-gate__receipt-row" role="listitem">
							<span class="weave-ir-license-gate__receipt-label"
								>{t('ir.premium.activationPrompt.gate.receipt.status')}</span
							>
							<span
								class="weave-ir-license-gate__receipt-value weave-ir-license-gate__receipt-status"
							>
								<span class="weave-ir-license-gate__receipt-dot" aria-hidden="true"></span>
								{t('ir.premium.activationPrompt.gate.receipt.statusActive')}
							</span>
						</div>
					</div>

					<div class="weave-ir-license-gate__success-actions">
						<button
							type="button"
							class="weave-ir-license-gate__btn weave-ir-license-gate__btn--primary"
							onclick={onClose}
						>
							{t('ir.premium.activationPrompt.gate.successDone')}
						</button>
						<button
							type="button"
							class="weave-ir-license-gate__btn weave-ir-license-gate__btn--ghost"
							onclick={() => openCompareFrom('success')}
						>
							{t('ir.premium.activationPrompt.gate.featureCompare')}
						</button>
					</div>
					<p class="weave-ir-license-gate__assurance">
						{t('ir.premium.activationPrompt.gate.successFooter')}
					</p>
				</div>
			{:else}
				<header class="weave-ir-license-gate__compare-head">
					<div class="weave-ir-license-gate__compare-head-main">
						<h3 class="weave-ir-license-gate__compare-title with-accent-bar accent-purple">
							{t('ir.premium.activationPrompt.gate.featureCompare')}
						</h3>
						<p class="weave-ir-license-gate__compare-desc">
							{previewContent.title} — {previewContent.description}
						</p>
					</div>
					<button
						type="button"
						class="weave-ir-license-gate__back"
						onclick={() => {
							panel = compareReturnPanel;
						}}
					>
						{compareReturnPanel === 'activate'
							? t('ir.premium.activationPrompt.gate.backToActivate')
							: t('ir.premium.activationPrompt.gate.backToThanks')}
					</button>
				</header>

				<div class="weave-ir-premium-feature-popover__content">
					<div class="weave-ir-premium-feature-popover__catalogue" role="group">
						<section
							class="weave-ir-premium-feature-popover__column weave-ir-premium-feature-popover__column--basic"
							aria-labelledby="ir-catalogue-basic-tier"
						>
							<header class="weave-ir-premium-feature-popover__column-head">
								<span
									id="ir-catalogue-basic-tier"
									class="weave-ir-premium-feature-popover__tier weave-ir-premium-feature-popover__tier--basic"
								>
									{t('ir.premium.activationPrompt.tabs.basic')}
								</span>
								<p class="weave-ir-premium-feature-popover__column-blurb">
									{t('ir.premium.activationPrompt.catalogue.basicBlurb')}
								</p>
							</header>
							<ul class="weave-ir-premium-feature-popover__list" role="list">
								{#each basicRows as row (row.key)}
									<li
										class="weave-ir-premium-feature-popover__row"
										class:is-active={isActiveFeature(row)}
										title={row.description || undefined}
									>
										<span class="weave-ir-premium-feature-popover__index" aria-hidden="true"
											>{formatIndex(row.index)}</span
										>
										<span class="weave-ir-premium-feature-popover__name">{row.name}</span>
										<span
											class="weave-ir-premium-feature-popover__badge weave-ir-premium-feature-popover__badge--shared"
										>
											{t('ir.premium.activationPrompt.catalogue.shared')}
										</span>
									</li>
								{/each}
							</ul>
						</section>

						<section
							class="weave-ir-premium-feature-popover__column weave-ir-premium-feature-popover__column--premium is-highlighted"
							aria-labelledby="ir-catalogue-premium-tier"
						>
							<header class="weave-ir-premium-feature-popover__column-head">
								<span
									id="ir-catalogue-premium-tier"
									class="weave-ir-premium-feature-popover__tier weave-ir-premium-feature-popover__tier--premium"
								>
									{t('ir.premium.activationPrompt.tabs.premium')}
								</span>
								<p class="weave-ir-premium-feature-popover__column-blurb">
									{t('ir.premium.activationPrompt.catalogue.premiumBlurb')}
								</p>
							</header>
							<ul class="weave-ir-premium-feature-popover__list" role="list">
								{#each premiumRows as row (row.key)}
									<li
										class="weave-ir-premium-feature-popover__row"
										class:is-active={isActiveFeature(row)}
										class:is-includes-all={row.isIncludesAllBasic}
										title={row.description || undefined}
									>
										<span class="weave-ir-premium-feature-popover__index" aria-hidden="true"
											>{formatIndex(row.index)}</span
										>
										<span class="weave-ir-premium-feature-popover__name">{row.name}</span>
										<span
											class="weave-ir-premium-feature-popover__badge"
											class:weave-ir-premium-feature-popover__badge--shared={row.badge === 'shared'}
											class:weave-ir-premium-feature-popover__badge--plus={row.badge === 'plus'}
										>
											{row.badge === 'shared'
												? t('ir.premium.activationPrompt.catalogue.shared')
												: t('ir.premium.activationPrompt.catalogue.plus')}
										</span>
									</li>
								{/each}
							</ul>
						</section>
					</div>
				</div>
			{/if}
		</div>
	</div>
{/if}
