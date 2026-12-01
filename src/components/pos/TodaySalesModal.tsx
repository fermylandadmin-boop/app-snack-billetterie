import React, { useState, useMemo } from 'react';
import {
  CompletedOrder,
  OrderItem,
  PaymentMethodConfig,
  PaymentMethodType,
  Product,
  ProductModule,
  ProductOptionGroup,
  SelectedFormulaChoice,
  SelectedOption,
} from '../../types';
import { ProductOptionsModal } from './ProductOptionsModal';
import { FormulaWizardModal } from './FormulaWizardModal';
import { getVisibleSelectedOptions } from '../../utils/printUtils';
import {
  computeOrderRevenueBreakdown,
  computeOrdersRevenueSummary,
  getOrderItemUnitExtras,
  isBilletwebScannedItem,
} from '../../utils/orderRevenue';
import {
  X,
  Search,
  Printer,
  CreditCard,
  Edit2,
  Ban,
  Plus,
  Minus,
  Trash2,
  Check,
  Utensils,
  Ticket,
  Sliders,
  RotateCcw,
  Receipt,
  Mail,
} from 'lucide-react';

interface TodaySalesModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: CompletedOrder[];
  products: Product[];
  optionGroups: ProductOptionGroup[];
  paymentMethods: PaymentMethodConfig[];
  onPrintOrder: (order: CompletedOrder) => void;
  onSendInvoice: (order: CompletedOrder) => void;
  onUpdateOrder: (updatedOrder: CompletedOrder) => void;
  onCancelOrder: (orderId: string, replenishStock: boolean) => void;
}

export const TodaySalesModal: React.FC<TodaySalesModalProps> = ({
  isOpen,
  onClose,
  orders,
  products,
  optionGroups,
  paymentMethods,
  onPrintOrder,
  onSendInvoice,
  onUpdateOrder,
  onCancelOrder,
}) => {
  const [moduleFilter, setModuleFilter] = useState<'all' | ProductModule>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);

  // Quick payment method switcher state
  const [editingPaymentOrderId, setEditingPaymentOrderId] = useState<string | null>(null);

  // Cancel confirmation state
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [replenishOnCancel, setReplenishOnCancel] = useState(true);

  // Full content editor state ("modifier ce qu'il y a dedans")
  const [editingContentOrder, setEditingContentOrder] = useState<CompletedOrder | null>(null);
  const [mobileEditPane, setMobileEditPane] = useState<'items' | 'catalog'>('items');
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);
  const [draftNotes, setDraftNotes] = useState('');
  const [draftPagerNumber, setDraftPagerNumber] = useState('');
  const [addProductSearch, setAddProductSearch] = useState('');
  const [addProductModule, setAddProductModule] = useState<ProductModule>('snack');

  // Option / Formula modal inside content editor
  const [optionModalProduct, setOptionModalProduct] = useState<Product | null>(null);
  const [formulaModalProduct, setFormulaModalProduct] = useState<Product | null>(null);
  const [editingDraftItemIdx, setEditingDraftItemIdx] = useState<number | null>(null);

  const todayOrders = useMemo(() => {
    const now = new Date();
    return orders.filter((o) => {
      const d = new Date(o.timestamp);
      const isToday =
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate();
      if (!isToday) return false;
      if (!showCancelled && o.isRefunded) return false;

      if (moduleFilter !== 'all') {
        const orderMod =
          o.module ||
          (o.items.some((it) => it.product.module === 'billetterie') ? 'billetterie' : 'snack');
        if (orderMod !== moduleFilter) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNum = o.orderNumber.toString().includes(q);
        const matchPager = o.pagerNumber?.toLowerCase().includes(q);
        const matchSeller = o.sellerName?.toLowerCase().includes(q);
        const matchItem = o.items.some((it) => it.product.name.toLowerCase().includes(q));
        const matchClient =
          o.invoiceCustomerName?.toLowerCase().includes(q) ||
          o.invoiceCustomerEmail?.toLowerCase().includes(q);
        if (!matchNum && !matchPager && !matchSeller && !matchItem && !matchClient) return false;
      }

      return true;
    });
  }, [orders, showCancelled, moduleFilter, searchQuery]);

  const todaySummary = useMemo(() => {
    return computeOrdersRevenueSummary(todayOrders, products);
  }, [todayOrders, products]);

  if (!isOpen) return null;

  const computeItemsTotal = (items: OrderItem[], baseOrder: CompletedOrder) => {
    const subtotal = items.reduce((acc, it) => {
      return acc + (it.product.price + getOrderItemUnitExtras(it)) * it.quantity;
    }, 0);

    let discount = 0;
    if (baseOrder.discountPercent && baseOrder.discountPercent > 0) {
      discount = (subtotal * baseOrder.discountPercent) / 100;
    } else if (baseOrder.discountAmount && baseOrder.discountAmount > 0) {
      discount = Math.min(subtotal, baseOrder.discountAmount);
    }

    return Math.max(0, Number((subtotal - discount).toFixed(2)));
  };

  const handleOpenContentEditor = (order: CompletedOrder) => {
    setEditingContentOrder(order);
    setMobileEditPane('items');
    setDraftItems(JSON.parse(JSON.stringify(order.items)));
    setDraftNotes(order.notes || '');
    setDraftPagerNumber(order.pagerNumber || '');
    setAddProductSearch('');
    const orderMod =
      order.module ||
      (order.items.some((it) => it.product.module === 'billetterie') ? 'billetterie' : 'snack');
    setAddProductModule(orderMod);
    setEditingPaymentOrderId(null);
    setCancellingOrderId(null);
  };

  const handleDraftQtyChange = (idx: number, delta: number) => {
    setDraftItems((prev) => {
      const next = [...prev];
      const item = next[idx];
      if (!item) return prev;
      const newQty = item.quantity + delta;
      if (newQty <= 0) {
        return next.filter((_, i) => i !== idx);
      }
      next[idx] = { ...item, quantity: newQty };
      return next;
    });
  };

  const handleRemoveDraftItem = (idx: number) => {
    setDraftItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePickCatalogProduct = (product: Product) => {
    const isGuidedFormula =
      product.module !== 'billetterie' &&
      product.isFormula &&
      product.formulaSteps &&
      product.formulaSteps.length > 0;
    if (isGuidedFormula) {
      setEditingDraftItemIdx(null);
      setFormulaModalProduct(product);
      return;
    }

    const hasOptions =
      product.module !== 'billetterie' &&
      product.optionGroupIds &&
      product.optionGroupIds.length > 0;
    if (hasOptions) {
      setEditingDraftItemIdx(null);
      setOptionModalProduct(product);
      return;
    }

    setDraftItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) =>
          it.product.id === product.id &&
          (!it.selectedOptions || it.selectedOptions.length === 0) &&
          (!it.formulaSelections || it.formulaSelections.length === 0)
      );
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + 1,
        };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleConfirmDraftItemFormula = (
    product: Product,
    formulaSelections: SelectedFormulaChoice[],
    selectedOptions: SelectedOption[],
    notes?: string
  ) => {
    if (editingDraftItemIdx !== null) {
      setDraftItems((prev) => {
        const next = [...prev];
        if (next[editingDraftItemIdx]) {
          next[editingDraftItemIdx] = {
            ...next[editingDraftItemIdx],
            product,
            formulaSelections,
            selectedOptions,
            notes: notes ? notes.trim() : undefined,
          };
        }
        return next;
      });
    } else {
      setDraftItems((prev) => [
        ...prev,
        {
          product,
          quantity: 1,
          formulaSelections,
          selectedOptions,
          notes: notes ? notes.trim() : undefined,
        },
      ]);
    }
    setFormulaModalProduct(null);
    setEditingDraftItemIdx(null);
  };

  const handleConfirmDraftItemOptions = (
    product: Product,
    selectedOptions: SelectedOption[],
    notes?: string
  ) => {
    if (editingDraftItemIdx !== null) {
      setDraftItems((prev) => {
        const next = [...prev];
        if (next[editingDraftItemIdx]) {
          next[editingDraftItemIdx] = {
            ...next[editingDraftItemIdx],
            product,
            selectedOptions,
            notes: notes ? notes.trim() : undefined,
          };
        }
        return next;
      });
    } else {
      setDraftItems((prev) => [
        ...prev,
        {
          product,
          quantity: 1,
          selectedOptions,
          notes: notes ? notes.trim() : undefined,
        },
      ]);
    }
    setOptionModalProduct(null);
    setEditingDraftItemIdx(null);
  };

  const handleSaveContentChanges = () => {
    if (!editingContentOrder || draftItems.length === 0) return;

    const newTotal = computeItemsTotal(draftItems, editingContentOrder);
    const hasSavory = draftItems.some(
      (it) => it.product.isSavory || it.formulaSelections?.some((c) => c.isSavory)
    );

    const updated: CompletedOrder = {
      ...editingContentOrder,
      items: draftItems,
      total: newTotal,
      hasSavory,
      notes: draftNotes.trim() || undefined,
      pagerNumber: draftPagerNumber.trim() || undefined,
    };

    onUpdateOrder(updated);
    setEditingContentOrder(null);
  };

  const handleQuickChangePayment = (order: CompletedOrder, newMethod: PaymentMethodType) => {
    const updated: CompletedOrder = {
      ...order,
      paymentMethod: newMethod,
      splitPayments: undefined,
    };
    onUpdateOrder(updated);
    setEditingPaymentOrderId(null);
  };

  const handleRestoreCancelledOrder = (order: CompletedOrder) => {
    onUpdateOrder({
      ...order,
      isRefunded: false,
    });
  };

  const getPaymentLabel = (methodId: string) => {
    if (methodId === 'mixte') return 'Mixte';
    const found = paymentMethods.find((m) => m.id === methodId);
    if (found) return found.name;
    return methodId.toUpperCase();
  };

  const catalogFilteredForAdd = products.filter((p) => {
    if (!p.isAvailable) return false;
    if (p.module !== addProductModule) return false;
    if (!addProductSearch.trim()) return true;
    const q = addProductSearch.toLowerCase();
    return p.name.toLowerCase().includes(q);
  });

  const draftItemsCount = draftItems.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5 select-none">
      <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-5xl w-full h-[94dvh] sm:h-auto sm:max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 pb-safe">
        {/* Mobile Grab Handle */}
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                {editingContentOrder
                  ? `Modifier Ticket #${editingContentOrder.orderNumber}`
                  : 'Ventes validées du jour'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {editingContentOrder
                  ? 'Ajustez les articles, quantités ou options du ticket'
                  : 'Facture PDF, réimpression, règlement ou modification'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (editingContentOrder) {
                setEditingContentOrder(null);
              } else {
                onClose();
              }
            }}
            aria-label="Fermer"
            className="min-w-[40px] min-h-[40px] p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================================================================= */}
        {/* SUB-VIEW A : EDIT ORDER CONTENT ("MODIFIER CE QU'IL Y A DEDANS")  */}
        {/* ================================================================= */}
        {editingContentOrder ? (
          <div className="flex-1 overflow-hidden flex flex-col">
            {/* Mobile Pane Switcher (< lg) so panes don't squash vertically */}
            <div className="lg:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setMobileEditPane('items')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                    mobileEditPane === 'items'
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Ticket ({draftItemsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setMobileEditPane('catalog')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    mobileEditPane === 'catalog'
                      ? 'bg-white text-amber-800 shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter article</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col lg:flex-row lg:divide-x divide-slate-200">
              {/* Left: Current Items in Ticket */}
              <div
                className={`flex-1 p-4 sm:p-5 flex-col overflow-hidden bg-slate-50/50 ${
                  mobileEditPane === 'items' ? 'flex' : 'hidden lg:flex'
                }`}
              >
                <div className="flex items-center justify-between mb-3 shrink-0 gap-2">
                  <h3 className="text-xs font-bold text-slate-800 truncate">
                    Articles du Ticket #{editingContentOrder.orderNumber} ({draftItemsCount})
                  </h3>
                  <span className="text-xs font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    Total :{' '}
                    {computeItemsTotal(draftItems, editingContentOrder)
                      .toFixed(2)
                      .replace('.', ',')}{' '}
                    €
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                  {draftItems.map((item, idx) => {
                    const lineTotal =
                      (item.product.price + getOrderItemUnitExtras(item)) * item.quantity;

                    return (
                      <div
                        key={`${item.product.id}-${idx}`}
                        className="p-3 bg-white rounded-xl border border-slate-200 space-y-2 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-bold text-slate-900 leading-snug line-clamp-2">
                            {item.product.name}
                          </div>
                          <span className="text-xs font-mono font-extrabold text-slate-900 tabular-nums shrink-0">
                            {lineTotal.toFixed(2).replace('.', ',')} €
                          </span>
                        </div>

                        {item.formulaSelections && item.formulaSelections.length > 0 && (
                          <div className="space-y-0.5 text-[11px] text-slate-700">
                            {item.formulaSelections.map((choice, cIdx) => (
                              <div key={cIdx} className="flex items-center justify-between gap-2">
                                <span className="truncate">
                                  <span className="text-amber-600 font-bold">→</span>{' '}
                                  <span className="text-slate-400">{choice.stepTitle} :</span>{' '}
                                  <span className="font-semibold text-slate-900">
                                    {choice.productName}
                                  </span>
                                </span>
                                {choice.extraPrice && choice.extraPrice > 0 ? (
                                  <span className="font-mono text-[10px] font-bold text-amber-700 tabular-nums shrink-0">
                                    +{choice.extraPrice.toFixed(2).replace('.', ',')} €
                                  </span>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )}

                        {(() => {
                          const visibleOpts = getVisibleSelectedOptions(item.selectedOptions);
                          if (visibleOpts.length === 0) return null;
                          return (
                            <div className="flex flex-wrap gap-1 text-[10px] text-amber-800">
                              {visibleOpts.map((o, oIdx) => (
                                <span
                                  key={oIdx}
                                  className="bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded"
                                >
                                  {o.optionName}
                                  {o.extraPrice > 0
                                    ? ` (+${o.extraPrice.toFixed(2).replace('.', ',')}€)`
                                    : ''}
                                </span>
                              ))}
                            </div>
                          );
                        })()}

                        {item.notes && (
                          <div className="text-[11px] text-slate-500 italic">Note : {item.notes}</div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          {!isBilletwebScannedItem(item) ? (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDraftItemIdx(idx);
                                if (
                                  item.product.isFormula &&
                                  item.product.formulaSteps &&
                                  item.product.formulaSteps.length > 0
                                ) {
                                  setFormulaModalProduct(item.product);
                                } else {
                                  setOptionModalProduct(item.product);
                                }
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-amber-50 border border-slate-200 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sliders className="w-3 h-3 text-amber-600" />
                              <span>
                                {item.product.isFormula
                                  ? 'Modifier formule'
                                  : item.product.module === 'billetterie'
                                  ? 'Note'
                                  : 'Options / Note'}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-indigo-600">
                              Billetweb prépayé
                            </span>
                          )}

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleDraftQtyChange(idx, -1)}
                              className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center font-mono font-bold text-xs tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDraftQtyChange(idx, 1)}
                              className="w-8 h-8 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftItem(idx)}
                              className="w-8 h-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                              title="Supprimer la ligne"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {draftItems.length === 0 && (
                    <div className="p-6 text-center text-xs text-rose-600 bg-rose-50 rounded-xl border border-rose-200">
                      Le ticket doit contenir au moins un article. Ajoutez un produit ou annulez la
                      vente.
                    </div>
                  )}
                </div>

                {/* Notes & Bipper */}
                <div className="pt-3 mt-3 border-t border-slate-200 grid grid-cols-3 gap-2 shrink-0 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1 truncate">
                      N° Bipper
                    </label>
                    <input
                      type="text"
                      value={draftPagerNumber}
                      onChange={(e) => setDraftPagerNumber(e.target.value)}
                      placeholder="Ex: 12"
                      className="w-full min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1 truncate">
                      Note du ticket
                    </label>
                    <input
                      type="text"
                      value={draftNotes}
                      onChange={(e) => setDraftNotes(e.target.value)}
                      placeholder="Note cuisine ou motif..."
                      className="w-full min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Right: Catalog Picker to Add Products into Existing Ticket */}
              <div
                className={`w-full lg:w-96 p-4 sm:p-5 flex-col overflow-hidden bg-white ${
                  mobileEditPane === 'catalog' ? 'flex flex-1' : 'hidden lg:flex'
                }`}
              >
                <h3 className="hidden lg:block text-xs font-bold text-slate-800 mb-2.5 shrink-0">
                  Ajouter un article au ticket
                </h3>

                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAddProductModule('snack')}
                    className={`min-h-[36px] py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      addProductModule === 'snack'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Utensils className="w-3.5 h-3.5 text-amber-500" />
                    <span>Snack</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddProductModule('billetterie')}
                    className={`min-h-[36px] py-1.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      addProductModule === 'billetterie'
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Ticket className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Billetterie</span>
                  </button>
                </div>

                <div className="relative mb-3 shrink-0">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={addProductSearch}
                    onChange={(e) => setAddProductSearch(e.target.value)}
                    placeholder="Rechercher un article à ajouter..."
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
                  {catalogFilteredForAdd.map((prod) => (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => handlePickCatalogProduct(prod)}
                      className="w-full min-h-[48px] p-2.5 bg-slate-50 hover:bg-amber-50 active:bg-amber-100 border border-slate-200 hover:border-amber-300 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{prod.name}</div>
                        {prod.module !== 'billetterie' &&
                          prod.optionGroupIds &&
                          prod.optionGroupIds.length > 0 && (
                            <div className="text-[10px] text-amber-700 font-medium">Options</div>
                          )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-xs text-slate-900 tabular-nums">
                          {prod.price.toFixed(2).replace('.', ',')} €
                        </span>
                        <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700">
                          <Plus className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Bar for Content Editor (always reachable on mobile & desktop) */}
            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditingContentOrder(null)}
                className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={draftItems.length === 0}
                onClick={handleSaveContentChanges}
                className="flex-1 sm:flex-initial min-h-[44px] px-5 py-2.5 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-2xs tabular-nums"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  Enregistrer (
                  {computeItemsTotal(draftItems, editingContentOrder)
                    .toFixed(2)
                    .replace('.', ',')}{' '}
                  €)
                </span>
              </button>
            </div>
          </div>
        ) : (
          /* ================================================================= */
          /* SUB-VIEW B : LIST OF TODAY'S VALIDATED SALES                      */
          /* ================================================================= */
          <>
            {/* Filters Bar */}
            <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
              <div className="grid grid-cols-3 md:flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl shrink-0">
                <button
                  type="button"
                  onClick={() => setModuleFilter('all')}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    moduleFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Toutes
                </button>
                <button
                  type="button"
                  onClick={() => setModuleFilter('snack')}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    moduleFilter === 'snack'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Utensils className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Snack</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModuleFilter('billetterie')}
                  className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    moduleFilter === 'billetterie'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Billetterie</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 flex-1">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ticket #, bipper, produit..."
                    className="w-full min-h-[38px] bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <label className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-600 font-medium cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={showCancelled}
                    onChange={(e) => setShowCancelled(e.target.checked)}
                    className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                  />
                  <span>Annulées</span>
                </label>
              </div>
            </div>

            {/* Daily Revenue Differentiation Strip (Sur place vs Billetweb) */}
            {todaySummary.totalOrdersCount > 0 && (
              <div className="px-3 sm:px-5 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {moduleFilter !== 'billetterie' && (
                    <span className="text-slate-600">
                      Snack :{' '}
                      <strong className="font-mono text-slate-900 tabular-nums">
                        {todaySummary.onSiteSnackRevenue.toFixed(2).replace('.', ',')} €
                      </strong>
                    </span>
                  )}
                  {moduleFilter !== 'snack' && (
                    <>
                      <span className="text-emerald-800">
                        Billets sur place :{' '}
                        <strong className="font-mono tabular-nums">
                          {todaySummary.onSiteBilletterieRevenue.toFixed(2).replace('.', ',')} €
                        </strong>
                      </span>
                      <span className="text-indigo-700">
                        Billets Billetweb :{' '}
                        <strong className="font-mono tabular-nums">
                          {todaySummary.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €
                        </strong>
                      </span>
                    </>
                  )}
                </div>
                <span className="font-mono font-extrabold text-slate-950 tabular-nums">
                  Total :{' '}
                  {(moduleFilter === 'snack'
                    ? todaySummary.onSiteSnackRevenue
                    : moduleFilter === 'billetterie'
                    ? todaySummary.totalBilletterieRevenue
                    : todaySummary.consolidatedRevenue
                  )
                    .toFixed(2)
                    .replace('.', ',')}{' '}
                  €
                </span>
              </div>
            )}

            {/* Orders List */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 bg-slate-50/40">
              {todayOrders.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    Aucune vente validée aujourd’hui pour ce filtre
                  </p>
                  <p className="text-xs text-slate-500">
                    Les ventes encaissées au cours de la journée apparaissent immédiatement ici.
                  </p>
                </div>
              ) : (
                todayOrders.map((order) => {
                  const isBilletterie =
                    order.module === 'billetterie' ||
                    (!order.module &&
                      order.items.some((it) => it.product.module === 'billetterie'));
                  const isEditingPayment = editingPaymentOrderId === order.id;
                  const isCancelling = cancellingOrderId === order.id;
                  const orderBreakdown = computeOrderRevenueBreakdown(order, products);
                  const displayOrderTotal = orderBreakdown.consolidatedRevenue;

                  return (
                    <div
                      key={order.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all bg-white ${
                        order.isRefunded
                          ? 'border-rose-200 bg-rose-50/30 opacity-80'
                          : 'border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* Left info: #Ticket, time, price on mobile, items */}
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap text-xs">
                              <span className="font-mono font-extrabold text-sm text-slate-950 tabular-nums">
                                Ticket #{order.orderNumber}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="font-mono text-slate-500 tabular-nums">
                                {new Date(order.timestamp).toLocaleTimeString('fr-FR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span
                                className={`font-semibold ${
                                  isBilletterie ? 'text-indigo-700' : 'text-amber-700'
                                }`}
                              >
                                {isBilletterie ? 'Billetterie' : 'Snack'}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="font-semibold text-slate-700">
                                {getPaymentLabel(order.paymentMethod)}
                              </span>
                              {order.sellerName && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-600 font-medium">
                                    Vendeur : <strong className="text-slate-900">{order.sellerName}</strong>
                                  </span>
                                </>
                              )}
                              {order.pagerNumber && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono font-bold text-amber-800">
                                    Bipper #{order.pagerNumber}
                                  </span>
                                </>
                              )}
                              {order.isRefunded && (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                  ANNULÉE
                                </span>
                              )}
                              {order.invoiceSentAt && (
                                <span
                                  className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold inline-flex items-center gap-1"
                                  title={`Envoyée à ${order.invoiceCustomerEmail || ''}`}
                                >
                                  <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span>
                                    Facture PDF
                                    {order.invoiceCustomerName
                                      ? ` · ${order.invoiceCustomerName}`
                                      : ''}
                                  </span>
                                </span>
                              )}
                            </div>

                            {/* Price pinned top-right on mobile */}
                            <span
                              className={`lg:hidden font-mono font-extrabold text-base shrink-0 tabular-nums ${
                                order.isRefunded ? 'line-through text-slate-400' : 'text-slate-950'
                              }`}
                            >
                              {displayOrderTotal.toFixed(2).replace('.', ',')} €
                            </span>
                          </div>

                          {/* Items summary */}
                          <div className="text-xs text-slate-700 leading-relaxed">
                            {order.items.map((it, idx) => {
                              const visibleOpts = getVisibleSelectedOptions(it.selectedOptions);
                              const formulaChoices =
                                it.formulaSelections && it.formulaSelections.length > 0
                                  ? ` [${it.formulaSelections
                                      .map((c) =>
                                        c.extraPrice && c.extraPrice > 0
                                          ? `${c.productName} (+${c.extraPrice
                                              .toFixed(2)
                                              .replace('.', ',')}€)`
                                          : c.productName
                                      )
                                      .join(' + ')}]`
                                  : '';
                              const opts =
                                visibleOpts.length > 0
                                  ? ` (${visibleOpts.map((o) => o.optionName).join(', ')})`
                                  : '';
                              return (
                                <span key={idx}>
                                  {idx > 0 && ' · '}
                                  <strong className="font-mono tabular-nums">{it.quantity}x</strong>{' '}
                                  {it.product.name}
                                  {formulaChoices && (
                                    <span className="text-slate-600 text-[11px] font-medium">
                                      {formulaChoices}
                                    </span>
                                  )}
                                  <span className="text-slate-500 text-[11px]">{opts}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {/* Mobile Structured 2-Row Action Grid (< lg) */}
                        <div className="lg:hidden pt-2.5 border-t border-slate-100 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => onSendInvoice(order)}
                              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                order.invoiceSentAt
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                                  : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-2xs'
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {order.invoiceSentAt ? 'Renvoyer facture' : 'Facture PDF'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onPrintOrder(order)}
                              className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>Réimprimer</span>
                            </button>
                          </div>

                          {!order.isRefunded ? (
                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPaymentOrderId(isEditingPayment ? null : order.id);
                                  setCancellingOrderId(null);
                                }}
                                className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                  isEditingPayment
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                                <span>Paiement</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenContentEditor(order)}
                                className="min-h-[38px] px-2 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                <span>Contenu</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setCancellingOrderId(isCancelling ? null : order.id);
                                  setEditingPaymentOrderId(null);
                                  setReplenishOnCancel(true);
                                }}
                                className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                  isCancelling
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5 shrink-0" />
                                <span>Annuler</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreCancelledOrder(order)}
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Rétablir la vente</span>
                            </button>
                          )}
                        </div>

                        {/* Desktop Inline Actions (lg:) */}
                        <div className="hidden lg:flex items-center justify-end gap-2 shrink-0">
                          <span
                            className={`font-mono font-extrabold text-base mr-2 tabular-nums ${
                              order.isRefunded ? 'line-through text-slate-400' : 'text-slate-950'
                            }`}
                          >
                            {displayOrderTotal.toFixed(2).replace('.', ',')} €
                          </span>

                          <button
                            type="button"
                            onClick={() => onSendInvoice(order)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              order.invoiceSentAt
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-2xs'
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>
                              {order.invoiceSentAt ? 'Renvoyer facture' : 'Envoyer facture'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onPrintOrder(order)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 text-amber-400" />
                            <span>Réimprimer</span>
                          </button>

                          {!order.isRefunded ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPaymentOrderId(isEditingPayment ? null : order.id);
                                  setCancellingOrderId(null);
                                }}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                  isEditingPayment
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Paiement</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenContentEditor(order)}
                                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-amber-700" />
                                <span>Modifier contenu</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setCancellingOrderId(isCancelling ? null : order.id);
                                  setEditingPaymentOrderId(null);
                                  setReplenishOnCancel(true);
                                }}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                                  isCancelling
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Annuler</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreCancelledOrder(order)}
                              className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Rétablir la vente</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Payment Method Editor */}
                      {isEditingPayment && (
                        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl">
                          <span className="text-xs font-bold text-slate-700">
                            Nouveau mode de règlement :
                          </span>
                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                            {paymentMethods
                              .filter((m) => m.isEnabled)
                              .map((method) => {
                                const isCurrent = order.paymentMethod === method.id;
                                return (
                                  <button
                                    key={method.id}
                                    type="button"
                                    onClick={() => handleQuickChangePayment(order, method.id)}
                                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                      isCurrent
                                        ? 'bg-slate-900 text-white border-slate-900'
                                        : 'bg-white hover:bg-amber-50 text-slate-800 border-slate-200 hover:border-amber-300'
                                    }`}
                                  >
                                    {method.name}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      )}

                      {/* Inline Cancel Confirmation */}
                      {isCancelling && (
                        <div className="mt-3 pt-3 border-t border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50 p-3 rounded-xl">
                          <div className="space-y-1">
                            <div className="text-xs font-bold text-rose-900 tabular-nums">
                              Confirmer l’annulation du Ticket #{order.orderNumber} (
                              {order.total.toFixed(2).replace('.', ',')} €) ?
                            </div>
                            <label className="inline-flex items-center gap-2 text-xs text-rose-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={replenishOnCancel}
                                onChange={(e) => setReplenishOnCancel(e.target.checked)}
                                className="rounded text-rose-600 focus:ring-0 cursor-pointer"
                              />
                              <span>Remettre les articles suivis en stock</span>
                            </label>
                          </div>

                          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCancellingOrderId(null)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Garder
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onCancelOrder(order.id, replenishOnCancel);
                                setCancellingOrderId(null);
                              }}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
                            >
                              Annuler ticket
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

      {/* Nested FormulaWizardModal when adding/editing a step-by-step formula inside Content Editor */}
      {formulaModalProduct && (
        <FormulaWizardModal
          product={formulaModalProduct}
          allProducts={products}
          optionGroups={optionGroups}
          onClose={() => {
            setFormulaModalProduct(null);
            setEditingDraftItemIdx(null);
          }}
          onConfirm={handleConfirmDraftItemFormula}
          initialSelections={
            editingDraftItemIdx !== null
              ? draftItems[editingDraftItemIdx]?.formulaSelections
              : undefined
          }
          initialOptions={
            editingDraftItemIdx !== null
              ? draftItems[editingDraftItemIdx]?.selectedOptions
              : undefined
          }
          initialNotes={
            editingDraftItemIdx !== null ? draftItems[editingDraftItemIdx]?.notes : undefined
          }
          submitLabel={editingDraftItemIdx !== null ? 'Enregistrer la formule' : undefined}
        />
      )}

      {/* Nested ProductOptionsModal when editing options of an item inside Content Editor */}
      {optionModalProduct && (
        <ProductOptionsModal
          product={optionModalProduct}
          optionGroups={optionGroups}
          isOpen={true}
          onClose={() => {
            setOptionModalProduct(null);
            setEditingDraftItemIdx(null);
          }}
          onConfirm={handleConfirmDraftItemOptions}
          initialSelectedOptions={
            editingDraftItemIdx !== null
              ? draftItems[editingDraftItemIdx]?.selectedOptions
              : undefined
          }
          initialNotes={
            editingDraftItemIdx !== null ? draftItems[editingDraftItemIdx]?.notes : undefined
          }
          isEditing={editingDraftItemIdx !== null}
        />
      )}
    </div>
  );
};
