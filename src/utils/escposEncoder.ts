import {
  CompletedOrder,
  PrinterDeviceConfig,
  PrinterTarget,
  TicketCustomizationConfig,
} from '../types';
import {
  computeOrderRevenueBreakdown,
  getEffectiveReceiptUnitPrice,
  getFormulaSelectionsExtra,
  isBilletwebScannedItem,
} from './orderRevenue';
import { getVisibleSelectedOptions } from './printUtils';

// CP858 / PC850 lookup map for French & European characters
const CP858_MAP: Record<string, number> = {
  '€': 0xd5,
  'é': 0x82,
  'É': 0x90,
  'è': 0x8a,
  'È': 0xd4,
  'ê': 0x88,
  'Ê': 0xd2,
  'ë': 0x89,
  'Ë': 0xd3,
  'à': 0x85,
  'À': 0xb7,
  'â': 0x83,
  'Â': 0xb6,
  'ä': 0x84,
  'Ä': 0x8e,
  'ç': 0x87,
  'Ç': 0x80,
  'ù': 0x97,
  'Ù': 0xeb,
  'û': 0x96,
  'Û': 0xea,
  'ü': 0x81,
  'Ü': 0x9a,
  'î': 0x8c,
  'Î': 0xd7,
  'ï': 0x8b,
  'Ï': 0xd8,
  'ô': 0x93,
  'Ô': 0xe2,
  'ö': 0x94,
  'Ö': 0x99,
  '°': 0xf8,
  '£': 0x9c,
  '·': 0xfa,
  '→': 0x2d,
  '➤': 0x3e,
  '✓': 0x56,
  '⚠': 0x21,
  '’': 0x27,
  '‘': 0x27,
  '«': 0xae,
  '»': 0xaf,
  '–': 0x2d,
  '—': 0x2d,
  '…': 0x2e,
};

function encodeCp858(text: string): number[] {
  const normalized = text
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/\u00a0/g, ' ');
  const bytes: number[] = [];
  for (const ch of normalized) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code <= 0x7e) {
      bytes.push(code);
    } else if (code === 0x0a) {
      bytes.push(0x0a);
    } else if (CP858_MAP[ch] !== undefined) {
      bytes.push(CP858_MAP[ch]);
    } else {
      // Strip diacritics fallback
      const stripped = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const sCode = stripped ? stripped.charCodeAt(0) : 0x20;
      bytes.push(sCode >= 0x20 && sCode <= 0x7e ? sCode : 0x3f);
    }
  }
  return bytes;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function wrapText(text: string, maxLen: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (clean.length <= maxLen) return [clean];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxLen) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

class EscPosBuilder {
  private buf: number[] = [];
  private readonly cols: number;

  constructor(paperWidth: '80mm' | '58mm' = '80mm') {
    this.cols = paperWidth === '58mm' ? 32 : 48;
    // ESC @ (init) + ESC t 19 (select CP858 Euro page)
    this.buf.push(0x1b, 0x40, 0x1b, 0x74, 19);
  }

  align(mode: 'left' | 'center' | 'right'): this {
    const n = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    this.buf.push(0x1b, 0x61, n);
    return this;
  }

  bold(on: boolean): this {
    this.buf.push(0x1b, 0x45, on ? 1 : 0);
    return this;
  }

  invert(on: boolean): this {
    this.buf.push(0x1d, 0x42, on ? 1 : 0);
    return this;
  }

  size(widthMult: 1 | 2 | 3 = 1, heightMult: 1 | 2 | 3 = 1): this {
    const w = Math.max(0, Math.min(7, widthMult - 1));
    const h = Math.max(0, Math.min(7, heightMult - 1));
    this.buf.push(0x1d, 0x21, (w << 4) | h);
    return this;
  }

  text(str: string): this {
    this.buf.push(...encodeCp858(str));
    return this;
  }

  line(str: string = ''): this {
    if (str) {
      this.text(str);
    }
    this.buf.push(0x0a);
    return this;
  }

  wrappedLines(str: string, indent: string = ''): this {
    const width = Math.max(12, this.cols - indent.length);
    for (const part of wrapText(str, width)) {
      this.line(`${indent}${part}`);
    }
    return this;
  }

  twoCol(left: string, right: string): this {
    const cleanRight = right.trim();
    const maxLeft = Math.max(8, this.cols - cleanRight.length - 1);
    const wrapped = wrapText(left, maxLeft);
    for (let i = 0; i < wrapped.length - 1; i++) {
      this.line(wrapped[i]);
    }
    const lastLeft = wrapped[wrapped.length - 1] || '';
    const spaces = Math.max(1, this.cols - lastLeft.length - cleanRight.length);
    this.line(`${lastLeft}${' '.repeat(spaces)}${cleanRight}`);
    return this;
  }

  sep(char: '-' | '=' = '-'): this {
    return this.line(char.repeat(this.cols));
  }

  feed(lines: number = 1): this {
    for (let i = 0; i < lines; i++) this.buf.push(0x0a);
    return this;
  }

  qrCode(data: string, moduleSize: number = 6): this {
    const payload = encodeCp858(data);
    const len = payload.length + 3;
    const pL = len & 0xff;
    const pH = (len >> 8) & 0xff;
    // Model 2
    this.buf.push(0x1d, 0x28, 0x6b, 4, 0, 0x31, 0x41, 50, 0);
    // Size
    this.buf.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x43, Math.max(3, Math.min(8, moduleSize)));
    // Error correction M
    this.buf.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x45, 49);
    // Store data
    this.buf.push(0x1d, 0x28, 0x6b, pL, pH, 0x31, 0x50, 0x30, ...payload);
    // Print QR
    this.buf.push(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30);
    this.feed(1);
    return this;
  }

  cut(): this {
    this.feed(3);
    // GS V 66 0 (partial cut with feed)
    this.buf.push(0x1d, 0x56, 0x42, 0x00);
    return this;
  }

  openDrawer(): this {
    // ESC p m t1 t2
    this.buf.push(0x1b, 0x70, 0x00, 0x19, 0xfa);
    return this;
  }

  toBase64(): string {
    return uint8ToBase64(new Uint8Array(this.buf));
  }
}

export interface EscposEncodeOptions {
  paperWidth?: '80mm' | '58mm';
  cutPaper?: boolean;
  openCashDrawer?: boolean;
}

const fmtEur = (n: number): string => `${n.toFixed(2).replace('.', ',')} €`;

export function encodeSnackTicketEscpos(
  order: CompletedOrder,
  config: TicketCustomizationConfig,
  options?: EscposEncodeOptions
): string {
  const width = options?.paperWidth || config.paperWidth || '80mm';
  const b = new EscPosBuilder(width);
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

  b.align('center')
    .bold(true)
    .size(2, 2)
    .line(config.storeName || 'FERMYLAND')
    .size(1, 1)
    .bold(false)
    .wrappedLines(config.headerSubtitle || '')
    .wrappedLines(config.address || '')
    .line(`Tel : ${config.phone || ''}`)
    .line(`SIRET : ${config.siret || ''}`);

  if (config.tvaNumber) {
    b.line(`TVA : ${config.tvaNumber}`);
  }

  b.sep('=')
    .bold(true)
    .line('ESPACE SNACK & RESTAURATION')
    .size(2, 1)
    .line(`TICKET N° ${order.orderNumber}`)
    .size(1, 1)
    .bold(false)
    .line(`${formattedDate}${order.sellerName ? ` - ${order.sellerName}` : ''}`);

  if (order.pagerNumber) {
    b.feed(1)
      .invert(true)
      .bold(true)
      .size(2, 2)
      .line(` BIPPER #${order.pagerNumber} `)
      .size(1, 1)
      .invert(false)
      .bold(false);
  }

  b.align('left').sep('-').bold(true).twoCol('Designation', 'Total').bold(false);

  for (const it of order.items) {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    const opts =
      visibleOpts.reduce((sum, o) => sum + o.extraPrice, 0) +
      getFormulaSelectionsExtra(it.formulaSelections);
    const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
    const linePrice = (unitPrice + opts) * it.quantity;
    const isBw = isBilletwebScannedItem(it, order.paymentMethod);

    b.bold(true).twoCol(`${it.quantity}x ${it.product.name}`, fmtEur(linePrice)).bold(false);
    if (isBw) {
      b.wrappedLines(
        `OK Billetweb${it.billetwebBarcode ? ` #${it.billetwebBarcode}` : ''} (prepaye)`,
        '  '
      );
    }
    if (it.formulaSelections?.length) {
      for (const c of it.formulaSelections) {
        const extra = c.extraPrice && c.extraPrice > 0 ? ` (+${fmtEur(c.extraPrice)})` : '';
        b.wrappedLines(`- ${c.stepTitle}: ${c.productName}${extra}`, '  ');
      }
    }
    if (visibleOpts.length) {
      for (const o of visibleOpts) {
        const extra = o.extraPrice > 0 ? ` (${fmtEur(o.extraPrice)})` : '';
        b.wrappedLines(`+ ${o.optionName}${extra}`, '  ');
      }
    }
    if (it.notes) {
      b.wrappedLines(`Note: ${it.notes}`, '  ');
    }
  }

  b.sep('-');
  if (discountVal > 0) {
    b.twoCol('Sous-total brut :', fmtEur(subtotalBeforeDiscount));
    b.bold(true)
      .twoCol(
        `Remise${order.discountName ? ` (${order.discountName})` : ''} :`,
        `-${fmtEur(discountVal)}`
      )
      .bold(false)
      .sep('-');
  }

  b.bold(true).size(1, 2).twoCol('TOTAL TTC :', fmtEur(receiptTotal)).size(1, 1).bold(false);

  const paymentLabel =
    breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal === 0
      ? 'PAYE EN LIGNE (BILLETWEB)'
      : order.paymentMethod === 'mixte' && order.splitPayments?.length
      ? order.splitPayments.map((sp) => `${sp.method.toUpperCase()} ${fmtEur(sp.amount)}`).join('+')
      : order.paymentMethod.toUpperCase();

  b.twoCol('Reglement :', paymentLabel);
  if (order.amountTendered && order.amountTendered > order.total) {
    b.twoCol('Especes recues :', fmtEur(order.amountTendered));
    b.twoCol('Rendu monnaie :', fmtEur(order.changeGiven || 0));
  }

  if (config.showVatDetails) {
    b.sep('-')
      .twoCol('Base HT (TVA 10%):', fmtEur(receiptTotal / 1.1))
      .twoCol('Montant TVA :', fmtEur(receiptTotal - receiptTotal / 1.1));
  }

  b.sep('=').align('center');
  if (config.footerMessage) b.wrappedLines(config.footerMessage);
  if (config.website) b.line(config.website);
  b.line(`REF SNK-${order.orderNumber}`);

  if (options?.openCashDrawer) b.openDrawer();
  if (options?.cutPaper !== false) b.cut();
  return b.toBase64();
}

export function encodeBilletterieTicketEscpos(
  order: CompletedOrder,
  config: TicketCustomizationConfig,
  options?: EscposEncodeOptions
): string {
  const width = options?.paperWidth || config.paperWidth || '80mm';
  const b = new EscPosBuilder(width);
  const formattedDate = new Date(order.timestamp).toLocaleDateString('fr-FR');
  const formattedTime = new Date(order.timestamp).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const totalTickets = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const breakdown = computeOrderRevenueBreakdown(order);
  const receiptTotal = breakdown.consolidatedRevenue;

  b.align('center')
    .bold(true)
    .size(2, 2)
    .line(config.storeName || 'FERMYLAND')
    .size(1, 1)
    .line('BILLETTERIE OFFICIELLE')
    .bold(false)
    .wrappedLines(`${config.address} - Tel: ${config.phone}`)
    .sep('=')
    .invert(true)
    .bold(true)
    .line(" PASSE D'ENTREE DU PARC ")
    .invert(false)
    .line(`COMMANDE N° ${order.orderNumber}`)
    .bold(false)
    .line(`Le ${formattedDate} a ${formattedTime}${order.sellerName ? ` - ${order.sellerName}` : ''}`)
    .align('left')
    .sep('-')
    .bold(true)
    .line('TITRES D ACCES VALIDES :')
    .bold(false);

  for (const it of order.items) {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    const opts =
      visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
      getFormulaSelectionsExtra(it.formulaSelections);
    const unitPrice = getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod);
    const lineTotal = (unitPrice + opts) * it.quantity;

    b.bold(true).twoCol(`${it.quantity}x ${it.product.name}`, fmtEur(lineTotal)).bold(false);
    for (const o of visibleOpts) {
      b.wrappedLines(`+ ${o.optionName}`, '  ');
    }
    if (it.billetwebBarcode || isBilletwebScannedItem(it, order.paymentMethod)) {
      b.wrappedLines(
        `OK Billetweb${it.billetwebBarcode ? `: ${it.billetwebBarcode}` : ''}`,
        '  '
      );
    } else {
      b.line(`  Valable ${config.ticketValidityDays || 1} journee(s)`);
    }
  }

  b.sep('-')
    .bold(true)
    .size(1, 2)
    .twoCol('TOTAL PAYE :', fmtEur(receiptTotal))
    .size(1, 1)
    .bold(false)
    .twoCol('Nombre de titres :', `${totalTickets} billet(s)`);

  if (config.ticketShowQrCode !== false) {
    const qrRef = `TKT-${order.orderNumber}-${new Date(order.timestamp).getTime().toString().slice(-4)}`;
    b.feed(1)
      .align('center')
      .qrCode(qrRef, 6)
      .bold(true)
      .line(qrRef)
      .bold(false)
      .line("Presentez ce QR Code au controle d'acces");
  }

  b.sep('=').align('center');
  if (config.ticketLegalMention) b.wrappedLines(config.ticketLegalMention);
  b.bold(true).line('Bonne journee a FERMYLAND !').bold(false);

  if (options?.openCashDrawer) b.openDrawer();
  if (options?.cutPaper !== false) b.cut();
  return b.toBase64();
}

export function encodeKitchenTicketEscpos(
  order: CompletedOrder,
  config: TicketCustomizationConfig,
  options?: EscposEncodeOptions
): string {
  const width = options?.paperWidth || config.paperWidth || '80mm';
  const b = new EscPosBuilder(width);
  const formattedTime = new Date(order.timestamp).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const kitchenItems = order.items.filter(
    (it) =>
      it.product.isSavory ||
      it.formulaSelections?.some((c) => c.isSavory) ||
      it.product.module === 'snack'
  );

  b.align('center')
    .bold(true)
    .line('*** BON DE COMMANDE CUISINE ***')
    .sep('=')
    .line('COMMANDE N°')
    .size(2, 2)
    .line(`#${order.orderNumber}`)
    .size(1, 1)
    .bold(false)
    .line(`Heure : ${formattedTime}${order.sellerName ? ` - ${order.sellerName}` : ''}`)
    .feed(1)
    .invert(true)
    .bold(true)
    .size(2, 2)
    .line(order.pagerNumber ? ` BIPPER #${order.pagerNumber} ` : ' A EMPORTER ')
    .size(1, 1)
    .invert(false)
    .bold(false)
    .align('left')
    .sep('=')
    .bold(true)
    .line('ARTICLES A PREPARER :')
    .bold(false)
    .feed(1);

  for (const it of kitchenItems) {
    const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
    b.bold(true).size(1, 2).wrappedLines(`${it.quantity}x ${it.product.name}`).size(1, 1).bold(false);
    if (it.formulaSelections?.length) {
      for (const c of it.formulaSelections) {
        b.bold(true).wrappedLines(`> ${c.stepTitle}: ${c.productName}`, '  ').bold(false);
      }
    }
    if (visibleOpts.length) {
      for (const o of visibleOpts) {
        b.bold(true).wrappedLines(`+ ${o.groupName}: ${o.optionName}`, '  ').bold(false);
      }
    }
    if (it.notes) {
      b.invert(true).wrappedLines(`CONSIGNE: ${it.notes}`, '  ').invert(false);
    }
    b.sep('-');
  }

  b.align('center')
    .bold(true)
    .line(`Total articles : ${kitchenItems.reduce((acc, it) => acc + it.quantity, 0)}`)
    .bold(false);

  if (options?.cutPaper !== false) b.cut();
  return b.toBase64();
}

export function encodeTestPageEscpos(
  printer: PrinterDeviceConfig,
  config: TicketCustomizationConfig
): string {
  const b = new EscPosBuilder(printer.paperWidth || '80mm');
  const now = new Date().toLocaleString('fr-FR');
  b.align('center')
    .bold(true)
    .size(2, 2)
    .line(config.storeName || 'FERMYLAND')
    .size(1, 1)
    .line('TEST IMPRESSION WI-FI DIRECTE')
    .bold(false)
    .sep('=')
    .align('left')
    .twoCol('Imprimante :', printer.name)
    .twoCol('Poste :', printer.id.toUpperCase())
    .twoCol('Adresse IP :', printer.ipAddress || '-')
    .twoCol('Port TCP :', String(printer.port || 9100))
    .twoCol('Bobine :', printer.paperWidth)
    .twoCol('Date test :', now)
    .sep('=')
    .align('center')
    .bold(true)
    .line('CONNEXION PASSERELLE WI-FI OK !')
    .bold(false)
    .line('Aucune boite de dialogue requise.');

  if (printer.openCashDrawer) b.openDrawer();
  if (printer.cutPaper !== false) b.cut();
  return b.toBase64();
}

export function encodeOrderForPrinterTarget(
  target: PrinterTarget,
  order: CompletedOrder,
  config: TicketCustomizationConfig,
  printer?: PrinterDeviceConfig
): string {
  const opts: EscposEncodeOptions = {
    paperWidth: printer?.paperWidth || config.paperWidth || '80mm',
    cutPaper: printer?.cutPaper !== false,
    openCashDrawer: Boolean(printer?.openCashDrawer),
  };
  if (target === 'billetterie') return encodeBilletterieTicketEscpos(order, config, opts);
  if (target === 'kitchen') return encodeKitchenTicketEscpos(order, config, opts);
  return encodeSnackTicketEscpos(order, config, opts);
}
