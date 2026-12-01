import React from 'react';
import { HeldOrder } from '../../types';
import { getOrderItemUnitExtras } from '../../utils/orderRevenue';
import { X, Play, Trash2, Clock, Pause } from 'lucide-react';

interface HeldOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  heldOrders: HeldOrder[];
  onResumeOrder: (order: HeldOrder) => void;
  onDeleteHeldOrder: (id: string) => void;
}

export const HeldOrdersModal: React.FC<HeldOrdersModalProps> = ({
  isOpen,
  onClose,
  heldOrders,
  onResumeOrder,
  onDeleteHeldOrder,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 pb-6 sm:p-6 space-y-4 shadow-2xl relative text-slate-900 max-h-[88dvh] flex flex-col pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden shrink-0" />

        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Pause className="w-4 h-4" />
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Tickets en attente ({heldOrders.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5 flex-1 overflow-y-auto pr-0.5">
          {heldOrders.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Aucun ticket actuellement mis en attente.
            </div>
          ) : (
            heldOrders.map((held) => {
              const subtotal = held.items.reduce((acc, i) => {
                return acc + (i.product.price + getOrderItemUnitExtras(i)) * i.quantity;
              }, 0);
              const total = held.discountAmount
                ? Math.max(0, subtotal - held.discountAmount)
                : subtotal - (subtotal * held.discountPercent) / 100;

              return (
                <div
                  key={held.id}
                  className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                        Ticket #{held.orderNumber}
                      </span>
                      {held.sellerName && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700 truncate">
                          {held.sellerName}
                        </span>
                      )}
                    </div>
                    <span className="text-slate-500 font-mono text-[11px] flex items-center gap-1 tabular-nums shrink-0">
                      <Clock className="w-3 h-3" />
                      {new Date(held.timestamp).toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 leading-relaxed">
                    {held.items
                      .map((i) => {
                        const formulaSummary =
                          i.formulaSelections && i.formulaSelections.length > 0
                            ? ` (${i.formulaSelections
                                .map((c) =>
                                  c.extraPrice && c.extraPrice > 0
                                    ? `${c.productName} +${c.extraPrice
                                        .toFixed(2)
                                        .replace('.', ',')}€`
                                    : c.productName
                                )
                                .join(', ')})`
                            : '';
                        return `${i.quantity}x ${i.product.name}${formulaSummary}`;
                      })
                      .join(' · ')}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span className="text-sm font-extrabold text-slate-900 font-mono tabular-nums">
                      {total.toFixed(2).replace('.', ',')} €
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDeleteHeldOrder(held.id)}
                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                        title="Supprimer ce ticket"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onResumeOrder(held)}
                        className="min-h-[40px] px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Reprendre</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
