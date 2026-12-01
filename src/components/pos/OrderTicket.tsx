import React, { useState } from 'react';
import {
  OrderItem,
  PaymentMethodType,
  PaymentMethodConfig,
  PredefinedDiscount,
} from '../../types';
import { DEFAULT_DISCOUNTS } from '../../data/discounts';
import { getVisibleSelectedOptions } from '../../utils/printUtils';
import {
  getFormulaSelectionsExtra,
  getOrderItemUnitExtras,
  isBilletwebScannedItem,
} from '../../utils/orderRevenue';
import {
  Trash2,
  Plus,
  Minus,
  Pause,
  CreditCard,
  Banknote,
  Ticket,
  Tag,
  Percent,
  Euro,
  X,
  Check,
  Sliders,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react';

interface AppliedDiscount {
  name: string;
  type: 'percent' | 'fixed';
  value: number;
}

interface OrderTicketProps {
  orderNumber: number;
  items: OrderItem[];
  discountPercent: number;
  appliedDiscount?: AppliedDiscount | null;
  discounts?: PredefinedDiscount[];
  paymentMethods: PaymentMethodConfig[];
  activeModule?: 'snack' | 'billetterie';
  onUpdateQuantity: (index: number, delta: number) => void;
  onRemoveItem: (index: number) => void;
  onClearOrder: () => void;
  onSetDiscount: (percent: number, discountObj?: AppliedDiscount | null) => void;
  onHoldOrder: () => void;
  onInitiatePayment: (method: PaymentMethodType) => void;
  onEditItem?: (index: number, item: OrderItem) => void;
  onUnvalidateBilletwebItem?: (index: number, item: OrderItem) => void;
}

export const OrderTicket: React.FC<OrderTicketProps> = ({
  orderNumber,
  items,
  discountPercent,
  appliedDiscount,
  discounts = DEFAULT_DISCOUNTS,
  paymentMethods,
  activeModule = 'snack',
  onUpdateQuantity,
  onRemoveItem,
  onClearOrder,
  onSetDiscount,
  onHoldOrder,
  onInitiatePayment,
  onEditItem,
  onUnvalidateBilletwebItem,
}) => {
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [manualType, setManualType] = useState<'percent' | 'fixed'>('percent');
  const [manualValue, setManualValue] = useState('');
  const [manualName, setManualName] = useState('');

  // Calculate subtotal including selected options and formula step supplements
  const subtotal = items.reduce((acc, current) => {
    const unitPrice = current.product.price + getOrderItemUnitExtras(current);
    return acc + unitPrice * current.quantity;
  }, 0);

  // Compute calculated discount amount from either appliedDiscount or legacy discountPercent
  let calculatedDiscountAmount = 0;
  let activeDiscountLabel = '';

  if (appliedDiscount) {
    activeDiscountLabel = appliedDiscount.name;
    if (appliedDiscount.type === 'percent') {
      calculatedDiscountAmount = (subtotal * appliedDiscount.value) / 100;
    } else {
      calculatedDiscountAmount = Math.min(subtotal, appliedDiscount.value);
    }
  } else if (discountPercent > 0) {
    calculatedDiscountAmount = (subtotal * discountPercent) / 100;
    activeDiscountLabel = `Remise ${discountPercent}%`;
  }

  const total = Math.max(0, subtotal - calculatedDiscountAmount);
  const totalItemsCount = items.reduce((acc, current) => acc + current.quantity, 0);

  const enabledMethods = paymentMethods.filter((m) => m.isEnabled);
  const activeDiscountsList = discounts.filter((d) => d.isEnabled !== false);

  const handleApplyPredefined = (d: PredefinedDiscount) => {
    const equivPercent =
      d.type === 'percent' ? d.value : subtotal > 0 ? (d.value / subtotal) * 100 : 0;

    onSetDiscount(equivPercent, {
      name: `${d.name} (${d.type === 'percent' ? `-${d.value}%` : `-${d.value.toFixed(2)}€`})`,
      type: d.type,
      value: d.value,
    });
    setIsDiscountModalOpen(false);
  };

  const handleApplyManual = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(manualValue.replace(',', '.'));
    if (isNaN(val) || val <= 0) return;

    const label =
      manualName.trim() ||
      (manualType === 'percent' ? `Remise -${val}%` : `Remise -${val.toFixed(2)}€`);
    const equivPercent =
      manualType === 'percent' ? val : subtotal > 0 ? (val / subtotal) * 100 : 0;

    onSetDiscount(equivPercent, {
      name: label,
      type: manualType,
      value: val,
    });
    setIsDiscountModalOpen(false);
    setManualValue('');
    setManualName('');
  };

  const handleRemoveDiscount = () => {
    onSetDiscount(0, null);
    setIsDiscountModalOpen(false);
  };

  const getMethodIcon = (id: PaymentMethodType) => {
    switch (id) {
      case 'cb':
        return <CreditCard className="w-4 h-4 text-sky-600" />;
      case 'especes':
        return <Banknote className="w-4 h-4 text-emerald-600" />;
      case 'resto':
      case 'ancv':
        return <Ticket className="w-4 h-4 text-amber-600" />;
      default:
        return <CreditCard className="w-4 h-4 text-purple-600" />;
    }
  };

  return (
    <div className="w-full lg:w-[420px] bg-white lg:border-l border-slate-200 flex flex-col h-full shrink-0 shadow-xs relative">
      {/* Ticket Header */}
      <div className="px-3.5 py-2.5 sm:p-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-extrabold text-slate-900 font-mono tabular-nums">
            Ticket #{orderNumber}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span
            className={`text-xs font-bold ${
              activeModule === 'billetterie' ? 'text-indigo-700' : 'text-amber-700'
            }`}
          >
            {activeModule === 'billetterie' ? 'Billetterie' : 'Snack'}
          </span>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            ({totalItemsCount} art.)
          </span>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onHoldOrder}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Mettre ce ticket de côté"
            >
              <Pause className="w-3 h-3 text-amber-600" />
              <span>Attente</span>
            </button>
            <button
              type="button"
              onClick={onClearOrder}
              className="min-h-[34px] text-[11px] text-rose-600 hover:text-rose-700 font-bold px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            >
              Vider
            </button>
          </div>
        )}
      </div>

      {/* Ticket Items List */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-slate-50/60">
        {items.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-600">Panier en cours vide</p>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-[220px]">
                Touchez un article dans l’onglet Carte ou scannez un billet Billetweb.
              </p>
            </div>
          </div>
        ) : (
          items.map((item, index) => {
            const isBwItem = isBilletwebScannedItem(item);
            const visibleOptions = getVisibleSelectedOptions(item.selectedOptions);
            const optionsExtra = visibleOptions.reduce((sum, opt) => sum + opt.extraPrice, 0);
            const formulaExtra = getFormulaSelectionsExtra(item.formulaSelections);
            const unitPrice = item.product.price + optionsExtra + formulaExtra;
            const lineTotal = unitPrice * item.quantity;

            return (
              <div
                key={`${item.product.id}-${index}`}
                className="p-3 bg-white rounded-2xl border border-slate-200 space-y-2 shadow-2xs hover:border-amber-300 transition-colors"
              >
                {/* Row 1: Full Product Name + Line Total (hidden for Billetweb scanned items) */}
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => !isBwItem && onEditItem?.(index, item)}
                    className={`flex-1 min-w-0 text-left ${
                      isBwItem ? 'cursor-default' : 'cursor-pointer group'
                    }`}
                    title={
                      isBwItem
                        ? 'Billet Billetweb scanné'
                        : 'Toucher pour modifier les options ou consignes'
                    }
                  >
                    <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-amber-800 leading-snug break-words">
                      {item.product.name}
                    </div>
                  </button>

                  {isBwItem ? (
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold shrink-0">
                      Billetweb
                    </span>
                  ) : (
                    <div className="text-sm font-mono font-extrabold text-slate-900 text-right shrink-0 tabular-nums">
                      {lineTotal.toFixed(2).replace('.', ',')} €
                    </div>
                  )}
                </div>

                {/* Selected Formula Choices, Options & Notes (if any) */}
                {((item.formulaSelections && item.formulaSelections.length > 0) ||
                  visibleOptions.length > 0 ||
                  item.notes ||
                  item.billetwebBarcode) && (
                  <div className="space-y-1">
                    {item.billetwebBarcode && (
                      <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-indigo-700 font-mono">
                        <span>
                          Billetweb #{item.billetwebBarcode}{' '}
                          {item.billetwebValidated ? '· Composté' : '· À valider'}
                        </span>
                        {item.billetwebValidated && onUnvalidateBilletwebItem && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnvalidateBilletwebItem(index, item);
                            }}
                            className="min-h-[26px] px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-sans font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Dévalider</span>
                          </button>
                        )}
                      </div>
                    )}

                    {item.formulaSelections && item.formulaSelections.length > 0 && (
                      <div
                        onClick={() => onEditItem?.(index, item)}
                        className="text-[11px] text-slate-700 bg-amber-50/70 border border-amber-200/80 rounded-xl px-2.5 py-1.5 space-y-0.5 cursor-pointer hover:bg-amber-100/60 transition-colors"
                      >
                        {item.formulaSelections.map((choice, cIdx) => (
                          <div key={cIdx} className="flex items-start justify-between gap-2">
                            <span className="min-w-0 break-words leading-snug">
                              <span className="text-slate-500">→ {choice.stepTitle} : </span>
                              <strong className="text-slate-900">{choice.productName}</strong>
                            </span>
                            {choice.extraPrice && choice.extraPrice > 0 ? (
                              <span className="font-mono text-amber-800 text-[10px] font-semibold tabular-nums shrink-0">
                                +{choice.extraPrice.toFixed(2).replace('.', ',')} €
                              </span>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}

                    {visibleOptions.length > 0 && (
                      <div
                        onClick={() => onEditItem?.(index, item)}
                        className="text-[11px] text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5 space-y-0.5 cursor-pointer hover:bg-amber-50/50 transition-colors"
                      >
                        {visibleOptions.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-start justify-between gap-2">
                            <span className="min-w-0 break-words leading-snug">
                              {opt.groupName} :{' '}
                              <strong className="text-slate-800">{opt.optionName}</strong>
                            </span>
                            {opt.extraPrice > 0 && (
                              <span className="font-mono text-amber-700 text-[10px] font-semibold tabular-nums shrink-0">
                                +{opt.extraPrice.toFixed(2).replace('.', ',')} €
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {item.notes && (
                      <div
                        onClick={() => onEditItem?.(index, item)}
                        className="text-[11px] text-amber-900 italic font-medium bg-amber-50/70 border border-amber-200/70 px-2.5 py-1 rounded-xl cursor-pointer"
                      >
                        Note : « {item.notes} »
                      </div>
                    )}
                  </div>
                )}

                {/* Row 2: Unit price + Options trigger on Left, Ergonomic Quantity Steppers + Delete on Right */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {isBwItem ? (
                      <span className="text-[11px] text-indigo-600 font-semibold">
                        Prépayé en ligne
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {unitPrice.toFixed(2).replace('.', ',')} € / u
                      </span>
                    )}

                    {!isBwItem && onEditItem && (
                      <button
                        type="button"
                        onClick={() => onEditItem(index, item)}
                        className="min-h-[30px] px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>
                          {item.product.isFormula && item.product.formulaSteps?.length
                            ? 'Modifier formule'
                            : item.product.module === 'billetterie'
                            ? 'Note'
                            : 'Options / Note'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(index, -1)}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 border border-slate-200 text-slate-800 flex items-center justify-center transition-all cursor-pointer"
                      aria-label="Diminuer la quantité"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>

                    <span className="text-xs font-mono font-extrabold text-slate-900 w-6 text-center tabular-nums">
                      {item.quantity}
                    </span>

                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(index, 1)}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl bg-amber-400/90 hover:bg-amber-400 active:scale-95 text-slate-950 flex items-center justify-center transition-all cursor-pointer"
                      aria-label="Augmenter la quantité"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(index)}
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer ml-0.5"
                      title="Supprimer la ligne"
                      aria-label="Supprimer la ligne"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Ticket Footer & Payment Controls */}
      <div className="p-3 sm:p-4 bg-white border-t border-slate-200 space-y-2.5 shrink-0">
        {/* Discount & Savory Info Row */}
        {items.length > 0 && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsDiscountModalOpen(true)}
                className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                  calculatedDiscountAmount > 0
                    ? 'bg-amber-100 text-amber-950 border-amber-300 shadow-2xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate max-w-[160px]">
                  {calculatedDiscountAmount > 0 ? activeDiscountLabel : 'Remise'}
                </span>
              </button>

              {calculatedDiscountAmount > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  className="w-8 h-8 flex items-center justify-center hover:bg-slate-100 rounded-lg text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Annuler la remise"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {items.some(
              (i) => i.product.isSavory || i.formulaSelections?.some((c) => c.isSavory)
            ) && (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                Salé · Bipper requis
              </span>
            )}
          </div>
        )}

        {/* Totals Summary */}
        <div className="space-y-1 text-xs">
          {calculatedDiscountAmount > 0 && (
            <div className="flex justify-between text-emerald-700 font-semibold text-[11px]">
              <span className="truncate pr-2">
                Sous-total {subtotal.toFixed(2).replace('.', ',')} € · {activeDiscountLabel}
              </span>
              <span className="font-mono tabular-nums shrink-0">
                -{calculatedDiscountAmount.toFixed(2).replace('.', ',')} €
              </span>
            </div>
          )}

          <div className="flex items-baseline justify-between">
            <span className="text-xs sm:text-sm font-bold text-slate-600">
              {items.length > 0 && total === 0 && items.every((i) => isBilletwebScannedItem(i))
                ? 'À régler sur place :'
                : 'Net à payer :'}
            </span>
            {items.length > 0 && total === 0 && items.every((i) => isBilletwebScannedItem(i)) ? (
              <span className="text-sm sm:text-base font-extrabold text-indigo-700">
                Prépayé Billetweb
              </span>
            ) : (
              <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                {total.toFixed(2).replace('.', ',')} €
              </span>
            )}
          </div>
        </div>

        {/* Dynamic Payment Buttons */}
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {enabledMethods.map((method) => (
              <button
                key={method.id}
                type="button"
                disabled={items.length === 0}
                onClick={() => onInitiatePayment(method.id)}
                className="min-h-[48px] py-2 px-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-300 rounded-xl flex flex-col items-center justify-center gap-1 text-slate-900 transition-colors cursor-pointer active:scale-95 shadow-2xs"
              >
                {getMethodIcon(method.id)}
                <span className="text-[11px] font-bold text-center leading-tight truncate w-full">
                  {method.name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>

          {items.length > 0 && total === 0 && items.some((i) => isBilletwebScannedItem(i)) ? (
            <button
              type="button"
              onClick={() => onInitiatePayment('billetweb')}
              className="w-full min-h-[46px] py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>Valider l’entrée Billetweb</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => onInitiatePayment('cb')}
              className="w-full min-h-[46px] py-2.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Encaisser / Diviser le paiement</span>
            </button>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL: SÉLECTION DE RÉDUCTION (PRÉENREGISTRÉE OU MANUELLE)     */}
      {/* ============================================================== */}
      {isDiscountModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setIsDiscountModalOpen(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 pb-6 sm:p-6 shadow-2xl border border-slate-200 space-y-4 text-slate-900 max-h-[90dvh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Appliquer une Réduction</h3>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Sous-total panier : {subtotal.toFixed(2).replace('.', ',')} €
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDiscountModalOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* SECTION 1: RÉDUCTIONS PRÉENREGISTRÉES */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">
                Remises préenregistrées en 1 clic :
              </span>
              <div className="grid grid-cols-2 gap-2">
                {activeDiscountsList.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleApplyPredefined(d)}
                    className="min-h-[48px] p-2.5 rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/60 transition-all text-left flex items-center justify-between cursor-pointer"
                  >
                    <div className="truncate pr-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{d.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                        {d.type === 'percent' ? `-${d.value} %` : `-${d.value.toFixed(2)} €`}
                      </div>
                    </div>
                    <span className="text-xs font-bold font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0 tabular-nums">
                      {d.type === 'percent' ? `-${d.value}%` : `-${d.value}€`}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* SECTION 2: RÉDUCTION MISE À LA MAIN */}
            <form
              onSubmit={handleApplyManual}
              className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3"
            >
              <span className="text-xs font-bold text-slate-800 block">
                Remise personnalisée (mise à la main) :
              </span>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setManualType('percent')}
                  className={`min-h-[40px] py-1.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    manualType === 'percent'
                      ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <Percent className="w-3.5 h-3.5" />
                  <span>Pourcentage (%)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManualType('fixed')}
                  className={`min-h-[40px] py-1.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    manualType === 'fixed'
                      ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <Euro className="w-3.5 h-3.5" />
                  <span>En Euros (€)</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Valeur {manualType === 'percent' ? '(%)' : '(€)'} *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={manualType === 'percent' ? 100 : subtotal}
                    required
                    value={manualValue}
                    onChange={(e) => setManualValue(e.target.value)}
                    placeholder={manualType === 'percent' ? 'Ex: 12' : 'Ex: 4.50'}
                    className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Motif (facultatif)
                  </label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Ex: CE, Fête..."
                    className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm sm:text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!manualValue}
                className="w-full min-h-[44px] py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer shadow-2xs"
              >
                Appliquer cette remise manuelle
              </button>
            </form>

            <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
              {calculatedDiscountAmount > 0 && (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  className="flex-1 min-h-[42px] py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs rounded-xl transition-colors cursor-pointer border border-rose-200"
                >
                  Supprimer la remise
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsDiscountModalOpen(false)}
                className="flex-1 min-h-[42px] py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
