import type {
  CompletedOrder,
  FormulaStep,
  OrderItem,
  Product,
  SelectedFormulaChoice,
} from '../types.ts';

/**
 * Returns the configured supplement TTC (>= 0) for a given product inside a FormulaStep.
 */
export function getFormulaStepProductExtra(
  step?: FormulaStep | null,
  productId?: string
): number {
  if (!step || !productId || !step.productSupplements) return 0;
  const raw = Number(step.productSupplements[productId]);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.round(raw * 100) / 100;
}

/**
 * Sums all positive supplements from chosen formula steps on an OrderItem.
 */
export function getFormulaSelectionsExtra(
  formulaSelections?: SelectedFormulaChoice[]
): number {
  if (!Array.isArray(formulaSelections) || formulaSelections.length === 0) return 0;
  return formulaSelections.reduce((sum, choice) => {
    const extra = Number(choice?.extraPrice);
    return sum + (Number.isFinite(extra) && extra > 0 ? extra : 0);
  }, 0);
}

/**
 * Sums all unit extras on an OrderItem (paid options + paid formula step supplements).
 */
export function getOrderItemUnitExtras(item: OrderItem): number {
  const optionsExtra =
    item.selectedOptions?.reduce((sum, opt) => sum + (opt?.extraPrice || 0), 0) || 0;
  const formulaExtra = getFormulaSelectionsExtra(item.formulaSelections);
  return optionsExtra + formulaExtra;
}

export interface OrderRevenueBreakdown {
  onSiteSnackRevenue: number;
  onSiteBilletterieRevenue: number;
  billetwebScannedRevenue: number;
  totalBilletterieRevenue: number;
  consolidatedRevenue: number;
  onSitePaidTotal: number;
  onSiteSnackUnits: number;
  onSiteBilletterieUnits: number;
  billetwebScannedUnits: number;
  seasonPassEntriesUnits: number;
}

export interface OrdersRevenueSummary extends OrderRevenueBreakdown {
  totalOrdersCount: number;
  onSiteBilletterieOrdersCount: number;
  billetwebOrdersCount: number;
  seasonPassOrdersCount: number;
  snackOrdersCount: number;
}

/**
 * Returns true when an OrderItem comes from a scanned Season Pass entrance.
 */
export function isSeasonPassScannedItem(
  item: OrderItem,
  orderPaymentMethod?: string
): boolean {
  if (item.seasonPassId || item.seasonPassNumber) {
    return true;
  }
  if (item.product?.id === 'entree-pass-saison') {
    return true;
  }
  if (orderPaymentMethod === 'pass_saison' && item.product?.module === 'billetterie') {
    return true;
  }
  return false;
}

/**
 * Returns true when an OrderItem comes from a scanned Billetweb ticket.
 */
export function isBilletwebScannedItem(
  item: OrderItem,
  orderPaymentMethod?: string
): boolean {
  if (isSeasonPassScannedItem(item, orderPaymentMethod)) {
    return false;
  }
  if (item.billetwebBarcode || item.billetwebAttendeeId) {
    return true;
  }
  if (item.product?.id?.startsWith('bw-')) {
    return true;
  }
  if (
    orderPaymentMethod === 'billetweb' &&
    item.product?.module === 'billetterie'
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves the facial tariff of a scanned Billetweb ticket for receipts, invoices, and analytics,
 * even though `item.product.price` is kept at 0 € in the POS cart.
 */
export function getBilletwebItemUnitTariff(
  item: OrderItem,
  catalogProducts?: Product[]
): number {
  if (typeof item.billetwebPrice === 'number' && Number.isFinite(item.billetwebPrice)) {
    return Math.max(0, item.billetwebPrice);
  }
  if (item.product && item.product.price > 0) {
    return item.product.price;
  }
  if (catalogProducts && catalogProducts.length > 0 && item.product?.name) {
    const cleanName = item.product.name
      .replace(/\s*\(billetweb\)\s*$/i, '')
      .trim()
      .toLowerCase();
    if (!/gratuit|invit/i.test(cleanName)) {
      const matched = catalogProducts.find(
        (p) =>
          p.module === 'billetterie' &&
          (p.id === item.product.id || p.name.trim().toLowerCase() === cleanName)
      );
      if (matched && matched.price > 0) {
        return matched.price;
      }
    }
  }
  return 0;
}

/**
 * Returns the unit price to display on receipts, invoices, and sales analytics.
 * - For scanned Billetweb tickets: returns the Billetweb facial tariff.
 * - For on-site products: returns `item.product.price`.
 */
export function getEffectiveReceiptUnitPrice(
  item: OrderItem,
  catalogProducts?: Product[],
  orderPaymentMethod?: string
): number {
  if (isBilletwebScannedItem(item, orderPaymentMethod)) {
    return getBilletwebItemUnitTariff(item, catalogProducts);
  }
  return item.product?.price ?? 0;
}

/**
 * Computes the exact revenue split for a single order between:
 * - On-site Snack sales (`onSiteSnackRevenue`)
 * - On-site Billetterie sales (`onSiteBilletterieRevenue`)
 * - Scanned Billetweb tickets (`billetwebScannedRevenue`)
 */
export function computeOrderRevenueBreakdown(
  order: CompletedOrder,
  catalogProducts?: Product[]
): OrderRevenueBreakdown {
  const items = Array.isArray(order.items) ? order.items : [];

  let rawOnSiteSnack = 0;
  let rawOnSiteBilletterie = 0;
  let billetwebScannedRevenue = 0;

  let onSiteSnackUnits = 0;
  let onSiteBilletterieUnits = 0;
  let billetwebScannedUnits = 0;
  let seasonPassEntriesUnits = 0;

  for (const item of items) {
    const qty = item.quantity || 0;
    const optsExtra = getOrderItemUnitExtras(item);

    if (isSeasonPassScannedItem(item, order.paymentMethod)) {
      seasonPassEntriesUnits += qty;
    } else if (isBilletwebScannedItem(item, order.paymentMethod)) {
      const bwUnit = getBilletwebItemUnitTariff(item, catalogProducts);
      billetwebScannedRevenue += (bwUnit + optsExtra) * qty;
      billetwebScannedUnits += qty;
    } else if (item.product?.module === 'billetterie') {
      rawOnSiteBilletterie += ((item.product.price || 0) + optsExtra) * qty;
      onSiteBilletterieUnits += qty;
    } else {
      rawOnSiteSnack += ((item.product?.price || 0) + optsExtra) * qty;
      onSiteSnackUnits += qty;
    }
  }

  const rawOnSiteSubtotal = rawOnSiteSnack + rawOnSiteBilletterie;

  let onSitePaidTotal = order.total || 0;
  if (
    (order.paymentMethod === 'billetweb' || order.paymentMethod === 'pass_saison') &&
    rawOnSiteSubtotal === 0
  ) {
    onSitePaidTotal = 0;
  }

  let onSiteSnackRevenue = 0;
  let onSiteBilletterieRevenue = 0;

  if (rawOnSiteSubtotal > 0) {
    const ratio = onSitePaidTotal / rawOnSiteSubtotal;
    onSiteSnackRevenue = rawOnSiteSnack * ratio;
    onSiteBilletterieRevenue = rawOnSiteBilletterie * ratio;
  } else if (onSitePaidTotal > 0) {
    if (order.module === 'billetterie') {
      onSiteBilletterieRevenue = onSitePaidTotal;
    } else {
      onSiteSnackRevenue = onSitePaidTotal;
    }
  }

  const totalBilletterieRevenue = onSiteBilletterieRevenue + billetwebScannedRevenue;
  const consolidatedRevenue = onSiteSnackRevenue + totalBilletterieRevenue;

  return {
    onSiteSnackRevenue,
    onSiteBilletterieRevenue,
    billetwebScannedRevenue,
    totalBilletterieRevenue,
    consolidatedRevenue,
    onSitePaidTotal,
    onSiteSnackUnits,
    onSiteBilletterieUnits,
    billetwebScannedUnits,
    seasonPassEntriesUnits,
  };
}

/**
 * Aggregates revenue breakdowns across multiple orders (automatically skipping refunded orders).
 */
export function computeOrdersRevenueSummary(
  orders: CompletedOrder[],
  catalogProducts?: Product[]
): OrdersRevenueSummary {
  const summary: OrdersRevenueSummary = {
    onSiteSnackRevenue: 0,
    onSiteBilletterieRevenue: 0,
    billetwebScannedRevenue: 0,
    totalBilletterieRevenue: 0,
    consolidatedRevenue: 0,
    onSitePaidTotal: 0,
    onSiteSnackUnits: 0,
    onSiteBilletterieUnits: 0,
    billetwebScannedUnits: 0,
    seasonPassEntriesUnits: 0,
    totalOrdersCount: 0,
    onSiteBilletterieOrdersCount: 0,
    billetwebOrdersCount: 0,
    seasonPassOrdersCount: 0,
    snackOrdersCount: 0,
  };

  for (const order of orders) {
    if (order.isRefunded) continue;
    summary.totalOrdersCount += 1;

    const b = computeOrderRevenueBreakdown(order, catalogProducts);
    summary.onSiteSnackRevenue += b.onSiteSnackRevenue;
    summary.onSiteBilletterieRevenue += b.onSiteBilletterieRevenue;
    summary.billetwebScannedRevenue += b.billetwebScannedRevenue;
    summary.totalBilletterieRevenue += b.totalBilletterieRevenue;
    summary.consolidatedRevenue += b.consolidatedRevenue;
    summary.onSitePaidTotal += b.onSitePaidTotal;
    summary.onSiteSnackUnits += b.onSiteSnackUnits;
    summary.onSiteBilletterieUnits += b.onSiteBilletterieUnits;
    summary.billetwebScannedUnits += b.billetwebScannedUnits;
    summary.seasonPassEntriesUnits += b.seasonPassEntriesUnits;

    const hasSeasonPass = order.items.some((it) =>
      isSeasonPassScannedItem(it, order.paymentMethod)
    );
    const hasBw = order.items.some((it) => isBilletwebScannedItem(it, order.paymentMethod));
    const hasOnSiteBilletterie = order.items.some(
      (it) =>
        !isSeasonPassScannedItem(it, order.paymentMethod) &&
        !isBilletwebScannedItem(it, order.paymentMethod) &&
        it.product?.module === 'billetterie'
    );
    const hasSnack = order.items.some(
      (it) =>
        !isSeasonPassScannedItem(it, order.paymentMethod) &&
        !isBilletwebScannedItem(it, order.paymentMethod) &&
        (it.product?.module || 'snack') === 'snack'
    );

    if (hasSeasonPass) summary.seasonPassOrdersCount += 1;
    if (hasBw) summary.billetwebOrdersCount += 1;
    if (hasOnSiteBilletterie) summary.onSiteBilletterieOrdersCount += 1;
    if (hasSnack) summary.snackOrdersCount += 1;
  }

  return summary;
}
