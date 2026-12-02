import PDFDocument from 'pdfkit';
import type {
  CompletedOrder,
  InvoiceDetails,
  SelectedOption,
  TicketCustomizationConfig,
} from '../types.ts';
import {
  computeOrderRevenueBreakdown,
  getEffectiveReceiptUnitPrice,
  getFormulaSelectionsExtra,
  isBilletwebScannedItem,
} from '../utils/orderRevenue.ts';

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

function getVisibleOptions(options?: SelectedOption[]): SelectedOption[] {
  if (!options || options.length === 0) return [];
  return options.filter((opt) => {
    if (!opt || !opt.optionName || !opt.optionName.trim()) return false;
    const normalized = opt.optionName.trim().toLowerCase();
    if (opt.extraPrice === 0 && SILENT_ZERO_OPTION_NAMES.has(normalized)) {
      return false;
    }
    return true;
  });
}

/**
 * Normalize typography characters so standard PDF WinAnsiEncoding renders every French
 * character, accent, and Euro sign cleanly without missing glyphs.
 */
function pdfSafe(input: string | number | undefined | null): string {
  if (input === undefined || input === null) return '';
  return String(input)
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u0153/g, 'oe')
    .replace(/\u0152/g, 'OE')
    .replace(/\u2026/g, '...')
    // Strip any emoji / astral plane symbols outside Latin-1 + WinAnsi common punctuation
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF€•–—«»]/g, '');
}

function formatMoney(amount: number): string {
  const safeVal = Number.isFinite(amount) ? amount : 0;
  return `${safeVal.toFixed(2).replace('.', ',')} €`;
}

function sanitizeHexColor(hex?: string): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return '#d97706';
}

function getImageDimensions(buf: Buffer): { width: number; height: number } | null {
  // PNG header: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offsets 16..23
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }

  // JPEG SOF0 / SOF2 markers
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      const segLen = buf.readUInt16BE(offset + 2);
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
        break;
      }
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }

  return null;
}

function extractPdfInvoiceLogo(
  logoUrl?: string,
  maxWidth = 155,
  maxHeight = 54
): { buffer: Buffer; renderedHeight: number } | null {
  if (!logoUrl || typeof logoUrl !== 'string') return null;
  const trimmed = logoUrl.trim();
  if (!trimmed || trimmed.length > 500000) return null;

  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) return null;

  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length < 16) return null;

    const dims = getImageDimensions(buffer);
    let renderedHeight = maxHeight;
    if (dims) {
      const scale = Math.min(maxWidth / dims.width, maxHeight / dims.height);
      renderedHeight = Math.max(16, Math.min(maxHeight, Math.round(dims.height * scale)));
    }
    return { buffer, renderedHeight };
  } catch {
    return null;
  }
}

function formatPaymentMethodLabel(order: CompletedOrder): string {
  if (order.paymentMethod === 'mixte') {
    if (order.splitPayments && order.splitPayments.length > 0) {
      const parts = order.splitPayments.map(
        (sp) => `${sp.method.toUpperCase()} (${sp.amount.toFixed(2).replace('.', ',')} €)`
      );
      return `Paiement Mixte : ${parts.join(' + ')}`;
    }
    return 'Paiement Mixte';
  }
  const map: Record<string, string> = {
    cb: 'Carte Bancaire (CB)',
    especes: 'Espèces',
    resto: 'Titres Restaurant',
    ancv: 'Chèques Vacances (ANCV)',
    billetweb: 'Billetweb (En ligne)',
  };
  return map[order.paymentMethod] || String(order.paymentMethod || '').toUpperCase();
}

export interface GenerateInvoicePdfInput {
  order: CompletedOrder;
  invoice: InvoiceDetails;
  config: TicketCustomizationConfig;
}

export async function generateInvoicePdfBuffer({
  order,
  invoice,
  config,
}: GenerateInvoicePdfInput): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: pdfSafe(`${config.invoiceTitle || 'FACTURE'} ${invoice.invoiceNumber}`),
          Author: pdfSafe(config.invoiceCompanyName || config.storeName || 'Facturation'),
          Subject: pdfSafe(`Facture ${invoice.invoiceNumber} - Ticket #${order.orderNumber}`),
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err: Error) => reject(err));

      const pageWidth = doc.page.width; // 595.28
      const pageHeight = doc.page.height; // 841.89
      const marginX = 40;
      const contentWidth = pageWidth - marginX * 2; // 515.28
      const rightEdge = pageWidth - marginX;

      const accentColor = sanitizeHexColor(config.invoiceAccentColor);
      const companyTitle = pdfSafe(
        (config.invoiceCompanyName || config.storeName || 'Établissement').trim()
      );
      const invoiceHeaderTitle = pdfSafe((config.invoiceTitle || 'FACTURE ACQUITTÉE').trim());
      const showVat = config.invoiceShowVatBreakdown !== false;

      const orderDate = order.timestamp ? new Date(order.timestamp) : new Date();
      const formattedDate = pdfSafe(
        orderDate.toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      );

      let cursorY = 40;

      // ======================================================================
      // 1. HEADER (COMPANY DETAILS LEFT / INVOICE NUMBER & DATE RIGHT)
      // ======================================================================
      const leftColWidth = 295;
      const rightColWidth = 205;
      const rightColX = rightEdge - rightColWidth;

      let leftY = cursorY;
      const invoiceLogo = extractPdfInvoiceLogo(config.invoiceLogoUrl, 155, 54);
      if (invoiceLogo) {
        try {
          doc.image(invoiceLogo.buffer, marginX, leftY, { fit: [155, 54] });
          leftY += invoiceLogo.renderedHeight + 8;
        } catch {
          // Ignore malformed image data so PDF generation always succeeds
        }
      }

      doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a');
      doc.text(companyTitle, marginX, leftY, { width: leftColWidth });
      leftY = doc.y + 2;

      if (config.headerSubtitle?.trim()) {
        doc.font('Helvetica').fontSize(9.5).fillColor('#64748b');
        doc.text(pdfSafe(config.headerSubtitle.trim()), marginX, leftY, { width: leftColWidth });
        leftY = doc.y + 4;
      }

      const companyLines: string[] = [];
      if (config.address?.trim()) companyLines.push(pdfSafe(config.address.trim()));
      const contactParts: string[] = [];
      if (config.phone?.trim()) contactParts.push(`Tél : ${pdfSafe(config.phone.trim())}`);
      if (config.email?.trim()) contactParts.push(`Email : ${pdfSafe(config.email.trim())}`);
      if (contactParts.length > 0) companyLines.push(contactParts.join(' · '));

      const legalParts: string[] = [];
      if (config.siret?.trim()) legalParts.push(`SIRET : ${pdfSafe(config.siret.trim())}`);
      if (config.tvaNumber?.trim()) legalParts.push(`N° TVA : ${pdfSafe(config.tvaNumber.trim())}`);
      if (legalParts.length > 0) companyLines.push(legalParts.join(' · '));

      if (companyLines.length > 0) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#334155');
        doc.text(companyLines.join('\n'), marginX, leftY, {
          width: leftColWidth,
          lineGap: 2,
        });
        leftY = doc.y;
      }

      let rightY = cursorY;
      doc.font('Helvetica-Bold').fontSize(16).fillColor(accentColor);
      doc.text(invoiceHeaderTitle, rightColX, rightY, {
        width: rightColWidth,
        align: 'right',
      });
      rightY = doc.y + 3;

      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#0f172a');
      doc.text(pdfSafe(`N° ${invoice.invoiceNumber}`), rightColX, rightY, {
        width: rightColWidth,
        align: 'right',
      });
      rightY = doc.y + 3;

      doc.font('Helvetica').fontSize(8.5).fillColor('#64748b');
      const refLine = order.sellerName
        ? `Date d'émission : ${formattedDate}\nRéf. Ticket : #${order.orderNumber} · Vendeur : ${order.sellerName}`
        : `Date d'émission : ${formattedDate}\nRéf. Ticket : #${order.orderNumber}`;
      doc.text(
        pdfSafe(refLine),
        rightColX,
        rightY,
        {
          width: rightColWidth,
          align: 'right',
          lineGap: 2,
        }
      );
      rightY = doc.y;

      cursorY = Math.max(leftY, rightY) + 14;

      // Accent horizontal rule
      doc
        .save()
        .moveTo(marginX, cursorY)
        .lineTo(rightEdge, cursorY)
        .lineWidth(2)
        .strokeColor(accentColor)
        .stroke()
        .restore();

      cursorY += 16;

      // ======================================================================
      // 2. CLIENT ("FACTURÉ À") & PAYMENT STATUS BOX
      // ======================================================================
      const displayClientName = pdfSafe(
        [invoice.customerFirstName?.trim(), invoice.customerLastName?.trim()]
          .filter(Boolean)
          .join(' ') ||
          invoice.customerName?.trim() ||
          'Client'
      );
      const displayClientEmail = pdfSafe(invoice.customerEmail?.trim() || '');
      const displayClientAddress = pdfSafe(invoice.customerAddress?.trim() || '');
      const paymentLabel = pdfSafe(formatPaymentMethodLabel(order));

      const clientColW = 280;
      const statusColW = 195;

      // Measure height needed inside client box
      doc.font('Helvetica-Bold').fontSize(11);
      let clientContentHeight = 14 + doc.heightOfString(displayClientName, { width: clientColW });
      if (displayClientEmail) {
        doc.font('Helvetica').fontSize(9);
        clientContentHeight += 3 + doc.heightOfString(displayClientEmail, { width: clientColW });
      }
      if (displayClientAddress) {
        doc.font('Helvetica').fontSize(8.5);
        clientContentHeight += 4 + doc.heightOfString(displayClientAddress, { width: clientColW });
      }

      const boxPaddingY = 12;
      const boxPaddingX = 14;
      const boxHeight = Math.max(66, clientContentHeight + boxPaddingY * 2);

      doc
        .save()
        .roundedRect(marginX, cursorY, contentWidth, boxHeight, 6)
        .fillAndStroke('#f8fafc', '#cbd5e1')
        .restore();

      let boxLeftY = cursorY + boxPaddingY;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748b');
      doc.text('FACTURÉ À :', marginX + boxPaddingX, boxLeftY, { width: clientColW });
      boxLeftY = doc.y + 3;

      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a');
      doc.text(displayClientName, marginX + boxPaddingX, boxLeftY, { width: clientColW });
      boxLeftY = doc.y + 2;

      if (displayClientEmail) {
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        doc.text(displayClientEmail, marginX + boxPaddingX, boxLeftY, { width: clientColW });
        boxLeftY = doc.y + 2;
      }

      if (displayClientAddress) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#475569');
        doc.text(displayClientAddress, marginX + boxPaddingX, boxLeftY, {
          width: clientColW,
          lineGap: 1.5,
        });
      }

      let boxRightY = cursorY + boxPaddingY;
      const boxRightX = rightEdge - boxPaddingX - statusColW;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#64748b');
      doc.text('STATUT DU RÈGLEMENT :', boxRightX, boxRightY, {
        width: statusColW,
        align: 'right',
      });
      boxRightY = doc.y + 3;

      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(order.isRefunded ? '#dc2626' : '#16a34a');
      doc.text(order.isRefunded ? 'ANNULÉE / REMBOURSÉE' : 'ACQUITTÉE', boxRightX, boxRightY, {
        width: statusColW,
        align: 'right',
      });
      boxRightY = doc.y + 3;

      doc.font('Helvetica').fontSize(8.5).fillColor('#475569');
      doc.text(`Mode : ${paymentLabel}`, boxRightX, boxRightY, {
        width: statusColW,
        align: 'right',
      });

      cursorY += boxHeight + 14;

      // ======================================================================
      // 3. INTRO TEXT (OPTIONAL)
      // ======================================================================
      if (config.invoiceIntroText?.trim()) {
        doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
        doc.text(pdfSafe(config.invoiceIntroText.trim()), marginX, cursorY, {
          width: contentWidth,
        });
        cursorY = doc.y + 10;
      }

      // ======================================================================
      // 4. ITEMS TABLE & ACCURATE VAT COMPUTATION
      // ======================================================================
      const colDescX = marginX + 8;
      const colDescW = showVat ? 245 : 300;
      const colQtyX = showVat ? marginX + 258 : marginX + 312;
      const colQtyW = 40;
      const colUnitX = showVat ? marginX + 302 : marginX + 356;
      const colUnitW = showVat ? 72 : 76;
      const colVatX = marginX + 378;
      const colVatW = 48;
      const colTotalX = showVat ? marginX + 430 : marginX + 435;
      const colTotalW = rightEdge - 8 - colTotalX;

      const drawTableHeader = (y: number): number => {
        const headerH = 24;
        doc.save().rect(marginX, y, contentWidth, headerH).fill('#f1f5f9').restore();
        doc
          .save()
          .moveTo(marginX, y + headerH)
          .lineTo(rightEdge, y + headerH)
          .lineWidth(1.2)
          .strokeColor('#cbd5e1')
          .stroke()
          .restore();

        const textY = y + 7;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#334155');
        doc.text('Désignation', colDescX, textY, { width: colDescW });
        doc.text('Qté', colQtyX, textY, { width: colQtyW, align: 'center' });
        if (showVat) {
          doc.text('P.U. HT', colUnitX, textY, { width: colUnitW, align: 'right' });
          doc.text('TVA', colVatX, textY, { width: colVatW, align: 'center' });
        } else {
          doc.text('P.U. TTC', colUnitX, textY, { width: colUnitW, align: 'right' });
        }
        doc.text('Total TTC', colTotalX, textY, { width: colTotalW, align: 'right' });

        return y + headerH;
      };

      cursorY = drawTableHeader(cursorY);

      const items = Array.isArray(order.items) ? order.items : [];
      const breakdown = computeOrderRevenueBreakdown(order);
      const invoiceTotalTTC = breakdown.consolidatedRevenue;

      const subtotalBeforeDiscount = items.reduce((acc, it) => {
        const visibleOpts = getVisibleOptions(it.selectedOptions);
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

      let totalHT = 0;
      let totalTVA = 0;
      const vatGroups = new Map<number, { baseHt: number; tva: number; ttc: number }>();

      for (const it of items) {
        const visibleOpts = getVisibleOptions(it.selectedOptions);
        const optsPrice =
          visibleOpts.reduce((s, o) => s + o.extraPrice, 0) +
          getFormulaSelectionsExtra(it.formulaSelections);
        const unitPriceTTC =
          getEffectiveReceiptUnitPrice(it, undefined, order.paymentMethod) + optsPrice;
        const rate = it.product.vatRate ?? 10;
        const unitPriceHT = unitPriceTTC / (1 + rate / 100);
        const lineGrossTTC = unitPriceTTC * it.quantity;
        const isBw = isBilletwebScannedItem(it, order.paymentMethod);
        const lineNetTTC = isBw ? lineGrossTTC : lineGrossTTC * onSiteDiscountRatio;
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

        const prodName = pdfSafe(it.product.name || 'Article');
        const formulaLines = (it.formulaSelections || []).map((c) => {
          const extraStr =
            c.extraPrice && c.extraPrice > 0 ? ` (+${formatMoney(c.extraPrice)})` : '';
          return pdfSafe(`• ${c.stepTitle ? `${c.stepTitle} : ` : ''}${c.productName}${extraStr}`);
        });
        const optionLines = visibleOpts.map((o) => {
          const extraStr = o.extraPrice > 0 ? ` (+${formatMoney(o.extraPrice)})` : '';
          return pdfSafe(`• ${o.groupName ? `${o.groupName} : ` : ''}${o.optionName}${extraStr}`);
        });
        const allSubLines = [...formulaLines, ...optionLines];
        const noteText = it.notes?.trim() ? pdfSafe(`Note : ${it.notes.trim()}`) : '';

        // Calculate row height
        doc.font('Helvetica-Bold').fontSize(9.5);
        let descHeight = doc.heightOfString(prodName, { width: colDescW });
        if (allSubLines.length > 0) {
          doc.font('Helvetica').fontSize(8);
          descHeight += 2 + doc.heightOfString(allSubLines.join('\n'), { width: colDescW });
        }
        if (noteText) {
          doc.font('Helvetica-Oblique').fontSize(8);
          descHeight += 2 + doc.heightOfString(noteText, { width: colDescW });
        }

        const rowPaddingY = 7;
        const rowHeight = Math.max(24, descHeight + rowPaddingY * 2);

        if (cursorY + rowHeight > pageHeight - 130) {
          doc.addPage();
          cursorY = drawTableHeader(40);
        }

        const rowTextY = cursorY + rowPaddingY;

        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a');
        doc.text(prodName, colDescX, rowTextY, { width: colDescW });
        let subY = doc.y;

        if (allSubLines.length > 0) {
          doc.font('Helvetica').fontSize(8).fillColor('#64748b');
          doc.text(allSubLines.join('\n'), colDescX, subY + 2, { width: colDescW });
          subY = doc.y;
        }

        if (noteText) {
          doc.font('Helvetica-Oblique').fontSize(8).fillColor('#92400e');
          doc.text(noteText, colDescX, subY + 2, { width: colDescW });
        }

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e293b');
        doc.text(String(it.quantity), colQtyX, rowTextY, { width: colQtyW, align: 'center' });

        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        if (showVat) {
          doc.text(formatMoney(unitPriceHT), colUnitX, rowTextY, {
            width: colUnitW,
            align: 'right',
          });
          doc.text(`${rate}%`, colVatX, rowTextY, { width: colVatW, align: 'center' });
        } else {
          doc.text(formatMoney(unitPriceTTC), colUnitX, rowTextY, {
            width: colUnitW,
            align: 'right',
          });
        }

        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a');
        doc.text(formatMoney(lineGrossTTC), colTotalX, rowTextY, {
          width: colTotalW,
          align: 'right',
        });

        cursorY += rowHeight;
        doc
          .save()
          .moveTo(marginX, cursorY)
          .lineTo(rightEdge, cursorY)
          .lineWidth(0.6)
          .strokeColor('#e2e8f0')
          .stroke()
          .restore();
      }

      cursorY += 16;

      // Ensure space for Totals + Footer
      if (cursorY > pageHeight - 210) {
        doc.addPage();
        cursorY = 45;
      }

      // ======================================================================
      // 5. VAT BREAKDOWN (LEFT) & GRAND TOTALS (RIGHT)
      // ======================================================================
      const totalsTopY = cursorY;
      let leftRecapBottomY = totalsTopY;

      if (showVat && vatGroups.size > 0) {
        const sortedRates = Array.from(vatGroups.entries()).sort((a, b) => a[0] - b[0]);
        const vatBoxW = 240;
        const vatBoxH = 26 + sortedRates.length * 14;

        doc
          .save()
          .roundedRect(marginX, totalsTopY, vatBoxW, vatBoxH, 5)
          .fillAndStroke('#f8fafc', '#e2e8f0')
          .restore();

        let vy = totalsTopY + 8;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b');
        doc.text('Récapitulatif TVA :', marginX + 10, vy, { width: vatBoxW - 20 });
        vy += 13;

        for (const [rate, vals] of sortedRates) {
          doc.font('Helvetica').fontSize(8).fillColor('#475569');
          doc.text(
            `TVA ${rate}% (Base HT : ${formatMoney(vals.baseHt)})`,
            marginX + 10,
            vy,
            { width: 155 }
          );
          doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a');
          doc.text(formatMoney(vals.tva), marginX + 165, vy, {
            width: vatBoxW - 175,
            align: 'right',
          });
          vy += 13;
        }

        leftRecapBottomY = totalsTopY + vatBoxH;
      }

      // Totals Table on the right
      const totalsBoxW = 235;
      const totalsBoxX = rightEdge - totalsBoxW;
      let ty = totalsTopY;

      const drawTotalLine = (label: string, val: string, isHighlightDiscount = false) => {
        doc
          .font(isHighlightDiscount ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9)
          .fillColor(isHighlightDiscount ? '#b45309' : '#334155');
        doc.text(pdfSafe(label), totalsBoxX + 6, ty, { width: 135 });
        doc
          .font(isHighlightDiscount ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9)
          .fillColor(isHighlightDiscount ? '#b45309' : '#0f172a');
        doc.text(pdfSafe(val), totalsBoxX + 141, ty, {
          width: totalsBoxW - 149,
          align: 'right',
        });
        ty += 16;
      };

      if (discountVal > 0) {
        drawTotalLine('Sous-total Brut TTC :', formatMoney(subtotalBeforeDiscount));
        drawTotalLine(
          `Remise${order.discountName ? ` (${order.discountName})` : ''} :`,
          `-${formatMoney(discountVal)}`,
          true
        );
      }

      if (showVat) {
        drawTotalLine('Total Net HT :', formatMoney(totalHT));
        drawTotalLine('Total TVA :', formatMoney(totalTVA));
      }

      if (breakdown.billetwebScannedRevenue > 0 && breakdown.onSitePaidTotal > 0) {
        drawTotalLine('Dont réglé sur Billetweb :', formatMoney(breakdown.billetwebScannedRevenue));
        drawTotalLine('Encaissé sur place :', formatMoney(breakdown.onSitePaidTotal));
      }

      // Grand Total Box
      ty += 2;
      const grandH = 30;
      doc.save().roundedRect(totalsBoxX, ty, totalsBoxW, grandH, 5).fill('#fef3c7').restore();
      doc
        .save()
        .moveTo(totalsBoxX, ty)
        .lineTo(rightEdge, ty)
        .lineWidth(2)
        .strokeColor(accentColor)
        .stroke()
        .restore();

      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a');
      doc.text('TOTAL NET TTC :', totalsBoxX + 10, ty + 9, { width: 125 });
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a');
      doc.text(formatMoney(invoiceTotalTTC), totalsBoxX + 135, ty + 8.5, {
        width: totalsBoxW - 145,
        align: 'right',
      });

      const rightTotalsBottomY = ty + grandH;
      cursorY = Math.max(leftRecapBottomY, rightTotalsBottomY) + 16;

      // ======================================================================
      // 6. OPTIONAL CLIENT REFERENCE / NOTES & BANK DETAILS (RIB / IBAN)
      // ======================================================================
      if (invoice.notes?.trim()) {
        const noteStr = pdfSafe(`Référence / Mention client : ${invoice.notes.trim()}`);
        doc.font('Helvetica').fontSize(8.5);
        const nh = doc.heightOfString(noteStr, { width: contentWidth - 20 }) + 14;
        if (cursorY + nh > pageHeight - 100) {
          doc.addPage();
          cursorY = 45;
        }
        doc.save().rect(marginX, cursorY, contentWidth, nh).fill('#f8fafc').restore();
        doc
          .save()
          .moveTo(marginX, cursorY)
          .lineTo(marginX, cursorY + nh)
          .lineWidth(3)
          .strokeColor(accentColor)
          .stroke()
          .restore();
        doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
        doc.text(noteStr, marginX + 10, cursorY + 7, { width: contentWidth - 20 });
        cursorY += nh + 10;
      }

      if (config.invoiceBankDetails?.trim()) {
        const bankStr = pdfSafe(config.invoiceBankDetails.trim());
        doc.font('Helvetica').fontSize(8.5);
        const bh = doc.heightOfString(bankStr, { width: contentWidth - 20 }) + 26;
        if (cursorY + bh > pageHeight - 95) {
          doc.addPage();
          cursorY = 45;
        }
        doc
          .save()
          .roundedRect(marginX, cursorY, contentWidth, bh, 5)
          .fillAndStroke('#f8fafc', '#94a3b8')
          .restore();
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#334155');
        doc.text('Coordonnées bancaires (RIB / IBAN) :', marginX + 10, cursorY + 7, {
          width: contentWidth - 20,
        });
        doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
        doc.text(bankStr, marginX + 10, cursorY + 19, { width: contentWidth - 20 });
        cursorY += bh + 12;
      }

      // ======================================================================
      // 7. FOOTER & LEGAL MENTIONS
      // ======================================================================
      const paymentTerms = pdfSafe(
        (
          config.invoicePaymentTerms ??
          'Facture acquittée comptant le jour même — Aucun escompte pour paiement anticipé.'
        ).trim()
      );
      const legalMentions = pdfSafe(
        (
          config.invoiceLegalMentions ??
          "En cas de retard de paiement, pénalité de 3 fois le taux d'intérêt légal et indemnité forfaitaire de 40 €."
        ).trim()
      );
      const customFooter = pdfSafe(
        (config.invoiceFooterText ?? config.footerMessage ?? '').trim()
      );
      const companyLine = pdfSafe(
        [
          companyTitle,
          config.address?.trim(),
          config.website?.trim(),
        ]
          .filter(Boolean)
          .join(' · ')
      );

      const footerStartY = Math.max(cursorY + 10, pageHeight - 108);
      if (footerStartY > pageHeight - 65) {
        doc.addPage();
        cursorY = 45;
      }
      const fy = footerStartY > pageHeight - 65 ? 45 : footerStartY;

      doc
        .save()
        .moveTo(marginX, fy)
        .lineTo(rightEdge, fy)
        .lineWidth(0.7)
        .strokeColor('#cbd5e1')
        .stroke()
        .restore();

      let fTextY = fy + 8;
      if (paymentTerms) {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475569');
        doc.text(paymentTerms, marginX, fTextY, { width: contentWidth, align: 'center' });
        fTextY = doc.y + 3;
      }
      if (legalMentions) {
        doc.font('Helvetica').fontSize(7).fillColor('#64748b');
        doc.text(legalMentions, marginX, fTextY, { width: contentWidth, align: 'center' });
        fTextY = doc.y + 3;
      }
      if (customFooter) {
        doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155');
        doc.text(customFooter, marginX, fTextY, { width: contentWidth, align: 'center' });
        fTextY = doc.y + 3;
      }
      doc.font('Helvetica').fontSize(7).fillColor('#64748b');
      doc.text(companyLine, marginX, fTextY, { width: contentWidth, align: 'center' });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
