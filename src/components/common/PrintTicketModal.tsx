import React, { useState } from 'react';
import { CompletedOrder, PrinterDeviceConfig, TicketCustomizationConfig, PrinterTarget } from '../../types';
import { Printer, X, Utensils, Ticket, Flame, Mail, Wifi } from 'lucide-react';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import {
  generateSnackTicketHtml,
  generateBilletterieTicketHtml,
  generateKitchenTicketHtml,
} from '../../utils/printUtils';
import { dispatchPrintForTarget } from '../../services/printBridgeService';

interface PrintTicketModalProps {
  order: CompletedOrder;
  config?: TicketCustomizationConfig;
  ticketConfig?: TicketCustomizationConfig;
  printers?: PrinterDeviceConfig[];
  isOpen: boolean;
  initialTarget?: PrinterTarget;
  onClose: () => void;
  onOpenSendInvoice?: (order: CompletedOrder) => void;
  onOpenInvoice?: (order: CompletedOrder) => void;
}

export const PrintTicketModal: React.FC<PrintTicketModalProps> = ({
  order,
  config,
  ticketConfig,
  printers = [],
  isOpen,
  initialTarget,
  onClose,
  onOpenSendInvoice,
  onOpenInvoice,
}) => {
  if (!isOpen) return null;

  const effectiveConfig = config || ticketConfig || DEFAULT_TICKET_CONFIG;
  const handleOpenInvoice = onOpenInvoice || onOpenSendInvoice;

  const defaultTarget: PrinterTarget =
    initialTarget ||
    (order.module === 'billetterie'
      ? 'billetterie'
      : order.hasSavory || order.items.some((i) => i.product.isSavory)
      ? 'kitchen'
      : 'snack');

  const [activeTarget, setActiveTarget] = useState<PrinterTarget>(defaultTarget);
  const [printFeedback, setPrintFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);

  const selectedPrinter = printers.find((p) => p.id === activeTarget);
  const isWifiPrinter = selectedPrinter?.type === 'network' && Boolean(selectedPrinter?.ipAddress);

  const getTicketHtml = () => {
    switch (activeTarget) {
      case 'billetterie':
        return generateBilletterieTicketHtml(order, effectiveConfig);
      case 'kitchen':
        return generateKitchenTicketHtml(order, effectiveConfig);
      case 'snack':
      default:
        return generateSnackTicketHtml(order, effectiveConfig);
    }
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    setPrintFeedback(null);
    const html = getTicketHtml();
    const title =
      activeTarget === 'kitchen'
        ? `Bon_Cuisine_${order.orderNumber}`
        : activeTarget === 'billetterie'
        ? `Billet_${order.orderNumber}`
        : `Ticket_Snack_${order.orderNumber}`;

    try {
      const res = await dispatchPrintForTarget({
        target: activeTarget,
        printers,
        ticketConfig: effectiveConfig,
        order,
        htmlContent: html,
        title,
      });
      setPrintFeedback({ ok: res.ok, text: res.message });
      setTimeout(() => setPrintFeedback(null), 4000);
    } catch (err: unknown) {
      setPrintFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Erreur lors de l'envoi à l'imprimante.",
      });
    } finally {
      setIsPrinting(false);
    }
  };

  const hasSavoryItems = order.hasSavory || order.items.some((i) => i.product.isSavory);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-w-2xl w-full p-4 pb-5 sm:p-6 space-y-4 shadow-2xl relative max-h-[92dvh] flex flex-col text-slate-900 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden shrink-0" />

        {/* Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center border border-amber-200 shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Impression Ticket · #{order.orderNumber}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Choisissez l’imprimante thermique cible
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 PRINTER SELECTOR TABS */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 bg-slate-100 p-1 rounded-2xl border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTarget('snack')}
            className={`min-h-[46px] p-2 sm:p-2.5 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-center gap-0.5 ${
              activeTarget === 'snack'
                ? 'bg-white text-slate-950 shadow-2xs border border-slate-200 font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-1 text-xs font-bold">
              <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="truncate">Snack</span>
            </div>
            <span className="text-[10px] text-slate-500 truncate hidden sm:inline">
              Ticket Caisse Snack
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTarget('billetterie')}
            className={`min-h-[46px] p-2 sm:p-2.5 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-center gap-0.5 ${
              activeTarget === 'billetterie'
                ? 'bg-white text-slate-950 shadow-2xs border border-slate-200 font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-1 text-xs font-bold">
              <Ticket className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="truncate">Billetterie</span>
            </div>
            <span className="text-[10px] text-slate-500 truncate hidden sm:inline">
              Billets &amp; Entrées
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTarget('kitchen')}
            className={`min-h-[46px] p-2 sm:p-2.5 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-center gap-0.5 relative ${
              activeTarget === 'kitchen'
                ? 'bg-white text-slate-950 shadow-2xs border border-slate-200 font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <div className="flex items-center gap-1 text-xs font-bold">
              <Flame className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              <span className="truncate">Cuisine</span>
              {hasSavoryItems && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
              )}
            </div>
            <span className="text-[10px] text-slate-500 truncate hidden sm:inline">
              Bon Cuisine (KDS)
            </span>
          </button>
        </div>

        {/* THERMAL TICKET PREVIEW CONTAINER */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-4 rounded-2xl border border-slate-200 flex justify-center">
          <div className="bg-white p-3.5 sm:p-5 rounded-xl shadow-xs border border-slate-300 w-full max-w-[320px] font-mono text-[11px] text-black leading-snug space-y-2.5 relative">
            <div className="text-center font-bold text-[11px] text-slate-400 pb-1 border-b border-dashed border-slate-300">
              Aperçu thermique {effectiveConfig.paperWidth}
            </div>

            <iframe
              srcDoc={getTicketHtml()}
              title="Ticket Preview"
              className="w-full h-64 sm:h-80 border-0 overflow-y-auto bg-white rounded"
            />
          </div>
        </div>

        {printFeedback && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 shrink-0 ${
              printFeedback.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <Wifi className="w-4 h-4 shrink-0" />
            <span>{printFeedback.text}</span>
          </div>
        )}

        {/* BOTTOM ACTION BUTTONS */}
        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 border-t border-slate-200 shrink-0">
          {handleOpenInvoice ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                handleOpenInvoice(order);
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span>Envoyer facture PDF par mail</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Fermer
            </button>

            <button
              type="button"
              disabled={isPrinting}
              onClick={handlePrint}
              className="flex-2 sm:flex-initial min-h-[44px] px-5 py-2.5 text-xs font-black bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isWifiPrinter ? (
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Printer className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>
                {isPrinting
                  ? 'Envoi Wi-Fi...'
                  : isWifiPrinter
                  ? `Imprimer en Wi-Fi (${activeTarget.toUpperCase()})`
                  : `Imprimer (${activeTarget.toUpperCase()})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
