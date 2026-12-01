import React, { useState, useMemo } from 'react';
import {
  CompletedOrder,
  PaymentMethodType,
  OrderItem,
  Product,
  ProductModule,
  SeasonPass,
} from '../../types';
import {
  computeOrderRevenueBreakdown,
  computeOrdersRevenueSummary,
  getEffectiveReceiptUnitPrice,
  getOrderItemUnitExtras,
  isBilletwebScannedItem,
  isSeasonPassScannedItem,
} from '../../utils/orderRevenue';
import { 
  Search, 
  Download, 
  Trash2, 
  Edit2, 
  Eye, 
  X, 
  Check, 
  Plus, 
  Minus, 
  RotateCcw, 
  Utensils, 
  Ticket, 
  Layers, 
  Calendar, 
  Clock, 
  Filter,
  Package,
  Receipt,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  BarChart2,
  Printer,
  Mail,
  Sliders,
  QrCode,
  Store,
  IdCard,
} from 'lucide-react';

interface SalesManagerProps {
  orders: CompletedOrder[];
  products?: Product[];
  seasonPasses?: SeasonPass[];
  onRefundOrder: (orderId: string) => void;
  onDeleteOrder: (orderId: string, replenishStock?: boolean) => void;
  onUpdateOrder: (updatedOrder: CompletedOrder) => void;
  onPrintOrder?: (order: CompletedOrder) => void;
  onSendInvoice?: (order: CompletedOrder) => void;
}

export type TimeRangeFilter = 'today' | 'yesterday' | 'week' | 'custom' | 'all';
export type SalesViewMode = 'tickets' | 'products' | 'supplements' | 'season_passes';
export type ProductChannelFilter = 'all' | 'sur_place' | 'billetweb' | 'pass_saison';
type ProductSortField =
  | 'name'
  | 'module'
  | 'channel'
  | 'quantitySold'
  | 'totalRevenue'
  | 'unitPrice'
  | 'orderCount'
  | 'sharePercent';
type SupplementSortField = 'optionName' | 'groupName' | 'module' | 'quantitySold' | 'totalRevenue' | 'unitExtraPrice' | 'orderCount' | 'sharePercent';

interface ProductSalesRow {
  rowKey: string;
  productId: string;
  name: string;
  module: ProductModule;
  channel: 'sur_place' | 'billetweb' | 'pass_saison';
  unitPrice: number;
  quantitySold: number;
  totalRevenue: number;
  orderCount: number;
  sharePercent: number;
}

interface SupplementSalesRow {
  key: string;
  optionId: string;
  optionName: string;
  groupName: string;
  module: ProductModule;
  unitExtraPrice: number;
  quantitySold: number;
  totalRevenue: number;
  orderCount: number;
  sharePercent: number;
}

export const SalesManager: React.FC<SalesManagerProps> = ({
  orders,
  products = [],
  seasonPasses = [],
  onRefundOrder,
  onDeleteOrder,
  onUpdateOrder,
  onPrintOrder,
  onSendInvoice,
}) => {
  const [viewMode, setViewMode] = useState<SalesViewMode>('tickets');
  const [search, setSearch] = useState('');
  const [filterPayment, setFilterPayment] = useState<string>('all');
  const [filterSeller, setFilterSeller] = useState<string>('all');
  const [selectedModule, setSelectedModule] = useState<'all' | ProductModule>('all');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('today');
  const [customStartDate, setCustomStartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [customEndDate, setCustomEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [inspectingOrder, setInspectingOrder] = useState<CompletedOrder | null>(null);
  const [editingOrder, setEditingOrder] = useState<CompletedOrder | null>(null);

  // Sorting & channel filter for products listing
  const [productSortField, setProductSortField] = useState<ProductSortField>('quantitySold');
  const [productSortDir, setProductSortDir] = useState<'asc' | 'desc'>('desc');
  const [productSearch, setProductSearch] = useState('');
  const [productChannelFilter, setProductChannelFilter] = useState<ProductChannelFilter>('all');

  // Sorting & search for paid supplements listing (extraPrice > 0)
  const [supplementSortField, setSupplementSortField] = useState<SupplementSortField>('quantitySold');
  const [supplementSortDir, setSupplementSortDir] = useState<'asc' | 'desc'>('desc');
  const [supplementSearch, setSupplementSearch] = useState('');

  const handleToggleProductSort = (field: ProductSortField) => {
    if (productSortField === field) {
      setProductSortDir(prev => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setProductSortField(field);
      setProductSortDir(field === 'name' || field === 'module' || field === 'channel' ? 'asc' : 'desc');
    }
  };

  const handleToggleSupplementSort = (field: SupplementSortField) => {
    if (supplementSortField === field) {
      setSupplementSortDir(prev => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSupplementSortField(field);
      setSupplementSortDir(field === 'optionName' || field === 'groupName' || field === 'module' ? 'asc' : 'desc');
    }
  };

  // Edit form state
  const [editTotal, setEditTotal] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethodType | 'mixte'>('cb');
  const [editNotes, setEditNotes] = useState('');
  const [editRefunded, setEditRefunded] = useState(false);
  const [editItems, setEditItems] = useState<OrderItem[]>([]);

  // Check if order falls in selected time window
  const isOrderInTimeRange = (orderTimestamp: string): boolean => {
    const orderDate = new Date(orderTimestamp);
    const now = new Date();

    if (timeRange === 'today') {
      return (
        orderDate.getFullYear() === now.getFullYear() &&
        orderDate.getMonth() === now.getMonth() &&
        orderDate.getDate() === now.getDate()
      );
    }

    if (timeRange === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      return (
        orderDate.getFullYear() === yesterday.getFullYear() &&
        orderDate.getMonth() === yesterday.getMonth() &&
        orderDate.getDate() === yesterday.getDate()
      );
    }

    if (timeRange === 'week') {
      // Past 7 rolling days from 00:00 7 days ago
      const sevenDaysAgo = new Date(now);
      sevenDaysAgo.setDate(now.getDate() - 7);
      sevenDaysAgo.setHours(0, 0, 0, 0);
      return orderDate.getTime() >= sevenDaysAgo.getTime();
    }

    if (timeRange === 'custom') {
      if (!customStartDate && !customEndDate) return true;
      const startMs = customStartDate ? new Date(`${customStartDate}T00:00:00`).getTime() : 0;
      const endMs = customEndDate ? new Date(`${customEndDate}T23:59:59.999`).getTime() : Infinity;
      const orderMs = orderDate.getTime();
      return orderMs >= startMs && orderMs <= endMs;
    }

    return true; // 'all'
  };

  // Filter orders by register (Snack vs Billetterie vs All) AND date range
  const moduleFilteredOrders = useMemo(() => {
    return orders.filter(o => {
      // 1. Time filter
      if (!isOrderInTimeRange(o.timestamp)) return false;

      // 2. Module filter (include mixed orders containing items of the selected module)
      if (selectedModule === 'all') return true;
      const hasMatchingItem = o.items.some(it => {
        const mod =
          isBilletwebScannedItem(it, o.paymentMethod) ||
          isSeasonPassScannedItem(it, o.paymentMethod)
            ? 'billetterie'
            : (it.product.module || 'snack');
        return mod === selectedModule;
      });
      if (hasMatchingItem) return true;
      if (o.items.length === 0 && o.module === selectedModule) return true;
      return false;
    });
  }, [orders, timeRange, customStartDate, customEndDate, selectedModule]);

  const activeOrders = useMemo(() => {
    return moduleFilteredOrders.filter(o => !o.isRefunded);
  }, [moduleFilteredOrders]);

  const revenueSummary = useMemo(() => {
    return computeOrdersRevenueSummary(activeOrders, products);
  }, [activeOrders, products]);

  const totalRevenue = useMemo(() => {
    if (selectedModule === 'snack') return revenueSummary.onSiteSnackRevenue;
    if (selectedModule === 'billetterie') return revenueSummary.totalBilletterieRevenue;
    return revenueSummary.consolidatedRevenue;
  }, [selectedModule, revenueSummary]);

  const totalTickets = activeOrders.length;
  const averageBasket = totalTickets > 0 ? totalRevenue / totalTickets : 0;

  // COMPREHENSIVE PRODUCT BREAKDOWN BY QUANTITY, CHANNEL (SUR PLACE vs BILLETWEB vs PASS SAISON) & REVENUE
  const { productSalesList, totalUnitsSold } = useMemo(() => {
    const map = new Map<string, {
      rowKey: string;
      productId: string;
      name: string;
      module: ProductModule;
      channel: 'sur_place' | 'billetweb' | 'pass_saison';
      unitPrice: number;
      quantitySold: number;
      totalRevenue: number;
      orderCount: number;
    }>();

    let totalUnits = 0;

    activeOrders.forEach(order => {
      const seenInOrder = new Set<string>();
      const orderBreakdown = computeOrderRevenueBreakdown(order, products);

      // Compute on-site discount ratio so discounted on-site orders match exact net revenue
      let rawOnSite = 0;
      order.items.forEach(it => {
        if (
          !isBilletwebScannedItem(it, order.paymentMethod) &&
          !isSeasonPassScannedItem(it, order.paymentMethod)
        ) {
          const opts = getOrderItemUnitExtras(it);
          rawOnSite += (it.product.price + opts) * it.quantity;
        }
      });
      const onSiteRatio =
        rawOnSite > 0 ? orderBreakdown.onSitePaidTotal / rawOnSite : 1;

      order.items.forEach(item => {
        const isSp = isSeasonPassScannedItem(item, order.paymentMethod);
        const isBw = !isSp && isBilletwebScannedItem(item, order.paymentMethod);
        const itemModule: ProductModule =
          isBw || isSp ? 'billetterie' : (item.product.module || 'snack');

        if (selectedModule !== 'all' && itemModule !== selectedModule) {
          return;
        }

        const channel: 'sur_place' | 'billetweb' | 'pass_saison' = isSp
          ? 'pass_saison'
          : isBw
          ? 'billetweb'
          : 'sur_place';
        const effectiveUnit = getEffectiveReceiptUnitPrice(item, products, order.paymentMethod);
        const optTotal = getOrderItemUnitExtras(item);
        const grossLine = (effectiveUnit + optTotal) * item.quantity;
        const itemRev = isSp ? 0 : isBw ? grossLine : grossLine * onSiteRatio;

        const baseId = item.product.id || item.product.name;
        const rowKey = `${channel}::${baseId}::${effectiveUnit.toFixed(2)}`;
        totalUnits += item.quantity;

        const existing = map.get(rowKey);
        if (existing) {
          existing.quantitySold += item.quantity;
          existing.totalRevenue += itemRev;
          if (!seenInOrder.has(rowKey)) {
            existing.orderCount += 1;
            seenInOrder.add(rowKey);
          }
        } else {
          map.set(rowKey, {
            rowKey,
            productId: item.product.id,
            name: item.product.name,
            module: itemModule,
            channel,
            unitPrice: effectiveUnit,
            quantitySold: item.quantity,
            totalRevenue: itemRev,
            orderCount: 1,
          });
          seenInOrder.add(rowKey);
        }
      });
    });

    const rows: ProductSalesRow[] = Array.from(map.values()).map(r => ({
      ...r,
      sharePercent: totalUnits > 0 ? (r.quantitySold / totalUnits) * 100 : 0
    }));

    return { productSalesList: rows, totalUnitsSold: totalUnits };
  }, [activeOrders, selectedModule, products]);

  // Filtered & Sorted Product Sales
  const displayedProductSales = useMemo(() => {
    const list = productSalesList.filter(p => {
      if (productChannelFilter !== 'all' && p.channel !== productChannelFilter) {
        return false;
      }
      return p.name.toLowerCase().includes(productSearch.toLowerCase());
    });

    const dir = productSortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      switch (productSortField) {
        case 'name':
          return dir * a.name.localeCompare(b.name, 'fr');
        case 'module':
          return dir * a.module.localeCompare(b.module, 'fr');
        case 'channel':
          return dir * a.channel.localeCompare(b.channel, 'fr');
        case 'quantitySold':
          return dir * (a.quantitySold - b.quantitySold) || b.totalRevenue - a.totalRevenue;
        case 'totalRevenue':
          return dir * (a.totalRevenue - b.totalRevenue) || b.quantitySold - a.quantitySold;
        case 'unitPrice':
          return dir * (a.unitPrice - b.unitPrice);
        case 'orderCount':
          return dir * (a.orderCount - b.orderCount);
        case 'sharePercent':
          return dir * (a.sharePercent - b.sharePercent);
        default:
          return 0;
      }
    });

    return list;
  }, [productSalesList, productSearch, productChannelFilter, productSortField, productSortDir]);

  // COMPREHENSIVE PAID SUPPLEMENTS BREAKDOWN (STRICTLY extraPrice > 0)
  const { supplementSalesList, totalSupplementsSold, totalSupplementsRevenue } = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        optionId: string;
        optionName: string;
        groupName: string;
        module: ProductModule;
        unitExtraPrice: number;
        quantitySold: number;
        totalRevenue: number;
        orderCount: number;
      }
    >();

    let totalUnits = 0;
    let totalSuppRev = 0;

    activeOrders.forEach(order => {
      const seenInOrder = new Set<string>();

      order.items.forEach(item => {
        const itemModule = item.product.module || 'snack';
        // Supplements apply strictly to Snack products
        if (itemModule !== 'snack') return;
        if (selectedModule === 'billetterie') return;

        if (item.selectedOptions && item.selectedOptions.length > 0) {
          item.selectedOptions.forEach(opt => {
            // STRICT FILTER: uniquement les options avec supplément tarifaire (> 0 €)
            if (!opt || !(opt.extraPrice > 0)) return;

            const key = `${itemModule}::${opt.groupId || opt.groupName}::${opt.optionId || opt.optionName}::${opt.extraPrice.toFixed(2)}`;
            const lineQty = item.quantity;
            const lineRev = opt.extraPrice * item.quantity;

            totalUnits += lineQty;
            totalSuppRev += lineRev;

            const existing = map.get(key);
            if (existing) {
              existing.quantitySold += lineQty;
              existing.totalRevenue += lineRev;
              if (!seenInOrder.has(key)) {
                existing.orderCount += 1;
                seenInOrder.add(key);
              }
            } else {
              map.set(key, {
                key,
                optionId: opt.optionId,
                optionName: opt.optionName,
                groupName: opt.groupName || 'Supplément',
                module: itemModule,
                unitExtraPrice: opt.extraPrice,
                quantitySold: lineQty,
                totalRevenue: lineRev,
                orderCount: 1,
              });
              seenInOrder.add(key);
            }
          });
        }

        if (item.formulaSelections && item.formulaSelections.length > 0) {
          item.formulaSelections.forEach(choice => {
            if (!choice || !(choice.extraPrice && choice.extraPrice > 0)) return;

            const grpLabel = `Formule · ${choice.stepTitle || item.product.name}`;
            const key = `${itemModule}::formula-step::${choice.stepId}::${choice.productId}::${choice.extraPrice.toFixed(2)}`;
            const lineQty = item.quantity;
            const lineRev = choice.extraPrice * item.quantity;

            totalUnits += lineQty;
            totalSuppRev += lineRev;

            const existing = map.get(key);
            if (existing) {
              existing.quantitySold += lineQty;
              existing.totalRevenue += lineRev;
              if (!seenInOrder.has(key)) {
                existing.orderCount += 1;
                seenInOrder.add(key);
              }
            } else {
              map.set(key, {
                key,
                optionId: choice.productId,
                optionName: choice.productName,
                groupName: grpLabel,
                module: itemModule,
                unitExtraPrice: choice.extraPrice,
                quantitySold: lineQty,
                totalRevenue: lineRev,
                orderCount: 1,
              });
              seenInOrder.add(key);
            }
          });
        }
      });
    });

    const rows: SupplementSalesRow[] = Array.from(map.values()).map(r => ({
      ...r,
      sharePercent: totalUnits > 0 ? (r.quantitySold / totalUnits) * 100 : 0,
    }));

    return {
      supplementSalesList: rows,
      totalSupplementsSold: totalUnits,
      totalSupplementsRevenue: totalSuppRev,
    };
  }, [activeOrders, selectedModule]);

  const displayedSupplementSales = useMemo(() => {
    const q = supplementSearch.trim().toLowerCase();
    const list = supplementSalesList.filter(
      s =>
        !q ||
        s.optionName.toLowerCase().includes(q) ||
        s.groupName.toLowerCase().includes(q)
    );

    const dir = supplementSortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      switch (supplementSortField) {
        case 'optionName':
          return dir * a.optionName.localeCompare(b.optionName, 'fr');
        case 'groupName':
          return dir * a.groupName.localeCompare(b.groupName, 'fr');
        case 'module':
          return dir * a.module.localeCompare(b.module, 'fr');
        case 'quantitySold':
          return dir * (a.quantitySold - b.quantitySold) || b.totalRevenue - a.totalRevenue;
        case 'totalRevenue':
          return dir * (a.totalRevenue - b.totalRevenue) || b.quantitySold - a.quantitySold;
        case 'unitExtraPrice':
          return dir * (a.unitExtraPrice - b.unitExtraPrice);
        case 'orderCount':
          return dir * (a.orderCount - b.orderCount);
        case 'sharePercent':
          return dir * (a.sharePercent - b.sharePercent);
        default:
          return 0;
      }
    });

    return list;
  }, [supplementSalesList, supplementSearch, supplementSortField, supplementSortDir]);

  const topProducts = useMemo(() => {
    return [...productSalesList].sort((a, b) => b.quantitySold - a.quantitySold).slice(0, 3);
  }, [productSalesList]);

  const distinctSellers = useMemo(() => {
    const set = new Set<string>();
    moduleFilteredOrders.forEach((o) => {
      if (o.sellerName?.trim()) set.add(o.sellerName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [moduleFilteredOrders]);

  // Filtered Tickets
  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase();
    return moduleFilteredOrders.filter(o => {
      const matchSearch = o.orderNumber.toString().includes(search) ||
        (o.pagerNumber && o.pagerNumber.toLowerCase().includes(q)) ||
        (o.sellerName && o.sellerName.toLowerCase().includes(q)) ||
        o.items.some(i => i.product.name.toLowerCase().includes(q)) ||
        o.items.some(i => i.billetwebBarcode && i.billetwebBarcode.toLowerCase().includes(q)) ||
        o.items.some(i => i.seasonPassNumber && i.seasonPassNumber.toLowerCase().includes(q)) ||
        o.items.some(i => i.seasonPassHolderName && i.seasonPassHolderName.toLowerCase().includes(q)) ||
        (o.notes && o.notes.toLowerCase().includes(q));

      let matchPayment = true;
      if (filterPayment === 'billetweb') {
        matchPayment =
          o.paymentMethod === 'billetweb' ||
          o.items.some(it => isBilletwebScannedItem(it, o.paymentMethod));
      } else if (filterPayment === 'pass_saison') {
        matchPayment =
          o.paymentMethod === 'pass_saison' ||
          o.items.some(it => isSeasonPassScannedItem(it, o.paymentMethod));
      } else if (filterPayment === 'sur_place') {
        const b = computeOrderRevenueBreakdown(o, products);
        matchPayment =
          b.onSitePaidTotal > 0 ||
          (!o.items.some(it => isBilletwebScannedItem(it, o.paymentMethod)) &&
            !o.items.some(it => isSeasonPassScannedItem(it, o.paymentMethod)));
      } else if (filterPayment !== 'all') {
        matchPayment = o.paymentMethod === filterPayment;
      }

      let matchSeller = true;
      if (filterSeller === '__none__') {
        matchSeller = !o.sellerName?.trim();
      } else if (filterSeller !== 'all') {
        matchSeller = (o.sellerName?.trim() || '') === filterSeller;
      }

      return matchSearch && matchPayment && matchSeller;
    });
  }, [moduleFilteredOrders, search, filterPayment, filterSeller, products]);

  // Season Pass Venues Analytics for the Selected Time Window
  const seasonPassAnalytics = useMemo(() => {
    const visitsInPeriod: Array<{
      visitId: string;
      timestamp: string;
      sellerName?: string;
      passId: string;
      passNumber: string;
      holderName: string;
      photoUrl?: string;
      totalVisitsAllTime: number;
    }> = [];

    const holderMap = new Map<
      string,
      {
        pass: SeasonPass;
        periodVisitsCount: number;
        lastVisitInPeriod: string;
      }
    >();

    seasonPasses.forEach((pass) => {
      const allVisits = Array.isArray(pass.visits) ? pass.visits : [];
      allVisits.forEach((v) => {
        if (!isOrderInTimeRange(v.timestamp)) return;
        visitsInPeriod.push({
          visitId: v.id,
          timestamp: v.timestamp,
          sellerName: v.sellerName,
          passId: pass.id,
          passNumber: pass.passNumber,
          holderName: `${pass.lastName.toUpperCase()} ${pass.firstName}`,
          photoUrl: pass.photoUrl,
          totalVisitsAllTime: allVisits.length,
        });

        const existing = holderMap.get(pass.id);
        if (existing) {
          existing.periodVisitsCount += 1;
          if (new Date(v.timestamp).getTime() > new Date(existing.lastVisitInPeriod).getTime()) {
            existing.lastVisitInPeriod = v.timestamp;
          }
        } else {
          holderMap.set(pass.id, {
            pass,
            periodVisitsCount: 1,
            lastVisitInPeriod: v.timestamp,
          });
        }
      });
    });

    visitsInPeriod.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const holderRanking = Array.from(holderMap.values()).sort(
      (a, b) =>
        b.periodVisitsCount - a.periodVisitsCount ||
        new Date(b.lastVisitInPeriod).getTime() - new Date(a.lastVisitInPeriod).getTime()
    );

    const activePassesCount = seasonPasses.filter((p) => p.status === 'active').length;

    return {
      visitsInPeriod,
      holderRanking,
      uniqueHoldersCount: holderRanking.length,
      activePassesCount,
    };
  }, [seasonPasses, timeRange, customStartDate, customEndDate]);

  const handleOpenEdit = (order: CompletedOrder) => {
    setEditingOrder(order);
    setEditTotal(order.total.toFixed(2));
    setEditPaymentMethod(order.paymentMethod);
    setEditNotes(order.notes || '');
    setEditRefunded(order.isRefunded || false);
    setEditItems(JSON.parse(JSON.stringify(order.items)));
  };

  const handleUpdateEditItemQty = (index: number, delta: number) => {
    setEditItems(prev => {
      const next = [...prev];
      const target = next[index];
      if (!target) return prev;
      const newQty = target.quantity + delta;
      if (newQty <= 0) {
        return next.filter((_, i) => i !== index);
      }
      next[index] = { ...target, quantity: newQty };
      return next;
    });
  };

  const handleRecalculateTotalFromItems = () => {
    const sub = editItems.reduce((acc, it) => {
      const optTotal = getOrderItemUnitExtras(it);
      return acc + (it.product.price + optTotal) * it.quantity;
    }, 0);
    const disc = editingOrder?.discountPercent ? (sub * editingOrder.discountPercent) / 100 : 0;
    setEditTotal(Math.max(0, sub - disc).toFixed(2));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;

    const newTotalNum = parseFloat(editTotal.replace(',', '.')) || 0;

    const updated: CompletedOrder = {
      ...editingOrder,
      items: editItems.length > 0 ? editItems : editingOrder.items,
      total: newTotalNum,
      paymentMethod: editPaymentMethod,
      notes: editNotes.trim() || undefined,
      isRefunded: editRefunded,
    };

    onUpdateOrder(updated);
    setEditingOrder(null);
  };

  // Export Tickets CSV
  const exportTicketsCSV = () => {
    const headers = [
      'Numero',
      'Caisse',
      'Vendeur',
      'Date',
      'Reglement',
      'Encaisse_Sur_Place_EUR',
      'CA_Billetweb_Scanne_EUR',
      'CA_Total_Consolide_EUR',
      'Statut',
      'Notes',
      'Articles',
    ];
    const rows = filteredOrders.map(o => {
      const b = computeOrderRevenueBreakdown(o, products);
      return [
        `#${o.orderNumber}`,
        o.module === 'billetterie' ? 'Billetterie' : 'Snack',
        `"${o.sellerName || ''}"`,
        new Date(o.timestamp).toLocaleString('fr-FR'),
        o.paymentMethod.toUpperCase(),
        b.onSitePaidTotal.toFixed(2),
        b.billetwebScannedRevenue.toFixed(2),
        b.consolidatedRevenue.toFixed(2),
        o.isRefunded ? 'Rembourse' : 'Valide',
        `"${o.notes || ''}"`,
        `"${o.items.map(i => `${i.quantity}x ${i.product.name}`).join('; ')}"`,
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(';'), ...rows.map(e => e.join(';'))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `ventes_tickets_${timeRange}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Product Sales Listing CSV
  const exportProductSalesCSV = () => {
    const headers = [
      'Rang',
      'Produit',
      'Module',
      'Canal_Vente',
      'Quantite_Vendue',
      'CA_Genere_EUR',
      'Prix_Unitaire_EUR',
      'Nombre_Tickets',
      'Part_Volume_Pct',
    ];
    const rows = displayedProductSales.map((p, idx) => [
      idx + 1,
      `"${p.name}"`,
      p.module === 'billetterie' ? 'Billetterie' : 'Snack',
      p.channel === 'pass_saison'
        ? 'Entree Pass Saison'
        : p.channel === 'billetweb'
        ? 'Scanne Billetweb'
        : 'Vendu sur place',
      p.quantitySold,
      p.totalRevenue.toFixed(2),
      p.unitPrice.toFixed(2),
      p.orderCount,
      p.sharePercent.toFixed(1) + '%'
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(';'), ...rows.map(e => e.join(';'))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `listing_produits_vendus_${timeRange}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Season Pass Visits CSV
  const exportSeasonPassVisitsCSV = () => {
    const headers = [
      'Date_Heure_Venue',
      'Numero_Pass',
      'Titulaire',
      'Controle_Par',
      'Cumul_Venues_Saison',
    ];
    const rows = seasonPassAnalytics.visitsInPeriod.map((v) => [
      new Date(v.timestamp).toLocaleString('fr-FR'),
      v.passNumber,
      `"${v.holderName}"`,
      `"${v.sellerName || ''}"`,
      v.totalVisitsAllTime,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `venues_pass_saison_${timeRange}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Paid Supplements Listing CSV
  const exportSupplementsCSV = () => {
    const headers = [
      'Rang',
      'Supplement',
      'Groupe_Options',
      'Caisse',
      'Quantite_Vendue',
      'CA_Supplements_EUR',
      'Prix_Supplement_Unitaire_EUR',
      'Nombre_Tickets',
      'Part_Volume_Pct',
    ];
    const rows = displayedSupplementSales.map((s, idx) => [
      idx + 1,
      `"${s.optionName}"`,
      `"${s.groupName}"`,
      s.module === 'billetterie' ? 'Billetterie' : 'Snack',
      s.quantitySold,
      s.totalRevenue.toFixed(2),
      s.unitExtraPrice.toFixed(2),
      s.orderCount,
      s.sharePercent.toFixed(1) + '%',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...rows.map(e => e.join(';'))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `listing_options_supplements_${timeRange}_${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderProductSortIcon = (field: ProductSortField) => {
    if (productSortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500 shrink-0" />;
    }
    return productSortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-amber-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
    );
  };

  const renderSupplementSortIcon = (field: SupplementSortField) => {
    if (supplementSortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-300 group-hover:text-slate-500 shrink-0" />;
    }
    return supplementSortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-amber-600 shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
    );
  };

  const productDropdownValue = `${productSortField}-${productSortDir}`;

  return (
    <div className="space-y-6">
      {/* Top action row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Analyse &amp; Historique des Ventes</h2>
          <p className="text-xs text-slate-500">
            Tickets de caisse, listing triable des produits par quantité et suivi dédié des options avec supplément
          </p>
        </div>

        <div className="flex items-center gap-2">
          {viewMode === 'tickets' && (
            <button
              onClick={exportTicketsCSV}
              disabled={filteredOrders.length === 0}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Exporter les tickets ({filteredOrders.length} CSV)</span>
            </button>
          )}
          {viewMode === 'products' && (
            <button
              onClick={exportProductSalesCSV}
              disabled={displayedProductSales.length === 0}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-amber-600" />
              <span>Exporter palmarès produits ({displayedProductSales.length} CSV)</span>
            </button>
          )}
          {viewMode === 'supplements' && (
            <button
              onClick={exportSupplementsCSV}
              disabled={displayedSupplementSales.length === 0}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-amber-600" />
              <span>Exporter suppléments ({displayedSupplementSales.length} CSV)</span>
            </button>
          )}
          {viewMode === 'season_passes' && (
            <button
              onClick={exportSeasonPassVisitsCSV}
              disabled={seasonPassAnalytics.visitsInPeriod.length === 0}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-xs whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span>
                Exporter venues Pass Saison ({seasonPassAnalytics.visitsInPeriod.length} CSV)
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Time Window Selector: Aujourd'hui, Hier, Cette semaine, Date personnalisée, Tout */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <Calendar className="w-4 h-4 text-amber-500" />
            <span>Période d'analyse :</span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setTimeRange('today')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                timeRange === 'today'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Aujourd'hui</span>
            </button>

            <button
              type="button"
              onClick={() => setTimeRange('yesterday')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                timeRange === 'yesterday'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>Hier</span>
            </button>

            <button
              type="button"
              onClick={() => setTimeRange('week')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                timeRange === 'week'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>Cette semaine (7j)</span>
            </button>

            <button
              type="button"
              onClick={() => setTimeRange('custom')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                timeRange === 'custom'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Date personnalisée</span>
            </button>

            <button
              type="button"
              onClick={() => setTimeRange('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                timeRange === 'all'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>Tout l'historique</span>
            </button>
          </div>
        </div>

        {/* Custom date range inputs */}
        {timeRange === 'custom' && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-700">Intervalle de dates :</span>
            <div className="flex items-center gap-2">
              <label className="text-slate-500 font-medium">Du</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono text-xs focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-500 font-medium">Au</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-mono text-xs focus:outline-none focus:border-amber-400"
              />
            </div>
            <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded font-mono">
              {filteredOrders.length} ticket{filteredOrders.length > 1 ? 's' : ''} trouvé{filteredOrders.length > 1 ? 's' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Register Selector Tabs: Snack vs Billetterie vs Global */}
      <div className="flex items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setSelectedModule('all')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
            selectedModule === 'all'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Rapport Global Consolidé</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedModule('snack');
            setProductChannelFilter('all');
            if (viewMode === 'season_passes') {
              setViewMode('tickets');
            }
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
            selectedModule === 'snack'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>Rapport Caisse Snack</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedModule('billetterie');
            if (viewMode === 'supplements') {
              setViewMode('tickets');
            }
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
            selectedModule === 'billetterie'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Ticket className="w-4 h-4" />
          <span>Rapport Caisse Billetterie</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Chiffre d'Affaires Net</span>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {totalRevenue.toFixed(2).replace('.', ',')} €
          </div>
          <span className="text-[10px] text-emerald-600 font-mono font-medium block">
            {selectedModule === 'all'
              ? 'Consolidé (Sur place + Billetweb)'
              : selectedModule === 'snack'
              ? 'Snack (Sur place)'
              : 'Billetterie (Sur place + Billetweb)'}
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Articles Vendus (Volume)</span>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-600 font-mono tabular-nums">
            {totalUnitsSold} <span className="text-xs text-slate-500 font-normal">unités</span>
          </div>
          <span className="text-[10px] text-slate-500 font-mono block">
            {productSalesList.length} lignes distinctes
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Tickets &amp; Panier Moyen</span>
          <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {averageBasket.toFixed(2).replace('.', ',')} €
          </div>
          <span className="text-[10px] text-slate-500 font-mono block">
            Sur {totalTickets} tickets validés
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1 shadow-xs">
          <span className="text-[11px] text-slate-500 font-medium">Article N°1 des Ventes</span>
          <div className="text-sm font-bold text-slate-900 truncate pt-0.5">
            {topProducts[0] ? topProducts[0].name : '—'}
          </div>
          <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-mono font-bold inline-block">
            {topProducts[0] ? `${topProducts[0].quantitySold} vendus (${topProducts[0].totalRevenue.toFixed(2).replace('.', ',')} €)` : 'Aucune vente'}
          </span>
        </div>
      </div>

      {/* ============================================================== */}
      {/* DIFFÉRENCIATION CA : BILLETS SUR PLACE vs SCANNÉS BILLETWEB    */}
      {/* ============================================================== */}
      {selectedModule !== 'snack' && (
        <div className="p-4 sm:p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>
                  Répartition du Chiffre d’Affaires : Billets vendus sur place vs Scannés Billetweb
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Les billets scannés sur Billetweb sont prépayés en ligne (masqués du panier caisse) et intégrés ici pour l’analyse de vos ventes.
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 shrink-0 self-start sm:self-auto tabular-nums">
              CA Billetterie Total : {revenueSummary.totalBilletterieRevenue.toFixed(2).replace('.', ',')} €
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Card 1: Billets vendus sur place */}
            <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>CA Billets vendus sur place</span>
                </span>
                {revenueSummary.totalBilletterieRevenue > 0 && (
                  <span className="text-[10px] font-mono font-bold text-emerald-700 bg-white px-1.5 py-0.5 rounded border border-emerald-200 tabular-nums">
                    {(
                      (revenueSummary.onSiteBilletterieRevenue /
                        revenueSummary.totalBilletterieRevenue) *
                      100
                    ).toFixed(0)}
                    %
                  </span>
                )}
              </div>
              <div className="text-xl font-extrabold text-emerald-900 font-mono tabular-nums">
                {revenueSummary.onSiteBilletterieRevenue.toFixed(2).replace('.', ',')} €
              </div>
              <div className="text-[11px] text-emerald-800/80 font-mono tabular-nums">
                {revenueSummary.onSiteBilletterieUnits} billet{revenueSummary.onSiteBilletterieUnits > 1 ? 's' : ''} encaissé{revenueSummary.onSiteBilletterieUnits > 1 ? 's' : ''} en caisse
              </div>
            </div>

            {/* Card 2: Billets scannés Billetweb */}
            <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/80 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-indigo-950 flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>CA Billets scannés Billetweb</span>
                </span>
                {revenueSummary.totalBilletterieRevenue > 0 && (
                  <span className="text-[10px] font-mono font-bold text-indigo-700 bg-white px-1.5 py-0.5 rounded border border-indigo-200 tabular-nums">
                    {(
                      (revenueSummary.billetwebScannedRevenue /
                        revenueSummary.totalBilletterieRevenue) *
                      100
                    ).toFixed(0)}
                    %
                  </span>
                )}
              </div>
              <div className="text-xl font-extrabold text-indigo-950 font-mono tabular-nums">
                {revenueSummary.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €
              </div>
              <div className="text-[11px] text-indigo-800/80 font-mono tabular-nums">
                {revenueSummary.billetwebScannedUnits} billet{revenueSummary.billetwebScannedUnits > 1 ? 's' : ''} scanné{revenueSummary.billetwebScannedUnits > 1 ? 's' : ''} (en ligne)
              </div>
            </div>

            {/* Card 3: Snack (when Global) OR Total Encaissé en Caisse vs Billetterie consolidée */}
            {selectedModule === 'all' ? (
              <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-amber-950 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>CA Caisse Snack (Sur place)</span>
                  </span>
                </div>
                <div className="text-xl font-extrabold text-amber-950 font-mono tabular-nums">
                  {revenueSummary.onSiteSnackRevenue.toFixed(2).replace('.', ',')} €
                </div>
                <div className="text-[11px] text-amber-800/80 font-mono tabular-nums">
                  Total encaissé sur place (Snack + Billets) :{' '}
                  <strong>{revenueSummary.onSitePaidTotal.toFixed(2).replace('.', ',')} €</strong>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>Total Billetterie Consolidé</span>
                  </span>
                </div>
                <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                  {revenueSummary.totalBilletterieRevenue.toFixed(2).replace('.', ',')} €
                </div>
                <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {revenueSummary.onSiteBilletterieUnits + revenueSummary.billetwebScannedUnits}{' '}
                  billet(s) au total (Sur place + Billetweb)
                </div>
              </div>
            )}
          </div>

          {revenueSummary.totalBilletterieRevenue > 0 && (
            <div className="space-y-1">
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300"
                  style={{
                    width: `${
                      (revenueSummary.onSiteBilletterieRevenue /
                        revenueSummary.totalBilletterieRevenue) *
                      100
                    }%`,
                  }}
                  title={`Vendus sur place : ${revenueSummary.onSiteBilletterieRevenue.toFixed(2)} €`}
                />
                <div
                  className="bg-indigo-600 h-full transition-all duration-300"
                  style={{
                    width: `${
                      (revenueSummary.billetwebScannedRevenue /
                        revenueSummary.totalBilletterieRevenue) *
                      100
                    }%`,
                  }}
                  title={`Scannés Billetweb : ${revenueSummary.billetwebScannedRevenue.toFixed(2)} €`}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  <span>Billets sur place</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 inline-block" />
                  <span>Billets scannés Billetweb</span>
                </span>
              </div>
            </div>
          )}
          {/* Season Pass Entries Strip inside Billetterie Overview */}
          <div className="p-3 rounded-xl bg-teal-50/60 border border-teal-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                <IdCard className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-teal-950 tabular-nums">
                  Entrées Pass Saison scannées sur la période :{' '}
                  <span className="font-mono font-black text-teal-800">
                    {Math.max(
                      revenueSummary.seasonPassEntriesUnits,
                      seasonPassAnalytics.visitsInPeriod.length
                    )}{' '}
                    venue(s)
                  </span>{' '}
                  <span className="text-[11px] font-medium text-teal-800/80">
                    ({seasonPassAnalytics.uniqueHoldersCount} abonné(s) distinct(s) · 0,00 € hors CA)
                  </span>
                </div>
                <div className="text-[11px] text-teal-800/80 truncate">
                  Chaque scan de QR Code Pass Saison à l&apos;entrée alimente la jauge du parc et les statistiques de fréquentation.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewMode('season_passes')}
              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-auto"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Voir le détail des venues Pass Saison</span>
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TOGGLE: TICKETS vs PRODUITS vs SUPPLÉMENTS vs PASS SAISON       */}
      {/* ============================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setViewMode('tickets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              viewMode === 'tickets'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Journal des Tickets</span>
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md tabular-nums ${
              viewMode === 'tickets' ? 'bg-slate-800 text-amber-300' : 'bg-slate-100 text-slate-600'
            }`}>
              {filteredOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('products')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              viewMode === 'products'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BarChart2 className="w-4 h-4 text-amber-400" />
            <span>Listing Produits par Quantité</span>
            <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md tabular-nums ${
              viewMode === 'products' ? 'bg-slate-800 text-amber-300' : 'bg-slate-100 text-slate-600'
            }`}>
              {displayedProductSales.length}
            </span>
          </button>

          {selectedModule !== 'billetterie' && (
            <button
              type="button"
              onClick={() => setViewMode('supplements')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                viewMode === 'supplements'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Sliders className="w-4 h-4 text-emerald-500" />
              <span>Options vendues (Suppléments Snack)</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md tabular-nums ${
                viewMode === 'supplements' ? 'bg-slate-800 text-emerald-300' : 'bg-slate-100 text-slate-600'
              }`}>
                {displayedSupplementSales.length}
              </span>
            </button>
          )}

          {selectedModule !== 'snack' && (
            <button
              type="button"
              onClick={() => setViewMode('season_passes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                viewMode === 'season_passes'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <IdCard className="w-4 h-4 text-teal-400" />
              <span>Pass Saison (Venues)</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-md tabular-nums ${
                viewMode === 'season_passes' ? 'bg-teal-900 text-teal-200' : 'bg-teal-50 text-teal-800'
              }`}>
                {seasonPassAnalytics.visitsInPeriod.length}
              </span>
            </button>
          )}
        </div>

        <span className="text-xs text-slate-400 hidden lg:inline font-mono tabular-nums">
          {viewMode === 'products'
            ? `${totalUnitsSold} articles vendus`
            : viewMode === 'supplements'
            ? `${totalSupplementsSold} suppléments payants (+${totalSupplementsRevenue.toFixed(2).replace('.', ',')} €)`
            : viewMode === 'season_passes'
            ? `${seasonPassAnalytics.visitsInPeriod.length} venue(s) Pass Saison`
            : `${filteredOrders.length} tickets filtrés`}
        </span>
      </div>

      {/* ============================================================== */}
      {/* 1. LISTING DES PRODUITS PAR QUANTITÉ (COLONNES TRIABLES)       */}
      {/* ============================================================== */}
      {viewMode === 'products' && (
        <div className="space-y-4">
          {/* Products Filter & Sorting Bar */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex flex-col lg:flex-row gap-3 shadow-xs lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Rechercher un produit ou billet vendu..."
                  className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 placeholder-slate-400"
                />
              </div>

              {selectedModule !== 'snack' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
                  <button
                    type="button"
                    onClick={() => setProductChannelFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      productChannelFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tous canaux
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductChannelFilter('sur_place')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      productChannelFilter === 'sur_place'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sur place
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductChannelFilter('billetweb')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      productChannelFilter === 'billetweb'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Billetweb
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductChannelFilter('pass_saison')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      productChannelFilter === 'pass_saison'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Pass Saison
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 justify-end">
              <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                Trier par :
              </span>
              <select
                value={productDropdownValue}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split('-') as [ProductSortField, 'asc' | 'desc'];
                  setProductSortField(field);
                  setProductSortDir(dir);
                }}
                className="bg-slate-50 border border-slate-200 text-xs text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer font-medium"
              >
                <option value="quantitySold-desc">Quantité vendue (du + au -)</option>
                <option value="quantitySold-asc">Quantité vendue (du - au +)</option>
                <option value="totalRevenue-desc">CA Généré (€ décroissant)</option>
                <option value="totalRevenue-asc">CA Généré (€ croissant)</option>
                <option value="unitPrice-desc">Prix Unitaire (€ décroissant)</option>
                <option value="unitPrice-asc">Prix Unitaire (€ croissant)</option>
                <option value="orderCount-desc">Fréquence Tickets (du + au -)</option>
                <option value="orderCount-asc">Fréquence Tickets (du - au +)</option>
                <option value="name-asc">Article (A → Z)</option>
                <option value="name-desc">Article (Z → A)</option>
              </select>
            </div>
          </div>

          {/* Table of Product Sales with Clickable Sortable Column Headers */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[11px] select-none">
                  <tr>
                    <th className="p-3.5 w-14 text-center">Rang</th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('name')}
                        className={`w-full p-3.5 flex items-center gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group ${
                          productSortField === 'name' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Article</span>
                        {renderProductSortIcon('name')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('channel')}
                        className={`w-full p-3.5 flex items-center gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'channel' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Caisse / Canal</span>
                        {renderProductSortIcon('channel')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('quantitySold')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'quantitySold' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Quantité Vendue</span>
                        {renderProductSortIcon('quantitySold')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('totalRevenue')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'totalRevenue' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>CA Généré</span>
                        {renderProductSortIcon('totalRevenue')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('unitPrice')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'unitPrice' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Prix Unitaire</span>
                        {renderProductSortIcon('unitPrice')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('orderCount')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'orderCount' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Fréquence Tickets</span>
                        {renderProductSortIcon('orderCount')}
                      </button>
                    </th>
                    <th className="p-0 w-48">
                      <button
                        type="button"
                        onClick={() => handleToggleProductSort('sharePercent')}
                        className={`w-full p-3.5 flex items-center justify-between gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          productSortField === 'sharePercent' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Part du Volume</span>
                        {renderProductSortIcon('sharePercent')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedProductSales.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <span>Aucune vente de produit enregistrée pour cette sélection temporelle.</span>
                      </td>
                    </tr>
                  ) : (
                    displayedProductSales.map((item, index) => {
                      const rank = index + 1;
                      return (
                        <tr key={item.rowKey} className="hover:bg-slate-50/80 transition-colors">
                          {/* Rank */}
                          <td className="p-3.5 text-center">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono text-[11px] font-bold tabular-nums ${
                              rank === 1 
                                ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-200' 
                                : rank === 2 
                                  ? 'bg-slate-200 text-slate-800' 
                                  : rank === 3 
                                    ? 'bg-amber-100 text-amber-800' 
                                    : 'text-slate-500'
                            }`}>
                              {rank}
                            </span>
                          </td>

                          {/* Product name */}
                          <td className="p-3.5 font-bold text-slate-900">
                            {item.name}
                          </td>

                          {/* Module & Channel badge */}
                          <td className="p-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.module === 'billetterie' 
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' 
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {item.module === 'billetterie' ? 'Billetterie' : 'Snack'}
                              </span>
                              {item.module === 'billetterie' && (
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.channel === 'pass_saison'
                                    ? 'bg-teal-700 text-white'
                                    : item.channel === 'billetweb'
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                }`}>
                                  {item.channel === 'pass_saison'
                                    ? 'Pass Saison'
                                    : item.channel === 'billetweb'
                                    ? 'Billetweb'
                                    : 'Sur place'}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Quantity sold */}
                          <td className="p-3.5 text-right font-mono font-black text-sm text-slate-950 tabular-nums">
                            <span className="bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                              {item.quantitySold}
                            </span>
                          </td>

                          {/* Revenue */}
                          <td className="p-3.5 text-right font-mono font-bold text-emerald-700 text-xs tabular-nums whitespace-nowrap">
                            {item.totalRevenue.toFixed(2).replace('.', ',')} €
                          </td>

                          {/* Unit price */}
                          <td className="p-3.5 text-right font-mono text-slate-600 text-xs tabular-nums whitespace-nowrap">
                            {item.unitPrice.toFixed(2).replace('.', ',')} €
                          </td>

                          {/* Order frequency */}
                          <td className="p-3.5 text-right font-mono text-slate-500 text-xs tabular-nums whitespace-nowrap">
                            {item.orderCount} ticket{item.orderCount > 1 ? 's' : ''}
                          </td>

                          {/* Visual share bar */}
                          <td className="p-3.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                                <span>{item.sharePercent.toFixed(1)}%</span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    rank === 1 ? 'bg-amber-500' : rank <= 3 ? 'bg-amber-400' : 'bg-slate-400'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(item.sharePercent, 3))}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom summary bar */}
            {displayedProductSales.length > 0 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Affichage de <span className="font-bold text-slate-900 tabular-nums">{displayedProductSales.length}</span> ligne(s)
                </span>
                <div className="flex items-center gap-4 font-mono font-bold text-xs tabular-nums">
                  <span>
                    Volume affiché :{' '}
                    <strong className="text-slate-950">
                      {displayedProductSales.reduce((s, r) => s + r.quantitySold, 0)} unités
                    </strong>
                  </span>
                  <span>
                    CA affiché :{' '}
                    <strong className="text-emerald-700">
                      {displayedProductSales
                        .reduce((s, r) => s + r.totalRevenue, 0)
                        .toFixed(2)
                        .replace('.', ',')}{' '}
                      €
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1B. LISTING DES OPTIONS VENDUES (UNIQUEMENT AVEC SUPPLÉMENT)   */}
      {/* ============================================================== */}
      {viewMode === 'supplements' && (
        <div className="space-y-4">
          {/* Dedicated Supplements Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                CA Additionnel (Suppléments payants)
              </span>
              <div className="text-xl font-extrabold text-emerald-700 font-mono tabular-nums">
                +{totalSupplementsRevenue.toFixed(2).replace('.', ',')} €
              </div>
              <span className="text-[10px] text-slate-500 block">
                Options gratuites (0,00 €) exclues automatiquement
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Quantité de Suppléments Vendus
              </span>
              <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                {totalSupplementsSold}{' '}
                <span className="text-xs font-normal text-slate-500">unités</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono block tabular-nums">
                {supplementSalesList.length} supplément(s) distinct(s)
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Supplément N°1 des Ventes
              </span>
              <div className="text-sm font-bold text-slate-900 truncate pt-0.5">
                {supplementSalesList.length > 0
                  ? [...supplementSalesList].sort((a, b) => b.quantitySold - a.quantitySold)[0].optionName
                  : 'Aucun supplément vendu'}
              </div>
              <span className="text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded font-mono font-bold inline-block tabular-nums">
                {supplementSalesList.length > 0
                  ? `${[...supplementSalesList].sort((a, b) => b.quantitySold - a.quantitySold)[0].quantitySold} vendu(s)`
                  : '0 vente sur cette période'}
              </span>
            </div>
          </div>

          {/* Supplements Search Bar */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3 shadow-xs items-center justify-between">
            <div className="relative flex-1 w-full sm:w-auto">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={supplementSearch}
                onChange={(e) => setSupplementSearch(e.target.value)}
                placeholder="Rechercher une option payante ou un groupe (ex: Chantilly, Fromage, Casier...)"
                className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 placeholder-slate-400"
              />
            </div>

            <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
              Cliquez sur un titre de colonne pour trier le listing
            </span>
          </div>

          {/* Paid Supplements Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[11px] select-none">
                  <tr>
                    <th className="p-3.5 w-14 text-center">Rang</th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('optionName')}
                        className={`w-full p-3.5 flex items-center gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group ${
                          supplementSortField === 'optionName' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Option / Supplément</span>
                        {renderSupplementSortIcon('optionName')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('groupName')}
                        className={`w-full p-3.5 flex items-center gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group ${
                          supplementSortField === 'groupName' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Groupe</span>
                        {renderSupplementSortIcon('groupName')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('module')}
                        className={`w-full p-3.5 flex items-center gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group ${
                          supplementSortField === 'module' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Caisse</span>
                        {renderSupplementSortIcon('module')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('quantitySold')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          supplementSortField === 'quantitySold' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Quantité Vendue</span>
                        {renderSupplementSortIcon('quantitySold')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('totalRevenue')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          supplementSortField === 'totalRevenue' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>CA Supplément</span>
                        {renderSupplementSortIcon('totalRevenue')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('unitExtraPrice')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          supplementSortField === 'unitExtraPrice' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Prix Supplément</span>
                        {renderSupplementSortIcon('unitExtraPrice')}
                      </button>
                    </th>
                    <th className="p-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('orderCount')}
                        className={`w-full p-3.5 flex items-center justify-end gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          supplementSortField === 'orderCount' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Fréquence Tickets</span>
                        {renderSupplementSortIcon('orderCount')}
                      </button>
                    </th>
                    <th className="p-0 w-44">
                      <button
                        type="button"
                        onClick={() => handleToggleSupplementSort('sharePercent')}
                        className={`w-full p-3.5 flex items-center justify-between gap-1.5 hover:bg-slate-100/90 transition-colors cursor-pointer group whitespace-nowrap ${
                          supplementSortField === 'sharePercent' ? 'text-slate-950 font-bold bg-amber-50/50' : ''
                        }`}
                      >
                        <span>Part Volume</span>
                        {renderSupplementSortIcon('sharePercent')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedSupplementSales.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400">
                        <Sliders className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <span>
                          Aucune option avec supplément payant vendue sur la période sélectionnée.
                        </span>
                      </td>
                    </tr>
                  ) : (
                    displayedSupplementSales.map((supp, index) => {
                      const rank = index + 1;
                      return (
                        <tr key={supp.key} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3.5 text-center">
                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono text-[11px] font-bold tabular-nums ${
                              rank === 1
                                ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-200'
                                : rank === 2
                                ? 'bg-slate-200 text-slate-800'
                                : rank === 3
                                ? 'bg-amber-100 text-amber-800'
                                : 'text-slate-500'
                            }`}>
                              {rank}
                            </span>
                          </td>

                          <td className="p-3.5 font-bold text-slate-900">
                            {supp.optionName}
                          </td>

                          <td className="p-3.5 text-slate-600 font-medium">
                            {supp.groupName}
                          </td>

                          <td className="p-3.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              supp.module === 'billetterie'
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}>
                              {supp.module === 'billetterie' ? 'Billetterie' : 'Snack'}
                            </span>
                          </td>

                          <td className="p-3.5 text-right font-mono font-black text-sm text-slate-950 tabular-nums">
                            <span className="bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                              {supp.quantitySold}
                            </span>
                          </td>

                          <td className="p-3.5 text-right font-mono font-bold text-emerald-700 text-xs tabular-nums whitespace-nowrap">
                            +{supp.totalRevenue.toFixed(2).replace('.', ',')} €
                          </td>

                          <td className="p-3.5 text-right font-mono text-amber-700 font-semibold text-xs tabular-nums whitespace-nowrap">
                            +{supp.unitExtraPrice.toFixed(2).replace('.', ',')} €
                          </td>

                          <td className="p-3.5 text-right font-mono text-slate-500 text-xs tabular-nums whitespace-nowrap">
                            {supp.orderCount} ticket{supp.orderCount > 1 ? 's' : ''}
                          </td>

                          <td className="p-3.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
                                <span>{supp.sharePercent.toFixed(1)}%</span>
                              </div>
                              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    rank === 1 ? 'bg-emerald-500' : rank <= 3 ? 'bg-amber-400' : 'bg-slate-400'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(supp.sharePercent, 3))}%` }}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {displayedSupplementSales.length > 0 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 font-medium">
                  Affichage de <span className="font-bold text-slate-900 tabular-nums">{displayedSupplementSales.length}</span> option(s) avec supplément
                </span>
                <div className="flex items-center gap-4 font-mono font-bold text-xs tabular-nums">
                  <span>Suppléments vendus : <strong className="text-slate-950">{totalSupplementsSold} unités</strong></span>
                  <span>CA Suppléments : <strong className="text-emerald-700">+{totalSupplementsRevenue.toFixed(2).replace('.', ',')} €</strong></span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1C. SUIVI DÉTAILLÉ DES VENUES PASS SAISON                      */}
      {/* ============================================================== */}
      {viewMode === 'season_passes' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Venues Pass Saison sur la période
              </span>
              <div className="text-xl font-extrabold text-teal-800 font-mono tabular-nums">
                {seasonPassAnalytics.visitsInPeriod.length}{' '}
                <span className="text-xs font-normal text-slate-500">entrée(s)</span>
              </div>
              <span className="text-[10px] text-slate-500 block">
                Scannées via QR Code à l&apos;entrée du parc
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Abonnés distincts venus
              </span>
              <div className="text-xl font-extrabold text-slate-900 font-mono tabular-nums">
                {seasonPassAnalytics.uniqueHoldersCount}{' '}
                <span className="text-xs font-normal text-slate-500">porteur(s)</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono block tabular-nums">
                Sur {seasonPassAnalytics.activePassesCount} Pass Saison actif(s)
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Abonné le plus assidu (période)
              </span>
              <div className="text-sm font-bold text-slate-900 truncate pt-0.5">
                {seasonPassAnalytics.holderRanking[0]
                  ? `${seasonPassAnalytics.holderRanking[0].pass.lastName.toUpperCase()} ${seasonPassAnalytics.holderRanking[0].pass.firstName}`
                  : 'Aucune venue sur cette période'}
              </div>
              <span className="text-[10px] text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded font-mono font-bold inline-block tabular-nums">
                {seasonPassAnalytics.holderRanking[0]
                  ? `${seasonPassAnalytics.holderRanking[0].periodVisitsCount} venue(s) sur la période (${seasonPassAnalytics.holderRanking[0].pass.visits?.length || 0} au total)`
                  : '0 scan enregistré'}
              </span>
            </div>
          </div>

          {/* Ranking by Holder */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Fréquentation par titulaire de Pass Saison (période sélectionnée)
              </span>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {seasonPassAnalytics.holderRanking.length} abonné(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                  <tr>
                    <th className="p-3.5 w-14 text-center">Rang</th>
                    <th className="p-3.5">Titulaire</th>
                    <th className="p-3.5">N° Pass</th>
                    <th className="p-3.5 text-right">Venues (Période)</th>
                    <th className="p-3.5 text-right">Cumul Saison</th>
                    <th className="p-3.5 text-right">Dernière venue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {seasonPassAnalytics.holderRanking.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        <IdCard className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <span>Aucune venue Pass Saison scannée sur cette période.</span>
                      </td>
                    </tr>
                  ) : (
                    seasonPassAnalytics.holderRanking.map((row, idx) => (
                      <tr key={row.pass.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 text-center font-mono font-bold text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2.5">
                            {row.pass.photoUrl ? (
                              <img
                                src={row.pass.photoUrl}
                                alt=""
                                className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 font-bold text-[11px] flex items-center justify-center shrink-0">
                                {row.pass.firstName.slice(0, 1).toUpperCase()}
                                {row.pass.lastName.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <span className="font-bold text-slate-900">
                              {row.pass.lastName.toUpperCase()} {row.pass.firstName}
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 font-mono font-bold text-teal-800">
                          {row.pass.passNumber}
                        </td>
                        <td className="p-3.5 text-right font-mono font-black text-slate-950 tabular-nums">
                          <span className="px-2 py-1 rounded-lg bg-teal-50 text-teal-900 border border-teal-200">
                            {row.periodVisitsCount}
                          </span>
                        </td>
                        <td className="p-3.5 text-right font-mono text-slate-600 font-bold tabular-nums">
                          {row.pass.visits?.length || 0} venue(s)
                        </td>
                        <td className="p-3.5 text-right font-mono text-slate-500 text-[11px] tabular-nums">
                          {new Date(row.lastVisitInPeriod).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Chronological Log of Venues */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                Journal chronologique des passages Pass Saison
              </span>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {seasonPassAnalytics.visitsInPeriod.length} passage(s)
              </span>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500 font-mono text-[11px] sticky top-0">
                  <tr>
                    <th className="p-3">Date &amp; Heure</th>
                    <th className="p-3">Abonné</th>
                    <th className="p-3">N° Pass</th>
                    <th className="p-3">Contrôlé par</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {seasonPassAnalytics.visitsInPeriod.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400">
                        Aucun passage enregistré sur la période.
                      </td>
                    </tr>
                  ) : (
                    seasonPassAnalytics.visitsInPeriod.map((v) => (
                      <tr key={v.visitId} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {new Date(v.timestamp).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="p-3 font-bold text-slate-900">{v.holderName}</td>
                        <td className="p-3 font-mono font-bold text-teal-800">{v.passNumber}</td>
                        <td className="p-3 text-slate-600">{v.sellerName || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. JOURNAL DES TICKETS ET ENCAISSEMENTS                        */}
      {/* ============================================================== */}
      {viewMode === 'tickets' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200 flex flex-col sm:flex-row gap-3 shadow-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par N° ticket, vendeur, bipper, Pass Saison, article ou note..."
                className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 placeholder-slate-400"
              />
            </div>

            <select
              value={filterSeller}
              onChange={(e) => setFilterSeller(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="all">Tous les vendeurs</option>
              {distinctSellers.map((s) => (
                <option key={s} value={s}>
                  Vendeur : {s}
                </option>
              ))}
              <option value="__none__">Non renseigné</option>
            </select>

            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              <option value="all">Tous les règlements &amp; canaux</option>
              <option value="sur_place">Encaissés sur place (Hors Billetweb / Pass Saison)</option>
              <option value="billetweb">Billetweb (Scanné en ligne)</option>
              <option value="pass_saison">Pass Saison (Entrée abonné)</option>
              <option value="cb">Carte Bancaire (CB)</option>
              <option value="especes">Espèces</option>
              <option value="resto">Titres Restaurant</option>
              <option value="ancv">Chèques Vacances ANCV</option>
              <option value="mixte">Paiement Divisé / Mixte</option>
            </select>
          </div>

          {/* Transactions Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                  <tr>
                    <th className="p-3.5">N° Ticket</th>
                    <th className="p-3.5">Caisse</th>
                    <th className="p-3.5">Vendeur</th>
                    <th className="p-3.5">Bipper</th>
                    <th className="p-3.5">Date &amp; Heure</th>
                    <th className="p-3.5">Articles</th>
                    <th className="p-3.5">Règlement</th>
                    <th className="p-3.5 text-right">Total</th>
                    <th className="p-3.5 text-center">Statut</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        Aucun ticket ne correspond à votre recherche pour cette période.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const isSnack = order.module === 'snack' || (!order.module && order.items.some(it => it.product.module === 'snack'));
                      const orderBreakdown = computeOrderRevenueBreakdown(order, products);
                      const hasBw = orderBreakdown.billetwebScannedUnits > 0;
                      const displayRowTotal =
                        selectedModule === 'snack'
                          ? orderBreakdown.onSiteSnackRevenue
                          : selectedModule === 'billetterie'
                          ? orderBreakdown.totalBilletterieRevenue
                          : orderBreakdown.consolidatedRevenue;

                      return (
                        <tr 
                          key={order.id} 
                          className={`hover:bg-slate-50/80 transition-colors ${
                            order.isRefunded ? 'opacity-50 line-through bg-slate-50/40' : ''
                          }`}
                        >
                          <td className="p-3.5 font-mono font-bold text-slate-900">
                            #{order.orderNumber}
                          </td>
                          <td className="p-3.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                              isSnack ? 'bg-amber-100 text-amber-900' : 'bg-indigo-100 text-indigo-900'
                            }`}>
                              {isSnack ? 'Snack' : 'Billetterie'}
                            </span>
                          </td>
                          <td className="p-3.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                            {order.sellerName ? (
                              <span>{order.sellerName}</span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="p-3.5 font-mono font-bold">
                            {order.pagerNumber ? (
                              <span className="bg-amber-50 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-md text-[11px]">
                                Bipper #{order.pagerNumber}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </td>
                          <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                            {new Date(order.timestamp).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>
                          <td className="p-3.5 text-slate-700 max-w-xs truncate" title={order.items.map(i => `${i.quantity}x ${i.product.name}`).join(', ')}>
                            {order.items.map(i => `${i.quantity}x ${i.product.name}`).join(', ')}
                          </td>
                          <td className="p-3.5 font-mono text-[11px] uppercase">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className={`px-2 py-0.5 rounded font-bold ${
                                order.paymentMethod === 'pass_saison'
                                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                  : order.paymentMethod === 'billetweb'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}>
                                {order.paymentMethod === 'pass_saison'
                                  ? 'Pass Saison'
                                  : order.paymentMethod === 'mixte' && order.splitPayments
                                  ? `Mixte (${order.splitPayments.map(p => `${p.method}:${p.amount.toFixed(0)}€`).join('+')})`
                                  : order.paymentMethod}
                              </span>
                              {hasBw && order.paymentMethod !== 'billetweb' && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                                  +Billetweb
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-right font-mono font-black text-slate-900 tabular-nums">
                            <div>{displayRowTotal.toFixed(2).replace('.', ',')} €</div>
                            {hasBw && orderBreakdown.onSitePaidTotal > 0 && selectedModule === 'all' && (
                              <div className="text-[10px] font-normal text-indigo-600">
                                dont {orderBreakdown.billetwebScannedRevenue.toFixed(2).replace('.', ',')} € BW
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 text-center">
                            {order.isRefunded ? (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">
                                Remboursé
                              </span>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Payé
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {onPrintOrder && (
                                <button
                                  type="button"
                                  onClick={() => onPrintOrder(order)}
                                  title="Imprimer le ticket"
                                  className="p-1.5 hover:bg-amber-50 rounded-lg text-slate-500 hover:text-amber-700 transition-colors cursor-pointer"
                                >
                                  <Printer className="w-4 h-4" />
                                </button>
                              )}
                              {onSendInvoice && (
                                <button
                                  type="button"
                                  onClick={() => onSendInvoice(order)}
                                  title={
                                    order.invoiceSentAt
                                      ? `Facture PDF envoyée à ${order.invoiceCustomerName || ''} (${order.invoiceCustomerEmail || ''}) — Cliquer pour renvoyer`
                                      : 'Envoyer la facture en PDF par email'
                                  }
                                  className={`px-2 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap border ${
                                    order.invoiceSentAt
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                      : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                                  }`}
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  <span>{order.invoiceSentAt ? 'Facture envoyée' : 'Facture PDF'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setInspectingOrder(order)}
                                title="Voir le ticket"
                                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(order)}
                                title="Modifier le ticket"
                                className="p-1.5 hover:bg-amber-50 rounded-lg text-slate-500 hover:text-amber-700 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {!order.isRefunded && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Rembourser le ticket #${order.orderNumber} (${order.total.toFixed(2)} €) ?`)) {
                                      onRefundOrder(order.id);
                                    }
                                  }}
                                  title="Rembourser"
                                  className="p-1.5 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Supprimer définitivement le ticket #${order.orderNumber} ?`)) {
                                    onDeleteOrder(order.id, true);
                                  }
                                }}
                                title="Supprimer"
                                className="p-1.5 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT TICKET MODAL */}
      {inspectingOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Détail du Ticket #{inspectingOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {new Date(inspectingOrder.timestamp).toLocaleString('fr-FR')}
                </p>
              </div>
              <button
                onClick={() => setInspectingOrder(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectingOrder.pagerNumber && (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900">Bipper Appel Client :</span>
                <span className="text-sm font-black font-mono text-amber-950 bg-amber-200 px-3 py-1 rounded-lg">
                  #{inspectingOrder.pagerNumber}
                </span>
              </div>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
              {inspectingOrder.items.map((it, idx) => {
                const isBw = isBilletwebScannedItem(it, inspectingOrder.paymentMethod);
                const unitPrice = getEffectiveReceiptUnitPrice(
                  it,
                  products,
                  inspectingOrder.paymentMethod
                );
                const optSum = getOrderItemUnitExtras(it);
                return (
                  <div key={idx} className="flex justify-between items-start py-1.5 border-b border-slate-50 gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{it.quantity}x </span>
                      <span className="text-slate-800">{it.product.name}</span>
                      {isBw && (
                        <div className="text-[10px] font-bold text-indigo-600">
                          ✓ Scanné Billetweb{it.billetwebBarcode ? ` #${it.billetwebBarcode}` : ''} (prépayé en ligne)
                        </div>
                      )}
                      {isSeasonPassScannedItem(it, inspectingOrder.paymentMethod) && (
                        <div className="text-[10px] font-bold text-teal-700">
                          ✓ Entrée Pass Saison{it.seasonPassNumber ? ` ${it.seasonPassNumber}` : ''}
                          {it.seasonPassHolderName ? ` — ${it.seasonPassHolderName}` : ''}
                        </div>
                      )}
                      {it.formulaSelections && it.formulaSelections.length > 0 && (
                        <div className="text-[11px] text-slate-600 pl-4 space-y-0.5 mt-0.5">
                          {it.formulaSelections.map((c, cIdx) => (
                            <div key={cIdx}>
                              → <span className="text-slate-400">{c.stepTitle} :</span>{' '}
                              <span className="font-semibold text-slate-800">{c.productName}</span>
                              {c.extraPrice && c.extraPrice > 0 ? (
                                <span className="ml-1 font-mono text-[10px] font-bold text-amber-700 tabular-nums">
                                  (+{c.extraPrice.toFixed(2).replace('.', ',')} €)
                                </span>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                      {it.selectedOptions && it.selectedOptions.length > 0 && (
                        <div className="text-[11px] text-slate-500 pl-4">
                          {it.selectedOptions.map(o => o.optionName).join(', ')}
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-slate-700 font-bold shrink-0 tabular-nums">
                      {((unitPrice + optSum) * it.quantity).toFixed(2).replace('.', ',')} €
                    </span>
                  </div>
                );
              })}
            </div>

            {(() => {
              const inspBreakdown = computeOrderRevenueBreakdown(inspectingOrder, products);
              return (
                <div className="pt-2 border-t border-slate-200 space-y-1 text-xs">
                  {inspectingOrder.sellerName && (
                    <div className="flex justify-between items-center text-slate-600">
                      <span>Vendeur :</span>
                      <span className="font-bold text-slate-900">
                        {inspectingOrder.sellerName}
                      </span>
                    </div>
                  )}
                  {inspBreakdown.billetwebScannedRevenue > 0 && (
                    <>
                      <div className="flex justify-between items-center text-indigo-700 font-semibold">
                        <span>Dont prépayé Billetweb :</span>
                        <span className="font-mono tabular-nums">
                          {inspBreakdown.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-emerald-700 font-semibold">
                        <span>Encaissé sur place :</span>
                        <span className="font-mono tabular-nums">
                          {inspBreakdown.onSitePaidTotal.toFixed(2).replace('.', ',')} €
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between items-center text-sm font-black text-slate-900">
                    <span>Total Ticket TTC :</span>
                    <span className="font-mono text-base text-amber-600 tabular-nums">
                      {inspBreakdown.consolidatedRevenue.toFixed(2).replace('.', ',')} €
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Mode de règlement :</span>
                    <span className="font-mono uppercase font-bold text-slate-700">
                      {inspectingOrder.paymentMethod}
                    </span>
                  </div>
                  {inspectingOrder.splitPayments && inspectingOrder.splitPayments.length > 0 && (
                    <div className="text-[11px] text-slate-500 font-mono text-right">
                      {inspectingOrder.splitPayments
                        .map((sp) => `${sp.method.toUpperCase()} : ${sp.amount.toFixed(2).replace('.', ',')} €`)
                        .join(' + ')}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-2 gap-2 pt-1">
              {onPrintOrder && (
                <button
                  type="button"
                  onClick={() => {
                    const ord = inspectingOrder;
                    setInspectingOrder(null);
                    onPrintOrder(ord);
                  }}
                  className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-amber-400" />
                  <span>Imprimer Ticket</span>
                </button>
              )}
              {onSendInvoice && (
                <button
                  type="button"
                  onClick={() => {
                    const ord = inspectingOrder;
                    setInspectingOrder(null);
                    onSendInvoice(ord);
                  }}
                  className="py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-4 h-4 text-indigo-600" />
                  <span>Facture Email</span>
                </button>
              )}
            </div>

            <button
              onClick={() => setInspectingOrder(null)}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* EDIT TICKET MODAL */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form 
            onSubmit={handleSaveEdit} 
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Modifier le Ticket #{editingOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {new Date(editingOrder.timestamp).toLocaleString('fr-FR')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Quantities in ticket */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">Articles du ticket :</label>
                  <button
                    type="button"
                    onClick={handleRecalculateTotalFromItems}
                    className="text-[10px] text-amber-700 hover:text-amber-800 font-bold underline cursor-pointer"
                  >
                    Recalculer le total
                  </button>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                  {editItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-200">
                      <div className="flex-1 truncate mr-2">
                        <span className="font-bold text-slate-900">{item.product.name}</span>
                        <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {(item.product.price + getOrderItemUnitExtras(item))
                            .toFixed(2)
                            .replace('.', ',')}{' '}
                          € / unité
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateEditItemQty(idx, -1)}
                          className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono font-bold w-6 text-center">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateEditItemQty(idx, 1)}
                          className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total & Payment method */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Montant total (€) :</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editTotal}
                    onChange={(e) => setEditTotal(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Règlement :</label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value="cb">Carte Bancaire (CB)</option>
                    <option value="especes">Espèces</option>
                    <option value="resto">Titres Restaurant</option>
                    <option value="ancv">Chèques Vacances ANCV</option>
                    <option value="mixte">Paiement Mixte</option>
                  </select>
                </div>
              </div>

              {/* Refund checkbox */}
              <div className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  id="refund-check"
                  checked={editRefunded}
                  onChange={(e) => setEditRefunded(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                />
                <label htmlFor="refund-check" className="text-xs text-slate-700 font-medium cursor-pointer">
                  Marquer comme remboursé (annule le CA comptabilisé)
                </label>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Motif :</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Ex: Correction erreur de caisse, geste commercial..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                Enregistrer les modifications
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
