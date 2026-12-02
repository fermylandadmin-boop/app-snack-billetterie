import { CompletedOrder, TicketCustomizationConfig, InvoiceDetails, SelectedOption } from '../types';
import {
  clearGmailAccessToken,
  getConnectedGmailEmail,
  getGmailAccessToken,
} from '../services/gmailAuth';
import {
  computeOrderRevenueBreakdown,
  getEffectiveReceiptUnitPrice,
  getFormulaSelectionsExtra,
  isBilletwebScannedItem,
} from './orderRevenue';

/**
 * Filter selectedOptions so unselected or neutral placeholder negations
 * ("Aucun", "Aucune", "Sans supplément", "Pas de supplément" at 0€) NEVER print on tickets.
 */
const SILENT_ZERO_OPTION_NAMES = new Set([
  'aucun',
  'aucune',
  'sans supplement',
  'sans supplément',
  'pas de supplement',
  'pas de supplément',
  'choix standard',
  'normal',
]);

export const getVisibleSelectedOptions = (
  options?: SelectedOption[]
): SelectedOption[] => {
  if (!options || options.length === 0) return [];
  return options.filter((opt) => {
    if (!opt || !opt.optionName || !opt.optionName.trim()) return false;
    const normalized = opt.optionName.trim().toLowerCase();
    if (opt.extraPrice === 0 && SILENT_ZERO_OPTION_NAMES.has(normalized)) {
      return false;
    }
    return true;
  });
};

const escapeHtml = (value?: string | number | null): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeInvoiceLogoSrc = (rawUrl?: string): string => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
};

export const buildInvoiceNumber = (
  orderNumber: number,
  config: TicketCustomizationConfig
): string => {
  const prefix = (config.invoicePrefix ?? 'FACT-').trim();
  const year = new Date().getFullYear();
  const padded = orderNumber.toString().padStart(4, '0');
  if (prefix.endsWith('-')) {
    return `${prefix}${year}-${padded}`;
  }
  return `${prefix}-${year}-${padded}`;
};

export const triggerPrintContent = (htmlContent: string, _title: string = 'Ticket') => {
  // Print silently via hidden iframe inside the POS (avoids popup blockers & iframe restrictions)
  let printIframe = document.getElementById('pos-print-iframe') as HTMLIFrameElement;
  if (!printIframe) {
    printIframe = document.createElement('iframe');
    printIframe.id = 'pos-print-iframe';
    printIframe.style.position = 'fixed';
    printIframe.style.right = '0';
    printIframe.style.bottom = '0';
    printIframe.style.width = '0';
    printIframe.style.height = '0';
    printIframe.style.border = '0';
    document.body.appendChild(printIframe);
  }

  const doc = printIframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(htmlContent);
    doc.close();
    setTimeout(() => {
      printIframe.contentWindow?.focus();
      printIframe.contentWindow?.print();
    }, 300);
  }
};

/**
 * Common CSS for 80mm / 58mm thermal receipt styling
 */
const getThermalReceiptCss = (paperWidth: '80mm' | '58mm' = '80mm') => `
  @page {
    margin: 0;
    size: auto;
  }
  body {
    font-family: 'Courier New', Courier, monospace;
    width: ${paperWidth === '58mm' ? '54mm' : '76mm'};
    margin: 0 auto;
    padding: 8px 4px;
    font-size: 12px;
    color: #000;
    background: #fff;
    line-height: 1.35;
    text-transform: none;
  }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: bold; }
  .big { font-size: 16px; font-weight: 900; }
  .giant { font-size: 26px; font-weight: 900; line-height: 1.1; }
  .separator { border-top: 1px dashed #000; margin: 8px 0; }
  .double-separator { border-top: 2px solid #000; margin: 8px 0; }
  .flex-between { display: flex; justify-content: space-between; align-items: flex-start; }
  .sub-item { font-size: 10.5px; padding-left: 10px; color: #222; }
  .badge { display: inline-block; border: 1px solid #000; padding: 2px 6px; font-weight: bold; margin: 4px 0; }
  .barcode { font-family: monospace; letter-spacing: 4px; font-size: 14px; margin-top: 4px; }
  @media print {
    body { width: 100%; padding: 4px 2px; }
  }
`;

/**
 * 1. TICKET CLIENT SNACK / RESTAURATION
 */
export const generateSnackTicketHtml = (
  order: CompletedOrder,
  config: TicketCustomizationConfig
): string => {
  const formattedDate = new Date(order.timestamp).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const breakdown = computeOrderRevenueBreakdown(order);
  const receiptTotal = breakdown.consolidatedRevenue;

  const subtotalBeforeDiscount = order.items.reduce((acc, it) => {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    const optsPrice =
      visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
      getFormulaSelectionsExtra(it.formulaSelections);
    const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
    return acc + (unitPrice + optsPrice) * it.quantity;
  }, 0);

  const discountVal =
    order.discountAmount ||
    (order.discountPercent
      ? ((subtotalBeforeDiscount - breakdown.billetwebScannedRevenue) * order.discountPercent) / 100
      : 0);

  return `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <title>Ticket Snack #${order.orderNumber}</title>
      <style>${getThermalReceiptCss(config.paperWidth)}</style>
    </head>
    <body>
      <div class="center">
        <div class="big">${config.storeName}</div>
        <div>${config.headerSubtitle}</div>
        <div style="font-size: 10px; margin-top: 2px;">
          ${config.address}<br>
          Tél : ${config.phone} · SIRET : ${config.siret}
          ${config.tvaNumber ? `<br>N° TVA : ${config.tvaNumber}` : ''}
        </div>
      </div>

      <div class="double-separator"></div>

      <div class="center">
        <div class="badge">ESPACE SNACK & RESTAURATION</div>
        <div style="margin-top: 4px;">TICKET CLIENT N° ${order.orderNumber}</div>
        <div style="font-size: 10px;">Date : ${formattedDate}${order.sellerName ? ` · Vendeur : ${order.sellerName}` : ''}</div>
      </div>

      ${order.pagerNumber ? `
        <div class="center" style="margin: 6px 0; background: #eee; padding: 4px; border: 1px solid #000;">
          <span style="font-size: 11px;">BIPPER ATTRIBUTION :</span>
          <div class="big">BIPPER #${order.pagerNumber}</div>
        </div>
      ` : ''}

      <div class="separator"></div>

      <div class="bold flex-between" style="font-size: 11px; margin-bottom: 4px;">
        <span>Désignation</span>
        <span>Total</span>
      </div>

      ${order.items.map(it => {
        const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
        const opts =
          visibleOpts.reduce((sum, o) => sum + o.extraPrice, 0) +
          getFormulaSelectionsExtra(it.formulaSelections);
        const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
        const linePrice = (unitPrice + opts) * it.quantity;
        const isBw = isBilletwebScannedItem(it, order.paymentMethod);
        return `
          <div style="margin-bottom: 4px;">
            <div class="flex-between">
              <span><strong>${it.quantity}x</strong> ${it.product.name}</span>
              <span class="bold">${linePrice.toFixed(2).replace('.', ',')} €</span>
            </div>
            ${isBw ? `
              <div class="sub-item" style="font-weight: bold;">
                ✓ Billetweb${it.billetwebBarcode ? ` #${it.billetwebBarcode}` : ''} (prépayé en ligne)
              </div>
            ` : ''}
            ${it.formulaSelections && it.formulaSelections.length > 0 ? `
              <div class="sub-item">
                ${it.formulaSelections.map(c => `→ ${c.stepTitle} : <strong>${c.productName}</strong>${c.extraPrice && c.extraPrice > 0 ? ` (+${c.extraPrice.toFixed(2).replace('.', ',')}€)` : ''}`).join('<br>')}
              </div>
            ` : ''}
            ${visibleOpts.length > 0 ? `
              <div class="sub-item">
                ${visibleOpts.map(o => `+ ${o.optionName}${o.extraPrice > 0 ? ` (${o.extraPrice.toFixed(2).replace('.', ',')}€)` : ''}`).join('<br>')}
              </div>
            ` : ''}
            ${it.notes ? `<div class="sub-item" style="font-style: italic;">Note: ${it.notes}</div>` : ''}
          </div>
        `;
      }).join('')}

      <div class="separator"></div>

      ${discountVal > 0 ? `
        <div class="flex-between">
          <span>Sous-total brut :</span>
          <span>${subtotalBeforeDiscount.toFixed(2).replace('.', ',')} €</span>
        </div>
        <div class="flex-between bold">
          <span>Remise accordée ${order.discountName ? `(${order.discountName})` : ''} :</span>
          <span>-${discountVal.toFixed(2).replace('.', ',')} €</span>
        </div>
        <div class="separator"></div>
      ` : ''}

      <div class="flex-between giant" style="margin: 6px 0;">
        <span>TOTAL :</span>
        <span>${receiptTotal.toFixed(2).replace('.', ',')} €</span>
      </div>

      ${breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal > 0 ? `
        <div class="flex-between" style="font-size: 11px;">
          <span>Dont prépayé Billetweb :</span>
          <span>${breakdown.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €</span>
        </div>
        <div class="flex-between bold" style="font-size: 11px;">
          <span>Encaissé sur place :</span>
          <span>${breakdown.onSitePaidTotal.toFixed(2).replace('.', ',')} €</span>
        </div>
      ` : ''}

      <div class="flex-between" style="margin-top: 4px;">
        <span>Règlement :</span>
        <span class="bold">${
          breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal === 0
            ? 'PAYÉ EN LIGNE (BILLETWEB)'
            : order.paymentMethod === 'mixte' && order.splitPayments?.length
            ? order.splitPayments.map(sp => `${sp.method.toUpperCase()} (${sp.amount.toFixed(2).replace('.', ',')}€)`).join(' + ')
            : order.paymentMethod === 'mixte'
            ? 'Paiement mixte'
            : order.paymentMethod.toUpperCase()
        }</span>
      </div>

      ${order.amountTendered && order.amountTendered > order.total ? `
        <div class="flex-between" style="font-size: 11px;">
          <span>Espèces reçues :</span>
          <span>${order.amountTendered.toFixed(2).replace('.', ',')} €</span>
        </div>
        <div class="flex-between bold" style="font-size: 11px;">
          <span>Rendu monnaie :</span>
          <span>${(order.changeGiven || 0).toFixed(2).replace('.', ',')} €</span>
        </div>
      ` : ''}

      ${config.showVatDetails ? `
        <div class="separator"></div>
        <div style="font-size: 9.5px;">
          <div class="bold" style="margin-bottom: 2px;">Détail des taxes :</div>
          <div class="flex-between">
            <span>Taux TVA 10% (Restauration immédiate)</span>
            <span>TTC : ${receiptTotal.toFixed(2).replace('.', ',')} €</span>
          </div>
          <div class="flex-between">
            <span>Base HT estimée : ${(receiptTotal / 1.10).toFixed(2).replace('.', ',')} €</span>
            <span>TVA : ${(receiptTotal - (receiptTotal / 1.10)).toFixed(2).replace('.', ',')} €</span>
          </div>
        </div>
      ` : ''}

      <div class="double-separator"></div>

      <div class="center" style="font-size: 10px;">
        <p>${config.footerMessage}</p>
        <div>${config.website}</div>
        ${config.showBarcode ? `
          <div style="margin-top: 8px;">
            <div style="font-size: 9px; letter-spacing: 2px;">||| | |||| ||| ||||| |||| | |||</div>
            <div class="barcode">SNK-${order.orderNumber}</div>
          </div>
        ` : ''}
      </div>
    </body>
    </html>
  `;
};

/**
 * 2. TICKET ENTRÉE BILLETTERIE (AVEC QR CODE & MENTIONS)
 */
export const generateBilletterieTicketHtml = (
  order: CompletedOrder,
  config: TicketCustomizationConfig
): string => {
  const formattedDate = new Date(order.timestamp).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const formattedTime = new Date(order.timestamp).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalTickets = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const breakdown = computeOrderRevenueBreakdown(order);
  const receiptTotal = breakdown.consolidatedRevenue;

  return `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <title>Billet d'entrée #${order.orderNumber}</title>
      <style>${getThermalReceiptCss(config.paperWidth)}</style>
    </head>
    <body>
      <div class="center">
        <div class="big">${config.storeName}</div>
        <div>BILLETTERIE OFFICIELLE D'ACCÈS</div>
        <div style="font-size: 10px;">${config.address} · Tél : ${config.phone}</div>
      </div>

      <div class="double-separator"></div>

      <div class="center">
        <div class="badge" style="font-size: 13px; padding: 4px 8px;">PASSE D'ENTRÉE DU PARC</div>
        <div class="bold" style="margin-top: 4px;">COMMANDE N° ${order.orderNumber}</div>
        <div style="font-size: 11px;">Émis le : <strong>${formattedDate} à ${formattedTime}</strong>${order.sellerName ? ` · Vendeur : ${order.sellerName}` : ''}</div>
      </div>

      <div class="separator"></div>

      <div class="bold" style="margin-bottom: 4px;">TITRES D'ACCÈS VALIDES :</div>

      ${order.items.map(it => {
        const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
        const opts =
          visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
          getFormulaSelectionsExtra(it.formulaSelections);
        const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
        const lineTotal = (unitPrice + opts) * it.quantity;
        return `
          <div style="margin-bottom: 6px; border: 1px solid #000; padding: 4px 6px;">
            <div class="flex-between">
              <span class="bold" style="font-size: 13px;">${it.quantity}x ${it.product.name}</span>
              <span class="bold font-mono">${lineTotal.toFixed(2).replace('.', ',')} €</span>
            </div>
            ${visibleOpts.length > 0 ? `
              <div style="font-size: 10px; color: #222; margin-top: 2px;">
                ${visibleOpts.map(o => `+ ${o.optionName}${o.extraPrice > 0 ? ` (${o.extraPrice.toFixed(2).replace('.', ',')}€)` : ''}`).join('<br>')}
              </div>
            ` : ''}
            ${it.billetwebBarcode || isBilletwebScannedItem(it, order.paymentMethod) ? `
              <div style="font-size: 10px; font-weight: bold; margin-top: 2px;">
                ✓ Billetweb validé${it.billetwebBarcode ? ` : ${it.billetwebBarcode}` : ''}${it.billetwebBuyerName ? ` (${it.billetwebBuyerName})` : ''}
              </div>
            ` : `
              <div style="font-size: 10px; color: #444;">Accès valable ${config.ticketValidityDays || 1} journée(s)</div>
            `}
          </div>
        `;
      }).join('')}

      <div class="separator"></div>

      <div class="flex-between bold big">
        <span>TOTAL PAYÉ :</span>
        <span>${receiptTotal.toFixed(2).replace('.', ',')} €</span>
      </div>

      ${breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal === 0 ? `
        <div class="flex-between" style="font-size: 11px; margin-top: 2px;">
          <span>Règlement :</span>
          <span class="bold">Payé en ligne (Billetweb)</span>
        </div>
      ` : breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal > 0 ? `
        <div class="flex-between" style="font-size: 11px; margin-top: 2px;">
          <span>Dont réglé sur Billetweb :</span>
          <span class="bold">${breakdown.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €</span>
        </div>
        <div class="flex-between" style="font-size: 11px;">
          <span>Encaissé sur place :</span>
          <span class="bold">${breakdown.onSitePaidTotal.toFixed(2).replace('.', ',')} €</span>
        </div>
      ` : ''}

      <div class="flex-between" style="font-size: 11px; margin-top: 2px;">
        <span>Nombre de titres :</span>
        <span class="bold">${totalTickets} billet(s)</span>
      </div>

      ${config.ticketShowQrCode !== false ? `
        <div class="center" style="margin: 12px 0;">
          <div style="display: inline-block; border: 2px solid #000; padding: 6px; background: #fff;">
            <div style="font-family: monospace; font-size: 9px; line-height: 1; letter-spacing: 1px;">
              ███████████████<br>
              █ ▄▄▄ █▀▄█ ▄▄▄ █<br>
              █ ███ █ █ █ ███ █<br>
              █▄▄▄▄▄█▄█▄█▄▄▄▄▄█<br>
              █▄▄▄█▄▀█▀▄█▄▄▄█▄█<br>
              █ ▄▄▄ █▀ █▄ █ ▄ █<br>
              █ ███ █ █▄▀█▄█▀██<br>
              █▄▄▄▄▄█▄█▄█▄▄▄█▄█
            </div>
          </div>
          <div class="bold" style="font-size: 11px; margin-top: 4px; letter-spacing: 2px;">TKT-${order.orderNumber}-${new Date(order.timestamp).getTime().toString().slice(-4)}</div>
          <div style="font-size: 10px;">Présentez ce QR Code au contrôle d'accès</div>
        </div>
      ` : ''}

      <div class="double-separator"></div>

      <div class="center" style="font-size: 9px; color: #333;">
        <p>${config.ticketLegalMention}</p>
        <p class="bold">Conservez votre billet sur vous dans l'enceinte du parc.</p>
        <p>Bonne journée parmi nous !</p>
      </div>
    </body>
    </html>
  `;
};

/**
 * 3. TICKET BON DE PRÉPARATION CUISINE (IDENTIQUE À LA VUE KDS)
 */
export const generateKitchenTicketHtml = (
  order: CompletedOrder,
  config: TicketCustomizationConfig
): string => {
  const formattedTime = new Date(order.timestamp).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const kitchenItems = order.items.filter(
    it =>
      it.product.isSavory ||
      it.formulaSelections?.some(c => c.isSavory) ||
      it.product.module === 'snack'
  );

  return `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <title>Bon Cuisine #${order.orderNumber}</title>
      <style>${getThermalReceiptCss(config.paperWidth)}</style>
    </head>
    <body>
      <div class="center">
        <div style="font-size: 13px; font-weight: bold; border-bottom: 2px solid #000; padding-bottom: 3px;">
          *** BON DE COMMANDE CUISINE ***
        </div>
      </div>

      <div style="margin: 8px 0; text-align: center;">
        <div style="font-size: 11px; font-weight: bold;">COMMANDE N°</div>
        <div class="giant">#${order.orderNumber}</div>
        <div style="font-size: 11px; margin-top: 2px;">Heure : <strong>${formattedTime}</strong>${order.sellerName ? ` · Vendeur : ${order.sellerName}` : ''}</div>
      </div>

      <div style="margin: 6px 0; background: #000; color: #fff; text-align: center; padding: 6px; border-radius: 4px;">
        <div style="font-size: 11px; text-transform: uppercase;">Alerter sur le bipper :</div>
        <div style="font-size: ${config.kitchenShowBipperBig !== false ? '24px' : '16px'}; font-weight: 900; letter-spacing: 2px;">
          ${order.pagerNumber ? `BIPPER #${order.pagerNumber}` : 'À EMPORTER DIRECT'}
        </div>
      </div>

      <div class="double-separator"></div>

      <div class="bold" style="font-size: 11px; margin-bottom: 6px;">ARTICLES À PRÉPARER :</div>

      ${kitchenItems.map(it => {
        const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
        return `
          <div style="margin-bottom: 8px; border-bottom: 1px dashed #000; padding-bottom: 5px;">
            <div class="flex-between">
              <span class="giant" style="font-size: 20px;">${it.quantity}x</span>
              <span class="big" style="flex: 1; padding-left: 8px;">${it.product.name}</span>
            </div>

            ${it.formulaSelections && it.formulaSelections.length > 0 ? `
              <div style="padding-left: 28px; font-size: 12.5px; font-weight: bold; margin-top: 2px;">
                ${it.formulaSelections.map(c => `→ ${c.stepTitle} : ${c.productName}`).join('<br>')}
              </div>
            ` : ''}

            ${visibleOpts.length > 0 ? `
              <div style="padding-left: 28px; font-size: 12px; font-weight: bold; margin-top: 2px;">
                ${visibleOpts.map(o => `➤ ${o.groupName}: ${o.optionName}`).join('<br>')}
              </div>
            ` : ''}

            ${it.notes ? `
              <div style="padding-left: 28px; font-size: 12px; background: #eee; padding: 2px 6px; margin-top: 3px; font-weight: bold;">
                ⚠ CONSIGNE : ${it.notes}
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}

      <div class="double-separator"></div>

      <div class="center" style="font-size: 10px;">
        <div>Total articles salés / chauds : <strong>${kitchenItems.reduce((acc, it) => acc + it.quantity, 0)} unité(s)</strong></div>
        <div style="margin-top: 4px;">Flasher ou passer en « Prêt » sur l'écran KDS</div>
      </div>
    </body>
    </html>
  `;
};

/**
 * 4. FACTURE A4 PERSONNALISABLE (IMPRESSION, PDF & EMAIL AUTOMATIQUE)
 */
export const generateInvoiceHtml = (
  order: CompletedOrder,
  invoice: InvoiceDetails,
  config: TicketCustomizationConfig
): string => {
  const formattedDate = new Date(order.timestamp).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const accentColor = /^#[0-9a-fA-F]{6}$/.test((config.invoiceAccentColor || '').trim())
    ? (config.invoiceAccentColor || '').trim()
    : '#d97706';
  const companyTitle = (config.invoiceCompanyName || config.storeName || '').trim();
  const invoiceHeaderTitle = (config.invoiceTitle || 'FACTURE').trim();
  const safeLogoSrc = sanitizeInvoiceLogoSrc(config.invoiceLogoUrl);
  const showVat = config.invoiceShowVatBreakdown !== false;

  const breakdown = computeOrderRevenueBreakdown(order);
  const invoiceTotalTTC = breakdown.consolidatedRevenue;

  const subtotalBeforeDiscount = order.items.reduce((acc, it) => {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    const optsPrice =
      visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
      getFormulaSelectionsExtra(it.formulaSelections);
    const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
    return acc + (unitPrice + optsPrice) * it.quantity;
  }, 0);

  const onSiteGross = Math.max(0, subtotalBeforeDiscount - breakdown.billetwebScannedRevenue);
  const discountVal =
    order.discountAmount ||
    (order.discountPercent ? (onSiteGross * order.discountPercent) / 100 : 0);

  const onSiteDiscountRatio =
    onSiteGross > 0 ? Math.max(0, (onSiteGross - discountVal) / onSiteGross) : 1;

  // Accurate per-item VAT computation
  let totalHT = 0;
  let totalTVA = 0;
  const vatGroups = new Map<number, { baseHt: number; tva: number; ttc: number }>();

  order.items.forEach(it => {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    const optsPrice =
      visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
      getFormulaSelectionsExtra(it.formulaSelections);
    const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
    const lineGrossTTC = (unitPrice + optsPrice) * it.quantity;
    const isBw = isBilletwebScannedItem(it, order.paymentMethod);
    const lineNetTTC = isBw ? lineGrossTTC : lineGrossTTC * onSiteDiscountRatio;
    const rate = it.product.vatRate ?? 10;
    const lineNetHT = lineNetTTC / (1 + rate / 100);
    const lineTVA = lineNetTTC - lineNetHT;

    totalHT += lineNetHT;
    totalTVA += lineTVA;

    const existing = vatGroups.get(rate) || { baseHt: 0, tva: 0, ttc: 0 };
    vatGroups.set(rate, {
      baseHt: existing.baseHt + lineNetHT,
      tva: existing.tva + lineTVA,
      ttc: existing.ttc + lineNetTTC,
    });
  });

  const paymentTerms =
    config.invoicePaymentTerms ??
    'Facture acquittée comptant le jour même — Aucun escompte pour paiement anticipé.';
  const legalMentions =
    config.invoiceLegalMentions ??
    "En cas de retard de paiement, pénalité de 3 fois le taux d'intérêt légal et indemnité forfaitaire de 40 €.";
  const customFooter = config.invoiceFooterText ?? config.footerMessage ?? '';

  return `
    <!DOCTYPE html>
    <html lang="fr">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(invoiceHeaderTitle)} ${escapeHtml(invoice.invoiceNumber)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 32px; color: #1e293b; background: #fff; line-height: 1.5; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${accentColor}; padding-bottom: 20px; gap: 20px; }
        .invoice-logo { max-height: 64px; max-width: 190px; width: auto; height: auto; object-fit: contain; display: block; margin-bottom: 10px; }
        .logo-title { font-size: 21px; font-weight: 800; color: #0f172a; }
        .invoice-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px 20px; margin: 22px 0; display: flex; justify-content: space-between; gap: 20px; }
        .intro-text { font-size: 13px; color: #334155; margin: 14px 0; }
        table { width: 100%; border-collapse: collapse; margin: 18px 0; }
        th { background: #f1f5f9; padding: 10px 12px; text-align: left; font-size: 12px; color: #334155; border-bottom: 2px solid #cbd5e1; }
        td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; vertical-align: top; }
        .totals-wrap { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-top: 16px; }
        .vat-recap { font-size: 11px; color: #475569; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; min-width: 240px; }
        .totals-table { width: 320px; margin-left: auto; margin-top: 0; }
        .totals-table td { padding: 6px 10px; }
        .grand-total { font-size: 17px; font-weight: 800; color: #0f172a; background: #fef3c7; border-top: 2px solid ${accentColor}; }
        .bank-box { margin-top: 18px; padding: 12px 14px; background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; font-size: 12px; color: #334155; }
        .footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; text-align: center; space-y: 4px; }
        @media print { body { padding: 10px; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          ${safeLogoSrc ? `<img class="invoice-logo" src="${escapeHtml(safeLogoSrc)}" alt="Logo ${escapeHtml(companyTitle)}" />` : ''}
          <div class="logo-title">${escapeHtml(companyTitle)}</div>
          ${config.headerSubtitle ? `<div style="font-size: 13px; color: #64748b;">${escapeHtml(config.headerSubtitle)}</div>` : ''}
          <div style="font-size: 12px; margin-top: 6px; color: #334155;">
            ${escapeHtml(config.address)}<br>
            Tél : ${escapeHtml(config.phone)}${config.email ? ` · Email : ${escapeHtml(config.email)}` : ''}<br>
            SIRET : ${escapeHtml(config.siret)}${config.tvaNumber ? ` · N° TVA : ${escapeHtml(config.tvaNumber)}` : ''}
          </div>
        </div>

        <div style="text-align: right;">
          <h1 style="font-size: 24px; margin: 0; color: ${accentColor}; letter-spacing: 0.5px;">${escapeHtml(invoiceHeaderTitle)}</h1>
          <div style="font-size: 14px; font-weight: bold; margin-top: 4px;">N° ${escapeHtml(invoice.invoiceNumber)}</div>
          <div style="font-size: 12px; color: #64748b;">Date d'émission : ${formattedDate}</div>
          <div style="font-size: 12px; color: #64748b;">Réf. Ticket : #${order.orderNumber}${order.sellerName ? ` · Vendeur : ${escapeHtml(order.sellerName)}` : ''}</div>
        </div>
      </div>

      <div class="invoice-box">
        <div>
          <div style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase;">Facturé à :</div>
          <div style="font-size: 15px; font-weight: bold; margin-top: 2px;">${escapeHtml(invoice.customerName)}</div>
          ${invoice.customerEmail ? `<div style="font-size: 13px; color: #475569;">${escapeHtml(invoice.customerEmail)}</div>` : ''}
          ${invoice.customerAddress ? `<div style="font-size: 12px; color: #475569; margin-top: 2px; white-space: pre-line;">${escapeHtml(invoice.customerAddress)}</div>` : ''}
        </div>

        <div style="text-align: right;">
          <div style="font-size: 11px; font-weight: bold; color: #64748b; text-transform: uppercase;">Statut du règlement :</div>
          <div style="font-size: 13px; font-weight: bold; color: #16a34a; margin-top: 2px;">ACQUITTÉE</div>
          <div style="font-size: 12px; color: #64748b;">Mode : ${order.paymentMethod === 'mixte' && order.splitPayments?.length ? order.splitPayments.map(sp => `${escapeHtml(sp.method.toUpperCase())} (${sp.amount.toFixed(2).replace('.', ',')}€)`).join(' + ') : order.paymentMethod === 'mixte' ? 'Paiement Mixte' : escapeHtml(order.paymentMethod.toUpperCase())}</div>
        </div>
      </div>

      ${config.invoiceIntroText ? `<div class="intro-text">${escapeHtml(config.invoiceIntroText)}</div>` : ''}

      <table>
        <thead>
          <tr>
            <th>Désignation</th>
            <th style="text-align: center;">Qté</th>
            ${showVat ? `<th style="text-align: right;">P.U. HT</th><th style="text-align: center;">TVA</th>` : `<th style="text-align: right;">P.U. TTC</th>`}
            <th style="text-align: right;">Total TTC</th>
          </tr>
        </thead>
        <tbody>
          ${order.items.map(it => {
            const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
            const optsPrice =
              visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
              getFormulaSelectionsExtra(it.formulaSelections);
            const unitPriceTTC = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod) + optsPrice;
            const rate = it.product.vatRate ?? 10;
            const unitPriceHT = unitPriceTTC / (1 + rate / 100);
            const lineTotalTTC = unitPriceTTC * it.quantity;

            return `
              <tr>
                <td>
                  <strong>${it.product.name}</strong>
                  ${it.formulaSelections && it.formulaSelections.length > 0 ? `
                    <div style="font-size: 11.5px; color: #334155; margin-top: 2px;">
                      ${it.formulaSelections.map(c => `→ ${c.stepTitle} : <strong>${c.productName}</strong>${c.extraPrice && c.extraPrice > 0 ? ` (+${c.extraPrice.toFixed(2).replace('.', ',')}€)` : ''}`).join('<br>')}
                    </div>
                  ` : ''}
                  ${visibleOpts.length > 0 ? `
                    <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
                      ${visibleOpts.map(o => `• ${o.groupName}: ${o.optionName}${o.extraPrice > 0 ? ` (+${o.extraPrice.toFixed(2).replace('.', ',')}€)` : ''}`).join('<br>')}
                    </div>
                  ` : ''}
                  ${it.notes ? `<div style="font-size: 11px; color: #92400e; font-style: italic; margin-top: 2px;">Note: ${it.notes}</div>` : ''}
                </td>
                <td style="text-align: center; font-weight: bold;">${it.quantity}</td>
                ${showVat ? `
                  <td style="text-align: right; font-family: monospace;">${unitPriceHT.toFixed(2).replace('.', ',')} €</td>
                  <td style="text-align: center;">${rate}%</td>
                ` : `
                  <td style="text-align: right; font-family: monospace;">${unitPriceTTC.toFixed(2).replace('.', ',')} €</td>
                `}
                <td style="text-align: right; font-weight: bold; font-family: monospace;">${lineTotalTTC.toFixed(2).replace('.', ',')} €</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>

      <div class="totals-wrap">
        ${showVat && vatGroups.size > 0 ? `
          <div class="vat-recap">
            <div style="font-weight: bold; margin-bottom: 4px; color: #1e293b;">Récapitulatif TVA :</div>
            ${Array.from(vatGroups.entries())
              .map(
                ([rate, vals]) =>
                  `<div style="display: flex; justify-content: space-between; gap: 12px;">
                    <span>TVA ${rate}% (HT: ${vals.baseHt.toFixed(2).replace('.', ',')} €)</span>
                    <strong>${vals.tva.toFixed(2).replace('.', ',')} €</strong>
                  </div>`
              )
              .join('')}
          </div>
        ` : '<div></div>'}

        <table class="totals-table">
          ${discountVal > 0 ? `
            <tr>
              <td>Sous-total Brut TTC :</td>
              <td style="text-align: right; font-family: monospace;">${subtotalBeforeDiscount.toFixed(2).replace('.', ',')} €</td>
            </tr>
            <tr>
              <td style="color: #b45309; font-weight: bold;">Remise ${order.discountName ? `(${order.discountName})` : ''} :</td>
              <td style="text-align: right; font-family: monospace; color: #b45309; font-weight: bold;">-${discountVal.toFixed(2).replace('.', ',')} €</td>
            </tr>
          ` : ''}
          ${showVat ? `
            <tr>
              <td>Total Net HT :</td>
              <td style="text-align: right; font-family: monospace;">${totalHT.toFixed(2).replace('.', ',')} €</td>
            </tr>
            <tr>
              <td>Total TVA :</td>
              <td style="text-align: right; font-family: monospace;">${totalTVA.toFixed(2).replace('.', ',')} €</td>
            </tr>
          ` : ''}
          <tr class="grand-total">
            <td>TOTAL NET TTC :</td>
            <td style="text-align: right; font-family: monospace;">${invoiceTotalTTC.toFixed(2).replace('.', ',')} €</td>
          </tr>
        </table>
      </div>

      ${invoice.notes ? `
        <div style="margin-top: 18px; font-size: 12px; background: #f8fafc; padding: 12px; border-left: 3px solid ${accentColor};">
          <strong>Référence / Mention client :</strong> ${escapeHtml(invoice.notes)}
        </div>
      ` : ''}

      ${config.invoiceBankDetails && config.invoiceBankDetails.trim() ? `
        <div class="bank-box">
          <strong>Coordonnées bancaires (RIB / IBAN) :</strong><br>
          <span style="white-space: pre-line; font-family: monospace;">${escapeHtml(config.invoiceBankDetails)}</span>
        </div>
      ` : ''}

      <div class="footer">
        ${paymentTerms ? `<div style="font-weight: 600; color: #475569;">${escapeHtml(paymentTerms)}</div>` : ''}
        ${legalMentions ? `<div style="margin-top: 4px;">${escapeHtml(legalMentions)}</div>` : ''}
        ${customFooter ? `<div style="margin-top: 6px; font-weight: 600; color: #334155;">${escapeHtml(customFooter)}</div>` : ''}
        <div style="margin-top: 6px;">${escapeHtml(companyTitle)} · ${escapeHtml(config.address)}${config.website ? ` · ${escapeHtml(config.website)}` : ''}</div>
      </div>
    </body>
    </html>
  `;
};

/**
 * Substitute template variables for invoice subject & short email body
 */
export const formatInvoiceEmailContent = (
  order: CompletedOrder,
  invoice: InvoiceDetails,
  config: TicketCustomizationConfig
): { subject: string; textBody: string } => {
  const formattedDate = new Date(order.timestamp).toLocaleDateString('fr-FR');
  const storeName = config.invoiceCompanyName || config.storeName;
  const totalFormatted = computeOrderRevenueBreakdown(order)
    .consolidatedRevenue.toFixed(2)
    .replace('.', ',');
  const fullClientName =
    [invoice.customerFirstName?.trim(), invoice.customerLastName?.trim()]
      .filter(Boolean)
      .join(' ') ||
    invoice.customerName?.trim() ||
    'Client';

  const replaceVars = (template: string) =>
    template
      .replace(/\{numero_facture\}/g, invoice.invoiceNumber)
      .replace(/\{nom_parc\}/g, storeName)
      .replace(/\{client\}/g, fullClientName)
      .replace(/\{prenom\}/g, invoice.customerFirstName?.trim() || '')
      .replace(/\{nom\}/g, invoice.customerLastName?.trim() || '')
      .replace(/\{date\}/g, formattedDate)
      .replace(/\{total\}/g, totalFormatted)
      .replace(/\{numero_ticket\}/g, String(order.orderNumber));

  const subjectTemplate =
    config.invoiceEmailSubjectTemplate || 'Votre facture {numero_facture} - {nom_parc}';
  const bodyTemplate =
    config.invoiceEmailBodyTemplate ||
    "Bonjour {client},\n\nVeuillez trouver ci-joint votre facture acquittée N° {numero_facture} au format PDF d'un montant de {total} € TTC relative à votre passage du {date} au {nom_parc}.\n\nCordialement,\nL'équipe {nom_parc}";

  return {
    subject: replaceVars(subjectTemplate),
    textBody: invoice.customEmailBody?.trim() || replaceVars(bodyTemplate),
  };
};

/**
 * Download the official A4 PDF invoice generated on the server
 */
export const downloadInvoicePdf = async (
  order: CompletedOrder,
  invoice: InvoiceDetails,
  config: TicketCustomizationConfig
): Promise<{ ok: boolean; error?: string }> => {
  try {
    const response = await fetch('/api/invoice-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order, invoice, config }),
    });

    if (!response.ok) {
      let errMsg = 'Impossible de générer le PDF de la facture.';
      try {
        const errData = (await response.json()) as { error?: string };
        if (errData?.error) errMsg = errData.error;
      } catch {
        // non-json
      }
      return { ok: false, error: errMsg };
    }

    const blob = await response.blob();
    const safeName = (invoice.invoiceNumber || 'FACTURE').replace(/[^a-zA-Z0-9_-]/g, '_');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);

    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur lors du téléchargement du PDF.',
    };
  }
};

/**
 * Send the customized A4 invoice as an attached PDF file (.pdf) with ONLY the short greeting text
 * inside the email body, directly via Gmail OAuth / SMTP / Brevo / Resend.
 */
export const sendInvoiceEmailAutomatically = async (
  order: CompletedOrder,
  invoice: InvoiceDetails,
  config: TicketCustomizationConfig
): Promise<{ ok: boolean; provider?: string; error?: string; code?: string }> => {
  try {
    const { subject, textBody } = formatInvoiceEmailContent(order, invoice, config);
    const preferredProvider = config.invoiceEmailProvider || 'auto';

    const gmailToken = preferredProvider === 'brevo' ? null : await getGmailAccessToken();
    const gmailEmail = preferredProvider === 'brevo' ? null : getConnectedGmailEmail();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (gmailToken) {
      headers.Authorization = `Bearer ${gmailToken}`;
    }

    const response = await fetch('/api/send-invoice', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: invoice.customerEmail.trim(),
        bcc: config.invoiceEmailBcc?.trim() || undefined,
        replyTo:
          config.invoiceEmailReplyTo?.trim() ||
          config.email?.trim() ||
          gmailEmail ||
          undefined,
        senderName: config.invoiceEmailSenderName?.trim() || config.storeName,
        senderEmail: gmailEmail || undefined,
        subject,
        textBody,
        invoiceNumber: invoice.invoiceNumber,
        preferredProvider,
        order,
        invoice,
        config,
      }),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      provider?: string;
      error?: string;
      code?: string;
    };
    if (!response.ok || !data.ok) {
      if (data.code === 'GMAIL_TOKEN_EXPIRED') {
        clearGmailAccessToken();
      }
      return {
        ok: false,
        error: data.error || "Échec de l'envoi automatique de la facture PDF.",
        code: data.code,
      };
    }

    return { ok: true, provider: data.provider };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau lors de l’envoi de la facture.',
    };
  }
};
