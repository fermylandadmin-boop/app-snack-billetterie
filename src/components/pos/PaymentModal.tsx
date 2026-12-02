import React, { useState, useEffect } from 'react';
import {
  PaymentMethodType,
  CompletedOrder,
  OrderItem,
  PaymentMethodConfig,
  PaymentSplit,
  ProductModule,
  TicketCustomizationConfig,
} from '../../types';
import { buildInvoiceNumber, sendInvoiceEmailAutomatically } from '../../utils/printUtils';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import { GmailAuthState, subscribeToGmailAuth } from '../../services/gmailAuth';
import { GoogleGmailConnectButton } from '../common/GoogleGmailConnectButton';
import {
  X,
  Check,
  CreditCard,
  Banknote,
  Ticket,
  Bell,
  Split,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Printer,
  Mail,
  ArrowRight,
} from 'lucide-react';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMethod: PaymentMethodType;
  paymentMethods: PaymentMethodConfig[];
  total: number;
  items: OrderItem[];
  orderNumber: number;
  discountPercent: number;
  discountAmount?: number;
  discountName?: string;
  module: ProductModule;
  ticketConfig?: TicketCustomizationConfig;
  activeSeller?: string;
  onConfirmPayment: (order: CompletedOrder) => void;
  onUpdateOrder?: (order: CompletedOrder) => void;
  onPrintTicket?: (order: CompletedOrder) => void;
  onSendInvoice?: (order: CompletedOrder) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  initialMethod,
  paymentMethods,
  total,
  items,
  orderNumber,
  discountPercent,
  discountAmount,
  discountName,
  module,
  ticketConfig = DEFAULT_TICKET_CONFIG,
  activeSeller,
  onConfirmPayment,
  onUpdateOrder,
  onPrintTicket,
  onSendInvoice,
}) => {
  // Mode: single payment or split payment
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodType>(initialMethod);

  // Single payment state
  const [singleTendered, setSingleTendered] = useState<number>(total);

  // ANCV voucher + automatic complement state
  const [ancvAmountInput, setAncvAmountInput] = useState<string>(total.toFixed(2));
  const [ancvComplementMethod, setAncvComplementMethod] = useState<'cb' | 'especes'>('cb');
  const [ancvCashTendered, setAncvCashTendered] = useState<number>(0);

  // Split payment state
  const [splits, setSplits] = useState<PaymentSplit[]>([]);
  const [currentSplitMethod, setCurrentSplitMethod] = useState<PaymentMethodType>('cb');
  const [currentSplitAmount, setCurrentSplitAmount] = useState<string>('');

  // Bipper / Pager state (required for savory items)
  const [pagerNumber, setPagerNumber] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [completedRecord, setCompletedRecord] = useState<CompletedOrder | null>(null);

  // Instant automatic PDF invoice dispatch
  const [quickInvoiceEmail, setQuickInvoiceEmail] = useState('');
  const [quickInvoiceLastName, setQuickInvoiceLastName] = useState('');
  const [quickInvoiceFirstName, setQuickInvoiceFirstName] = useState('');
  const [confirmAutoSendEmail, setConfirmAutoSendEmail] = useState(true);
  const [quickEmailStatus, setQuickEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle'
  );
  const [quickEmailError, setQuickEmailError] = useState('');
  const [gmailState, setGmailState] = useState<GmailAuthState>({
    user: null,
    hasToken: false,
    email: null,
  });
  const [serverEmailStatus, setServerEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    brevoConfigured: boolean;
    sender: string | null;
  }>({
    configured: false,
    provider: 'none',
    brevoConfigured: false,
    sender: null,
  });

  useEffect(() => {
    const unsubscribe = subscribeToGmailAuth(setGmailState);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data) => {
        if (data?.email) {
          setServerEmailStatus({
            configured: Boolean(data.email.configured),
            provider: data.email.provider || 'none',
            brevoConfigured: Boolean(data.email.brevoConfigured),
            sender: data.email.brevoSender || data.email.sender || null,
          });
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Check if order contains savory items (including chosen savory items inside a step-by-step formula)
  const hasSavory = items.some(
    (it) => it.product.isSavory || it.formulaSelections?.some((c) => c.isSavory)
  );

  useEffect(() => {
    setSelectedMethod(initialMethod);
    setSingleTendered(total);
    setAncvAmountInput(total.toFixed(2));
    setAncvComplementMethod('cb');
    setAncvCashTendered(0);
    setSplits([]);
    setCurrentSplitAmount('');
    setIsSplitMode(false);
    setPagerNumber('');
    setIsSuccess(false);
    setIsProcessing(false);
    setCompletedRecord(null);
    setQuickInvoiceEmail('');
    setQuickInvoiceLastName('');
    setQuickInvoiceFirstName('');
    setConfirmAutoSendEmail(true);
    setQuickEmailStatus('idle');
    setQuickEmailError('');
  }, [isOpen, initialMethod, total]);

  if (!isOpen) return null;

  // Split calculation
  const totalPaidInSplits = splits.reduce((acc, s) => acc + s.amount, 0);
  const remainingDue = Math.max(0, Math.round((total - totalPaidInSplits) * 100) / 100);

  // Single cash calculation
  const isCash = selectedMethod === 'especes';
  const cashChangeDue = isCash ? Math.max(0, singleTendered - total) : 0;

  // ANCV calculation & automatic complement
  const isAncv = selectedMethod === 'ancv';
  const parsedAncvAmount = isAncv
    ? Math.max(0, Math.round((parseFloat(ancvAmountInput.replace(',', '.')) || 0) * 100) / 100)
    : 0;
  const ancvComplementDue = isAncv
    ? Math.max(0, Math.round((total - parsedAncvAmount) * 100) / 100)
    : 0;
  const ancvOverpayment = isAncv
    ? Math.max(0, Math.round((parsedAncvAmount - total) * 100) / 100)
    : 0;
  const hasAncvComplement = isAncv && parsedAncvAmount > 0 && ancvComplementDue > 0.001;
  const effectiveAncvCashTendered =
    ancvCashTendered >= ancvComplementDue ? ancvCashTendered : ancvComplementDue;
  const ancvCashChangeDue =
    hasAncvComplement && ancvComplementMethod === 'especes'
      ? Math.max(0, Math.round((effectiveAncvCashTendered - ancvComplementDue) * 100) / 100)
      : 0;

  const isAncvSufficient =
    !isAncv ||
    (parsedAncvAmount > 0 &&
      (!hasAncvComplement ||
        ancvComplementMethod !== 'especes' ||
        effectiveAncvCashTendered >= ancvComplementDue - 0.001));

  const isSingleSufficient = isCash
    ? singleTendered >= total
    : isAncv
    ? isAncvSufficient
    : true;

  // Validation rules
  const isSplitFullyPaid = splits.length > 0 && remainingDue <= 0.001;
  const isPaymentValid = isSplitMode ? isSplitFullyPaid : isSingleSufficient;
  const isBipperValid = !hasSavory || pagerNumber.trim().length > 0;
  const canValidate = isPaymentValid && isBipperValid && !isProcessing;

  const handleAddSplit = (amountToAdd?: number, methodToUse?: PaymentMethodType) => {
    const amt =
      amountToAdd !== undefined ? amountToAdd : parseFloat(currentSplitAmount.replace(',', '.'));
    if (isNaN(amt) || amt <= 0) return;

    const method = methodToUse || currentSplitMethod;
    const finalAmount = Math.min(amt, remainingDue > 0 ? remainingDue : amt);
    const rounded = Math.round(finalAmount * 100) / 100;

    setSplits((prev) => [...prev, { method, amount: rounded }]);

    const newRemaining = Math.max(0, Math.round((remainingDue - rounded) * 100) / 100);
    if (newRemaining > 0) {
      setCurrentSplitAmount(newRemaining.toFixed(2));
      if (method === 'cb') {
        setCurrentSplitMethod('especes');
      } else {
        setCurrentSplitMethod('cb');
      }
    } else {
      setCurrentSplitAmount('');
    }
  };

  const handleQuickHalfSplit = () => {
    const half = Math.round((total / 2) * 100) / 100;
    const secondHalf = Math.round((total - half) * 100) / 100;
    setSplits([
      { method: 'cb', amount: half },
      { method: 'especes', amount: secondHalf },
    ]);
    setCurrentSplitAmount('');
  };

  const handleRemoveSplit = (index: number) => {
    setSplits((prev) => prev.filter((_, i) => i !== index));
  };

  const handleValidate = () => {
    if (!canValidate) return;

    setIsProcessing(true);

    const quickFullName =
      [quickInvoiceFirstName.trim(), quickInvoiceLastName.trim()].filter(Boolean).join(' ') ||
      'Client';
    const invNumber = buildInvoiceNumber(orderNumber, ticketConfig);
    const hasQuickInvoice =
      confirmAutoSendEmail && quickInvoiceEmail.trim() && quickInvoiceEmail.includes('@');

    // Determine final paymentMethod, splits, amountTendered, and changeGiven (handling ANCV + complement cleanly)
    let finalPaymentMethod: PaymentMethodType | 'mixte' = isSplitMode ? 'mixte' : selectedMethod;
    let finalSplits: PaymentSplit[] = isSplitMode
      ? splits
      : [{ method: selectedMethod, amount: total }];
    let finalTendered = isSplitMode ? totalPaidInSplits : isCash ? singleTendered : total;
    let finalChange = isSplitMode ? 0 : cashChangeDue;

    if (!isSplitMode && isAncv) {
      if (hasAncvComplement) {
        finalPaymentMethod = 'mixte';
        finalSplits = [
          { method: 'ancv', amount: parsedAncvAmount },
          { method: ancvComplementMethod, amount: ancvComplementDue },
        ];
        finalTendered =
          ancvComplementMethod === 'especes'
            ? Math.round((parsedAncvAmount + effectiveAncvCashTendered) * 100) / 100
            : total;
        finalChange = ancvComplementMethod === 'especes' ? ancvCashChangeDue : 0;
      } else {
        finalPaymentMethod = 'ancv';
        finalSplits = [{ method: 'ancv', amount: total }];
        finalTendered = parsedAncvAmount > 0 ? parsedAncvAmount : total;
        finalChange = 0; // Pas de rendu monnaie sur Chèques-Vacances ANCV
      }
    }

    const completed: CompletedOrder = {
      id: `ord-${Date.now()}`,
      orderNumber,
      timestamp: new Date().toISOString(),
      items: [...items],
      total,
      module,
      paymentMethod: finalPaymentMethod,
      splitPayments: finalSplits,
      amountTendered: finalTendered,
      changeGiven: finalChange,
      discountPercent,
      discountAmount,
      discountName,
      sellerName: activeSeller?.trim() || undefined,
      pagerNumber: hasSavory ? pagerNumber.trim() : undefined,
      hasSavory,
      kitchenStatus: hasSavory ? 'pending' : undefined,
      isRefunded: false,
      ...(hasQuickInvoice
        ? {
            invoiceNumber: invNumber,
            invoiceCustomerFirstName: quickInvoiceFirstName.trim() || undefined,
            invoiceCustomerLastName: quickInvoiceLastName.trim() || undefined,
            invoiceCustomerName: quickFullName,
            invoiceCustomerEmail: quickInvoiceEmail.trim(),
          }
        : {}),
    };

    setCompletedRecord(completed);
    onConfirmPayment(completed);

    setIsProcessing(false);
    setIsSuccess(true);

    if (hasQuickInvoice) {
      setQuickEmailStatus('sending');
      const sentAt = new Date().toISOString();
      sendInvoiceEmailAutomatically(
        completed,
        {
          invoiceNumber: invNumber,
          orderId: completed.id,
          customerFirstName: quickInvoiceFirstName.trim() || undefined,
          customerLastName: quickInvoiceLastName.trim() || undefined,
          customerName: quickFullName,
          customerEmail: quickInvoiceEmail.trim(),
          sentAt,
        },
        ticketConfig
      ).then((res) => {
        if (res.ok) {
          setQuickEmailStatus('sent');
          const withSentAt: CompletedOrder = { ...completed, invoiceSentAt: sentAt };
          setCompletedRecord(withSentAt);
          onUpdateOrder?.(withSentAt);
        } else {
          setQuickEmailStatus('error');
          setQuickEmailError(res.error || "Erreur d'envoi automatique du PDF");
        }
      });
    }
  };

  const getMethodIcon = (m: PaymentMethodType) => {
    switch (m) {
      case 'cb':
        return <CreditCard className="w-4 h-4 text-sky-600 shrink-0" />;
      case 'especes':
        return <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />;
      case 'resto':
      case 'ancv':
        return <Ticket className="w-4 h-4 text-amber-600 shrink-0" />;
      default:
        return <CreditCard className="w-4 h-4 text-purple-600 shrink-0" />;
    }
  };

  const getMethodName = (m: PaymentMethodType) => {
    return paymentMethods.find((pm) => pm.id === m)?.name || m.toUpperCase();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none">
      <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] sm:max-h-[94vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 pb-safe">
        {/* Mobile Bottom-Sheet Grab Handle */}
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {!isSuccess ? (
          <>
            {/* Sticky Header */}
            <div className="px-4 sm:px-6 pt-3 pb-3.5 border-b border-slate-100 shrink-0 space-y-3 bg-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Règlement Ticket #{orderNumber}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {module === 'snack' ? 'Caisse Snack' : 'Caisse Billetterie'} · {items.length}{' '}
                    ligne(s)
                    {activeSeller?.trim() ? ` · Vendeur : ${activeSeller.trim()}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fermer"
                  className="min-w-[40px] min-h-[40px] -mr-1.5 -mt-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Switcher: Unique vs Divisé */}
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSplitMode(false)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    !isSplitMode
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paiement Unique
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSplitMode(true);
                    if (splits.length === 0) {
                      setCurrentSplitAmount(remainingDue.toString());
                    }
                  }}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    isSplitMode
                      ? 'bg-white text-amber-700 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Split className="w-3.5 h-3.5 text-amber-600" />
                  <span>Diviser la note</span>
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {/* Total Display */}
              <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600">Total net à payer</span>
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                  {total.toFixed(2).replace('.', ',')} €
                </span>
              </div>

              {/* SECTION 1: BIPPER NUMBER (MANDATORY IF SAVORY) */}
              {hasSavory && (
                <div
                  className={`p-3.5 sm:p-4 rounded-2xl border space-y-2.5 transition-all ${
                    pagerNumber.trim()
                      ? 'bg-emerald-50/80 border-emerald-300'
                      : 'bg-amber-50 border-amber-300 ring-2 ring-amber-400/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell
                        className={`w-4 h-4 shrink-0 ${
                          pagerNumber.trim() ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      />
                      <span className="text-xs font-black text-slate-900 uppercase tracking-tight truncate">
                        Bipper Client (Obligatoire)
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider shrink-0">
                      Cuisine
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Commande salée : attribuez un numéro de bipper pour appeler le client dès que la
                    cuisine est prête.
                  </p>

                  {/* Stacked input + swipeable quick presets so phones never crush the input */}
                  <div className="space-y-2">
                    <input
                      type="text"
                      inputMode="text"
                      value={pagerNumber}
                      onChange={(e) =>
                        setPagerNumber(e.target.value.replace(/[^0-9a-zA-Z-]/g, ''))
                      }
                      placeholder="Saisir N° bipper (ex: 12, 05, A3...)"
                      className="w-full min-h-[42px] bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-bold font-mono text-slate-900 focus:outline-none focus:border-amber-500 placeholder-slate-400 tabular-nums"
                    />

                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {['1', '2', '3', '4', '5', '6', '8', '10', '12'].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setPagerNumber(num)}
                          className={`min-h-[38px] min-w-[44px] px-2.5 py-1.5 text-xs font-mono font-bold rounded-xl border transition-colors cursor-pointer shrink-0 tabular-nums ${
                            pagerNumber === num
                              ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          #{num}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!pagerNumber.trim() && (
                    <p className="text-[11px] text-rose-600 font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Numéro de bipper requis avant encaissement.</span>
                    </p>
                  )}
                </div>
              )}

              {/* SECTION 2: PAYMENT INTERFACE */}
              {!isSplitMode ? (
                /* ================= MODE UNIQUE ================= */
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Mode de règlement
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {paymentMethods
                        .filter((m) => m.isEnabled)
                        .map((pm) => (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setSelectedMethod(pm.id)}
                            className={`min-h-[54px] p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                              selectedMethod === pm.id
                                ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-2xs font-bold'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-semibold'
                            }`}
                          >
                            {getMethodIcon(pm.id)}
                            <span className="text-xs truncate max-w-full">
                              {pm.name.split(' ')[0]}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Cash Specific tendered & change */}
                  {isCash && (
                    <div className="space-y-2.5 p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-200">
                      <label className="text-xs font-bold text-slate-700 block">
                        Montant remis en espèces :
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <button
                          type="button"
                          onClick={() => setSingleTendered(total)}
                          className={`min-h-[40px] py-1.5 px-2 text-xs font-mono font-bold rounded-xl border cursor-pointer transition-colors ${
                            singleTendered === total
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-800 border-slate-200'
                          }`}
                        >
                          Exact
                        </button>
                        {[10, 20, 50].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setSingleTendered(val)}
                            className={`min-h-[40px] py-1.5 px-2 text-xs font-mono font-bold rounded-xl border cursor-pointer transition-colors tabular-nums ${
                              singleTendered === val
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-800 border-slate-200'
                            }`}
                          >
                            {val} €
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-emerald-200/70">
                        <span className="text-xs text-slate-600 font-semibold">
                          Monnaie à rendre
                        </span>
                        <span className="text-xl font-mono font-extrabold text-emerald-800 tabular-nums">
                          {cashChangeDue.toFixed(2).replace('.', ',')} €
                        </span>
                      </div>
                    </div>
                  )}

                  {/* ANCV Specific Voucher Amount + Automatic Complement Selector */}
                  {isAncv && (
                    <div className="space-y-3 p-3.5 bg-amber-50/70 rounded-2xl border border-amber-200">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-800">
                          Montant remis en Chèques-Vacances ANCV :
                        </label>
                        <span className="text-[11px] font-mono text-amber-800 tabular-nums">
                          Total : {total.toFixed(2).replace('.', ',')} €
                        </span>
                      </div>

                      {/* Quick ANCV Presets (10€, 20€, 25€, 30€, 40€, 50€, Exact) */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {[10, 20, 25, 30, 40, 50].map((val) => {
                          const isPresetSelected = Math.abs(parsedAncvAmount - val) < 0.001;
                          return (
                            <button
                              key={val}
                              type="button"
                              onClick={() => {
                                setAncvAmountInput(val.toString());
                                const rem = Math.max(0, Math.round((total - val) * 100) / 100);
                                setAncvCashTendered(rem);
                              }}
                              className={`min-h-[38px] px-3 py-1.5 text-xs font-mono font-bold rounded-xl border cursor-pointer transition-colors shrink-0 tabular-nums whitespace-nowrap ${
                                isPresetSelected
                                  ? 'bg-amber-500 text-slate-950 border-amber-600'
                                  : 'bg-white text-slate-800 border-slate-200 hover:bg-amber-100/60'
                              }`}
                            >
                              {val} €
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => {
                            setAncvAmountInput(total.toFixed(2));
                            setAncvCashTendered(0);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-mono font-bold rounded-xl border cursor-pointer transition-colors shrink-0 tabular-nums whitespace-nowrap ${
                            Math.abs(parsedAncvAmount - total) < 0.001
                              ? 'bg-amber-500 text-slate-950 border-amber-600'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-amber-100/60'
                          }`}
                        >
                          100% ANCV ({total.toFixed(2).replace('.', ',')} €)
                        </button>
                      </div>

                      {/* Free decimal input for ANCV amount */}
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={ancvAmountInput}
                          onChange={(e) => {
                            const valStr = e.target.value;
                            setAncvAmountInput(valStr);
                            const num = parseFloat(valStr.replace(',', '.')) || 0;
                            const rem = Math.max(0, Math.round((total - num) * 100) / 100);
                            setAncvCashTendered(rem);
                          }}
                          placeholder="Montant ANCV (ex: 20)"
                          className="w-full min-h-[42px] bg-white border border-amber-300 rounded-xl pl-3.5 pr-8 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500 tabular-nums"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                          €
                        </span>
                      </div>

                      {/* Automatic Complement Proposal when ANCV < Total */}
                      {hasAncvComplement && (
                        <div className="p-3 bg-white rounded-xl border border-amber-200 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900">
                              Complément à régler :
                            </span>
                            <span className="text-lg font-mono font-black text-amber-700 tabular-nums">
                              {ancvComplementDue.toFixed(2).replace('.', ',')} €
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setAncvComplementMethod('cb')}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                                ancvComplementMethod === 'cb'
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              <CreditCard className="w-4 h-4 shrink-0" />
                              <span>Complément CB</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAncvComplementMethod('especes');
                                setAncvCashTendered(ancvComplementDue);
                              }}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                                ancvComplementMethod === 'especes'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              <Banknote className="w-4 h-4 shrink-0" />
                              <span>Complément Espèces</span>
                            </button>
                          </div>

                          {/* Cash change calculator strictly on the cash complement */}
                          {ancvComplementMethod === 'especes' && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                              <span className="text-[11px] font-bold text-slate-600 block">
                                Espèces remises pour le complément :
                              </span>
                              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                <button
                                  type="button"
                                  onClick={() => setAncvCashTendered(ancvComplementDue)}
                                  className={`min-h-[34px] px-2.5 py-1 text-xs font-mono font-bold rounded-lg border cursor-pointer shrink-0 tabular-nums ${
                                    Math.abs(effectiveAncvCashTendered - ancvComplementDue) < 0.001
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-50 text-slate-800 border-slate-200'
                                  }`}
                                >
                                  Appoint
                                </button>
                                {[5, 10, 20, 50]
                                  .filter((v) => v >= ancvComplementDue)
                                  .map((val) => (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() => setAncvCashTendered(val)}
                                      className={`min-h-[34px] px-2.5 py-1 text-xs font-mono font-bold rounded-lg border cursor-pointer shrink-0 tabular-nums ${
                                        Math.abs(effectiveAncvCashTendered - val) < 0.001
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-slate-50 text-slate-800 border-slate-200'
                                      }`}
                                    >
                                      {val} €
                                    </button>
                                  ))}
                              </div>
                              <div className="flex items-center justify-between pt-1">
                                <span className="text-xs text-slate-600 font-semibold">
                                  Monnaie à rendre sur espèces
                                </span>
                                <span className="text-base font-mono font-extrabold text-emerald-700 tabular-nums">
                                  {ancvCashChangeDue.toFixed(2).replace('.', ',')} €
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Overpayment notice when ANCV > Total */}
                      {ancvOverpayment > 0.001 && (
                        <div className="p-2.5 rounded-xl bg-amber-100/80 border border-amber-300 text-[11px] font-semibold text-amber-950 flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <span>
                            Pas de rendu monnaie sur Chèques-Vacances ANCV (trop-perçu de{' '}
                            <strong className="font-mono tabular-nums">
                              {ancvOverpayment.toFixed(2).replace('.', ',')} €
                            </strong>{' '}
                            non rendu).
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* ================= MODE DIVISÉ / MULTI-RÈGLEMENTS ================= */
                <div className="space-y-3.5">
                  {/* Remaining banner */}
                  <div
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                      remainingDue <= 0.001
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold uppercase tracking-wider block">
                        {remainingDue <= 0.001 ? 'Totalité réglée !' : 'Reste à régler'}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Payé : {totalPaidInSplits.toFixed(2).replace('.', ',')} € /{' '}
                        {total.toFixed(2).replace('.', ',')} €
                      </span>
                    </div>
                    <span className="text-2xl font-black font-mono tabular-nums shrink-0">
                      {remainingDue.toFixed(2).replace('.', ',')} €
                    </span>
                  </div>

                  {/* List of current split payments */}
                  {splits.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-xs font-bold text-slate-700">
                        Versements enregistrés
                      </span>
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                        {splits.map((s, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {getMethodIcon(s.method)}
                              <span className="font-semibold text-slate-800 truncate">
                                {getMethodName(s.method)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="font-mono font-bold text-slate-900 tabular-nums">
                                {s.amount.toFixed(2).replace('.', ',')} €
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSplit(idx)}
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                                title="Supprimer ce versement"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add a new payment slice if not fully paid */}
                  {remainingDue > 0.001 && (
                    <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                        <span>Ajouter un versement</span>
                        <div className="flex items-center gap-3">
                          {splits.length === 0 && (
                            <button
                              type="button"
                              onClick={handleQuickHalfSplit}
                              className="text-indigo-600 hover:text-indigo-800 text-[11px] font-semibold underline cursor-pointer"
                            >
                              50 / 50
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAddSplit(remainingDue)}
                            className="text-amber-700 hover:text-amber-800 text-[11px] font-semibold underline cursor-pointer tabular-nums"
                          >
                            Solder ({remainingDue.toFixed(2).replace('.', ',')} €)
                          </button>
                        </div>
                      </div>

                      {/* Method picker for this slice */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {paymentMethods
                          .filter((m) => m.isEnabled)
                          .map((pm) => (
                            <button
                              key={pm.id}
                              type="button"
                              onClick={() => setCurrentSplitMethod(pm.id)}
                              className={`min-h-[38px] py-1.5 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                currentSplitMethod === pm.id
                                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {getMethodIcon(pm.id)}
                              <span className="truncate">{pm.name.split(' ')[0]}</span>
                            </button>
                          ))}
                      </div>

                      {/* Amount input & validate button */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="relative flex-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={currentSplitAmount}
                            onChange={(e) => setCurrentSplitAmount(e.target.value)}
                            placeholder={`Montant (max ${remainingDue} €)`}
                            className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl pl-3 pr-7 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-500 tabular-nums"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            €
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddSplit()}
                          disabled={!currentSplitAmount || parseFloat(currentSplitAmount) <= 0}
                          className="min-h-[40px] py-2 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Ajouter versement</span>
                        </button>
                      </div>

                      {/* Quick amount presets */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                        {[5, 10, 15, 20, 30, 50]
                          .filter((val) => val <= remainingDue)
                          .map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => handleAddSplit(val)}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700 cursor-pointer shrink-0 tabular-nums"
                            >
                              +{val} €
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Instant Automatic PDF Invoice Field */}
              {ticketConfig.invoiceAutoSendOnCheckout !== false && (
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Facture PDF par e-mail (optionnel)</span>
                    </span>
                    {ticketConfig.invoiceEmailProvider === 'brevo' ||
                    (ticketConfig.invoiceEmailProvider !== 'gmail_oauth' &&
                      serverEmailStatus.brevoConfigured &&
                      !gmailState.hasToken) ? (
                      serverEmailStatus.brevoConfigured ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px]">
                          ✓ Envoi Brevo actif{serverEmailStatus.sender ? ` (${serverEmailStatus.sender})` : ''}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                          Brevo non configuré (voir Admin &gt; Factures)
                        </span>
                      )
                    ) : (
                      !gmailState.hasToken && (
                        <GoogleGmailConnectButton gmailState={gmailState} compact />
                      )
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickInvoiceLastName}
                      onChange={(e) => setQuickInvoiceLastName(e.target.value)}
                      placeholder="Nom client"
                      className="w-full min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                    <input
                      type="text"
                      value={quickInvoiceFirstName}
                      onChange={(e) => setQuickInvoiceFirstName(e.target.value)}
                      placeholder="Prénom"
                      className="w-full min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                    <input
                      type="email"
                      value={quickInvoiceEmail}
                      onChange={(e) => setQuickInvoiceEmail(e.target.value)}
                      placeholder="E-mail client"
                      className="col-span-2 sm:col-span-1 w-full min-h-[38px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  {quickInvoiceEmail.trim().includes('@') && (
                    <label className="flex items-start gap-2 pt-0.5 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmAutoSendEmail}
                        onChange={(e) => setConfirmAutoSendEmail(e.target.checked)}
                        className="mt-0.5 rounded text-amber-500 focus:ring-0 cursor-pointer"
                      />
                      <span>
                        Envoyer la facture PDF ({total.toFixed(2).replace('.', ',')} €) à{' '}
                        <strong className="font-mono">{quickInvoiceEmail.trim()}</strong>
                        {gmailState.email ? ` depuis ${gmailState.email}` : ''} dès validation.
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Validation Footer */}
            <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white shrink-0">
              <button
                type="button"
                onClick={handleValidate}
                disabled={!canValidate}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm disabled:opacity-40 disabled:cursor-not-allowed bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950"
              >
                <Check className="w-5 h-5 shrink-0" />
                <span className="truncate">
                  {hasSavory && !pagerNumber.trim()
                    ? 'Indiquer le Bipper pour Encaisser'
                    : isSplitMode && remainingDue > 0.001
                    ? `Reste à payer : ${remainingDue.toFixed(2).replace('.', ',')} €`
                    : 'Valider et Clôturer la Vente'}
                </span>
              </button>
            </div>
          </>
        ) : (
          /* Confirmation & Quick Actions (Print / Invoice / Next Sale) */
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 flex flex-col items-center justify-center text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <h4 className="text-xl font-black text-slate-900">Paiement Encaissé !</h4>
              <p className="text-xs text-slate-500 font-mono mt-1 tabular-nums">
                Ticket #{orderNumber} · {total.toFixed(2).replace('.', ',')} €
              </p>
              {hasSavory && pagerNumber && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 px-3 py-1 rounded-xl text-xs font-bold border border-amber-300">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>Bipper #{pagerNumber} · Envoyé en cuisine</span>
                </div>
              )}
            </div>

            {/* Automatic Email Result Feedback if pre-filled */}
            {quickEmailStatus === 'sending' && (
              <div className="w-full p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                Envoi automatique de la facture à {quickInvoiceEmail} en cours...
              </div>
            )}
            {quickEmailStatus === 'sent' && (
              <div className="w-full p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Facture envoyée automatiquement à {quickInvoiceEmail} !</span>
              </div>
            )}
            {quickEmailStatus === 'error' && (
              <div className="w-full p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {quickEmailError}
              </div>
            )}

            {/* Quick Post-Payment Actions: Print & Invoice Email */}
            <div className="w-full space-y-2.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                {onPrintTicket && (
                  <button
                    type="button"
                    onClick={() => {
                      if (completedRecord) onPrintTicket(completedRecord);
                      onClose();
                    }}
                    className="min-h-[46px] p-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
                  >
                    <Printer className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Imprimer Ticket / Bon</span>
                  </button>
                )}

                {onSendInvoice && (
                  <button
                    type="button"
                    onClick={() => {
                      if (completedRecord) onSendInvoice(completedRecord);
                      onClose();
                    }}
                    className="min-h-[46px] p-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>Facture détaillée A4 / Mail</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-2xs"
              >
                <span>Nouvelle Vente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
