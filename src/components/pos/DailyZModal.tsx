import React, { useState, useEffect } from 'react';
import { CompletedOrder, Product, ProductModule } from '../../types';
import {
  computeOrderRevenueBreakdown,
  computeOrdersRevenueSummary,
  isBilletwebScannedItem,
} from '../../utils/orderRevenue';
import { 
  X, 
  Receipt, 
  CreditCard, 
  Banknote, 
  Ticket, 
  Utensils, 
  Printer, 
  Layers,
  Bell,
  QrCode,
} from 'lucide-react';

interface DailyZModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: CompletedOrder[];
  products?: Product[];
  defaultModule?: ProductModule;
}

export const DailyZModal: React.FC<DailyZModalProps> = ({ 
  isOpen, 
  onClose, 
  orders,
  products = [],
  defaultModule = 'snack'
}) => {
  const [selectedOrder, setSelectedOrder] = useState<CompletedOrder | null>(null);
  const [selectedModule, setSelectedModule] = useState<'all' | ProductModule>(defaultModule);

  useEffect(() => {
    if (isOpen) {
      setSelectedModule(defaultModule);
    }
  }, [isOpen, defaultModule]);

  if (!isOpen) return null;

  // Filter orders by module
  const filteredOrders = orders.filter(o => {
    if (selectedModule === 'all') return true;
    const hasMatch = o.items.some(it => {
      const mod = isBilletwebScannedItem(it, o.paymentMethod)
        ? 'billetterie'
        : (it.product.module || 'snack');
      return mod === selectedModule;
    });
    if (hasMatch) return true;
    return o.items.length === 0 && o.module === selectedModule;
  });

  const activeOrders = filteredOrders.filter(o => !o.isRefunded);
  const summary = computeOrdersRevenueSummary(activeOrders, products);
  const totalRevenue =
    selectedModule === 'snack'
      ? summary.onSiteSnackRevenue
      : selectedModule === 'billetterie'
      ? summary.totalBilletterieRevenue
      : summary.consolidatedRevenue;
  const totalTickets = activeOrders.length;
  const averageTicket = totalTickets > 0 ? totalRevenue / totalTickets : 0;

  // Accurately compute on-site revenue by method + Billetweb online revenue
  const revenueByMethod = {
    cb: 0,
    especes: 0,
    resto: 0,
    ancv: 0,
    billetweb: summary.billetwebScannedRevenue,
    autre: 0,
  };

  activeOrders.forEach(order => {
    const b = computeOrderRevenueBreakdown(order, products);
    const onSiteOrderRev =
      selectedModule === 'snack'
        ? b.onSiteSnackRevenue
        : selectedModule === 'billetterie'
        ? b.onSiteBilletterieRevenue
        : b.onSitePaidTotal;

    if (onSiteOrderRev <= 0) return;

    if (order.splitPayments && order.splitPayments.length > 0 && b.onSitePaidTotal > 0) {
      const scale = onSiteOrderRev / b.onSitePaidTotal;
      order.splitPayments.forEach(split => {
        if (split.method in revenueByMethod && split.method !== 'billetweb') {
          revenueByMethod[split.method as keyof typeof revenueByMethod] += split.amount * scale;
        } else {
          revenueByMethod.autre += split.amount * scale;
        }
      });
    } else if (order.paymentMethod === 'cb') {
      revenueByMethod.cb += onSiteOrderRev;
    } else if (order.paymentMethod === 'especes') {
      revenueByMethod.especes += onSiteOrderRev;
    } else if (order.paymentMethod === 'resto') {
      revenueByMethod.resto += onSiteOrderRev;
    } else if (order.paymentMethod === 'ancv') {
      revenueByMethod.ancv += onSiteOrderRev;
    } else if (order.paymentMethod !== 'billetweb') {
      revenueByMethod.autre += onSiteOrderRev;
    }
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 space-y-5 shadow-2xl relative max-h-[92vh] flex flex-col text-slate-900">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Journal de Vente &amp; Z de Clôture
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">
                {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Imprimer le Z</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Caisse Selector Tabs: Snack vs Billetterie vs Global */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedModule('snack')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              selectedModule === 'snack'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" />
            <span>Caisse Snack &amp; Restauration</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedModule('billetterie')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              selectedModule === 'billetterie'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Caisse Billetterie &amp; Entrées</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedModule('all')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              selectedModule === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Consolidé Total (Snack + Billetterie)</span>
          </button>
        </div>

        {/* Top KPI Metrics Strip */}
        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[11px] text-slate-500 font-medium">Chiffre d'Affaires Net</span>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {totalRevenue.toFixed(2).replace('.', ',')} €
            </div>
            <span className="text-[10px] text-emerald-600 font-mono font-medium">
              {selectedModule === 'all' ? 'Toutes caisses' : selectedModule === 'snack' ? 'Restauration Snack' : 'Billets & Entrées'}
            </span>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[11px] text-slate-500 font-medium">Nombre de Tickets</span>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
              {totalTickets}
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Transactions enregistrées</span>
          </div>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <span className="text-[11px] text-slate-500 font-medium">Panier Moyen</span>
            <div className="text-xl sm:text-2xl font-extrabold text-amber-600 font-mono tabular-nums">
              {averageTicket.toFixed(2).replace('.', ',')} €
            </div>
            <span className="text-[10px] text-slate-500 font-mono">Moyenne par client</span>
          </div>
        </div>

        {/* Breakdown by Payment Method & Channel */}
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
            <span>
              Ventilation des encaissements ({selectedModule === 'all' ? 'Global' : selectedModule.toUpperCase()})
            </span>
            {selectedModule !== 'snack' && (
              <span className="text-[11px] font-mono text-slate-600 tabular-nums">
                Billets sur place : {summary.onSiteBilletterieRevenue.toFixed(2).replace('.', ',')} € · Billetweb : {summary.billetwebScannedRevenue.toFixed(2).replace('.', ',')} €
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                <span>Carte CB</span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {revenueByMethod.cb.toFixed(2).replace('.', ',')} €
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                <span>Espèces</span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {revenueByMethod.especes.toFixed(2).replace('.', ',')} €
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <Ticket className="w-3.5 h-3.5 text-amber-600" />
                <span>Titres Resto</span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {revenueByMethod.resto.toFixed(2).replace('.', ',')} €
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-slate-200">
              <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                <Ticket className="w-3.5 h-3.5 text-indigo-600" />
                <span>ANCV</span>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {revenueByMethod.ancv.toFixed(2).replace('.', ',')} €
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-200">
              <span className="flex items-center gap-1.5 text-indigo-900 font-semibold">
                <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                <span>Billetweb</span>
              </span>
              <span className="font-mono font-bold text-indigo-950 tabular-nums">
                {revenueByMethod.billetweb.toFixed(2).replace('.', ',')} €
              </span>
            </div>
          </div>
        </div>

        {/* Ticket List Table */}
        <div className="flex-1 overflow-y-auto space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wider">
            <span>Historique des tickets ({filteredOrders.length})</span>
            {selectedModule !== 'all' && (
              <span className="text-[10px] text-slate-500 font-mono font-normal">
                Filtré pour la caisse {selectedModule}
              </span>
            )}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Aucun ticket encaissé dans cette caisse pour l'instant aujourd'hui.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 font-mono">
                  <tr>
                    <th className="p-2.5">N° Ticket</th>
                    <th className="p-2.5">Heure</th>
                    <th className="p-2.5">Espace</th>
                    <th className="p-2.5">Bipper</th>
                    <th className="p-2.5">Articles</th>
                    <th className="p-2.5">Règlement</th>
                    <th className="p-2.5 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.slice().reverse().map((order) => {
                    const orderModule = order.module || (order.items.some(i => i.product.module === 'snack') ? 'snack' : 'billetterie');

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="p-2.5 font-mono font-bold text-slate-900">
                          #{order.orderNumber}
                        </td>
                        <td className="p-2.5 text-slate-500 font-mono">
                          {new Date(order.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            orderModule === 'billetterie' 
                              ? 'bg-indigo-50 text-indigo-700' 
                              : 'bg-amber-50 text-amber-800'
                          }`}>
                            {orderModule === 'billetterie' ? 'Billetterie' : 'Snack'}
                          </span>
                        </td>
                        <td className="p-2.5 font-mono font-bold">
                          {order.pagerNumber ? (
                            <span className="text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded text-[11px] flex items-center gap-1 w-fit">
                              <Bell className="w-3 h-3" />
                              <span>#{order.pagerNumber}</span>
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-700">
                          {order.items.map(it => `${it.quantity}x ${it.product.name}`).join(', ')}
                        </td>
                        <td className="p-2.5">
                          {order.splitPayments && order.splitPayments.length > 0 ? (
                            <span className="font-semibold text-amber-700 text-[11px]">
                              Divisé ({order.splitPayments.map(s => s.method.toUpperCase()).join('+')})
                            </span>
                          ) : (
                            <span className="uppercase font-mono text-[11px] font-bold text-slate-700">
                              {order.paymentMethod}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {computeOrderRevenueBreakdown(order, products)
                            .consolidatedRevenue.toFixed(2)
                            .replace('.', ',')}{' '}
                          €
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
