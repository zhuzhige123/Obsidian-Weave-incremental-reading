<script lang="ts">
  import type { App } from "obsidian";
  import { Menu } from "obsidian";
  import {
    LIFETIME_LICENSE_PAYPAL_IR_PURCHASE_URL,
    LIFETIME_LICENSE_PAYPAL_READER_PURCHASE_URL,
    LIFETIME_LICENSE_PURCHASE_URL,
    WEAVE_SERIES_PAYPAL_PURCHASE_URL,
  } from "../../../config/plugin-runtime";
  import { openObsidianWebUrl } from "../../../services/obsidian/obsidian-open-web-url";
  import { openLicensePurchaseCommunityPromoModal } from "../../../modals/LicensePurchaseCommunityPromoModal";
  import { tr } from "../../../utils/i18n";
  import { ACTIVATION_HELP_TEXT } from "../constants/activation-constants";

  interface Props {
    app: App;
    /** Extra class on the trigger button (host layout hooks). */
    class?: string;
    /** Override visible label; defaults to purchase link copy. */
    label?: string;
  }

  let { app, class: className = "", label }: Props = $props();
  let t = $derived($tr);
  let resolvedLabel = $derived(label ?? t("about.license.purchaseLink"));

  const supportEmail = ACTIVATION_HELP_TEXT.CONTACT_INFO.email;

  function attachMenuApp(menu: Menu): void {
    (menu as Menu & { app?: App }).app = app;
  }

  function openPurchaseUrl(url: string): void {
    const normalized = String(url || "").trim();
    if (!normalized) {
      return;
    }
    if (normalized.startsWith("mailto:")) {
      activeWindow.open(normalized);
      return;
    }
    void openObsidianWebUrl(app, normalized);
  }

  function openDeveloperSupportEmail(subject: string): void {
    openPurchaseUrl(`mailto:${supportEmail}?subject=${encodeURIComponent(subject)}`);
  }

  function showPurchaseMenu(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const menu = new Menu();
    attachMenuApp(menu);

    menu.addItem((item) => {
      item.setTitle(t("about.license.purchaseOptionMainland"));
      item.setIcon("store");
      item.onClick(() => {
        openPurchaseUrl(LIFETIME_LICENSE_PURCHASE_URL);
      });
    });

    menu.addItem((item) => {
      item.setTitle(t("about.license.purchaseOptionPaypal"));
      item.setIcon("globe");
      const subMenu = item.setSubmenu();
      attachMenuApp(subMenu);

      subMenu.addItem((subItem) => {
        subItem.setTitle(t("about.license.purchaseOptionPaypalReader"));
        subItem.setIcon("book-open");
        subItem.onClick(() => {
          openPurchaseUrl(LIFETIME_LICENSE_PAYPAL_READER_PURCHASE_URL);
        });
      });

      subMenu.addItem((subItem) => {
        subItem.setTitle(t("about.license.purchaseOptionPaypalIR"));
        subItem.setIcon("calendar");
        subItem.onClick(() => {
          openPurchaseUrl(LIFETIME_LICENSE_PAYPAL_IR_PURCHASE_URL);
        });
      });

      subMenu.addItem((subItem) => {
        subItem.setTitle(t("about.license.purchaseOptionPaypalSeries"));
        subItem.setIcon("layers");
        subItem.onClick(() => {
          openPurchaseUrl(WEAVE_SERIES_PAYPAL_PURCHASE_URL);
        });
      });
    });

    menu.addItem((item) => {
      item.setTitle(t("about.license.purchaseOptionCommunityPromo"));
      item.setIcon("share-2");
      item.onClick(() => {
        activeWindow.setTimeout(() => {
          openLicensePurchaseCommunityPromoModal(app);
        }, 0);
      });
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item.setTitle(
        t("about.license.purchaseOptionEmailSupport", { email: supportEmail })
      );
      item.setIcon("mail");
      item.onClick(() => {
        openDeveloperSupportEmail("Weave Incremental Reading purchase support");
      });
    });

    menu.showAtMouseEvent(event);
  }
</script>

<button
  type="button"
  class={["clickable-icon", "ir-license-purchase-link", className].filter(Boolean).join(" ")}
  onclick={showPurchaseMenu}
>
  {resolvedLabel}
</button>

<style>
  :global(button.clickable-icon.ir-license-purchase-link),
  :global(button.clickable-icon.ir-license-purchase-link:hover),
  :global(button.clickable-icon.ir-license-purchase-link:focus),
  :global(button.clickable-icon.ir-license-purchase-link:active) {
    appearance: none;
    -webkit-appearance: none;
    -moz-appearance: none;
    border: none;
    border-width: 0;
    border-color: transparent;
    box-shadow: none;
    outline: none;
    background: transparent;
    background-color: transparent;
  }

  :global(button.clickable-icon.ir-license-purchase-link) {
    flex-shrink: 0;
    margin: 0;
    padding: 0;
    width: auto;
    height: auto;
    min-width: 0;
    min-height: 0;
    font: inherit;
    font-size: var(--font-ui-smaller, 0.85rem);
    color: var(--text-accent);
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition: color 0.15s ease, opacity 0.15s ease;
  }

  :global(button.clickable-icon.ir-license-purchase-link:hover) {
    color: var(--text-accent-hover, var(--text-accent));
    opacity: 0.88;
  }

  :global(button.clickable-icon.ir-license-purchase-link:focus-visible) {
    outline: 2px solid var(--text-accent);
    outline-offset: 2px;
  }

  @media (max-width: 720px) {
    :global(button.clickable-icon.ir-license-purchase-link) {
      white-space: normal;
    }
  }
</style>
