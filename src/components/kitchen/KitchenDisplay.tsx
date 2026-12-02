import React, { useState, useEffect, useMemo } from 'react';
import { CompletedOrder, KitchenStatus, PrinterDeviceConfig, TicketCustomizationConfig } from '../../types';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import {
  generateKitchenTicketHtml,
  getVisibleSelectedOptions,
} from '../../utils/printUtils';
import { dispatchPrintForTarget } from '../../services/printBridgeService';
import {
  ChefHat,
  Clock,
  Volume2,
  VolumeX,
  CheckCircle2,
  Bell,
  Maximize2,
  Flame,
  ArrowLeft,
  Check,
  Printer,
} from 'lucide-react';

interface KitchenDisplayProps {
  orders: CompletedOrder[];
  onUpdateKitchenStatus: (orderId: string, status: KitchenStatus) => void;
  onBackToPos: () => void;
  ticketConfig?: TicketCustomizationConfig;
  printers?: PrinterDeviceConfig[];
}

export const KitchenDisplay: React.FC<KitchenDisplayProps> = ({
  orders,
  onUpdateKitchenStatus,
  onBackToPos,
  ticketConfig = DEFAULT_TICKET_CONFIG,
  printers = [],
}) => {
  const [filter, setFilter] = useState<'active' | 'ready' | 'history'>('active');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const handlePrintKitchenTicket = async (order: CompletedOrder) => {
    const html = generateKitchenTicketHtml(order, ticketConfig);
    try {
      const res = await dispatchPrintForTarget({
        target: 'kitchen',
        printers,
        ticketConfig,
        order,
        htmlContent: html,
        title: `Bon_Cuisine_${order.orderNumber}`,
      });
      if (res.mode !== 'browser') {
        setPrintNotice(res.message);
        setTimeout(() => setPrintNotice(null), 3500);
      }
    } catch (err: unknown) {
      setPrintNotice(err instanceof Error ? err.message : "Erreur d'impression Wi-Fi");
      setTimeout(() => setPrintNotice(null), 4000);
    }
  };

  // Keep live timer ticking every 10 seconds
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  // Filter ONLY orders with savory items
  const kitchenOrders = useMemo(() => {
    return orders.filter((order) => {
      if (order.isRefunded) return false;
      const hasSavoryItem =
        order.hasSavory ||
        order.items.some(
          (it) => it.product.isSavory || it.formulaSelections?.some((c) => c.isSavory)
        );
      return hasSavoryItem;
    });
  }, [orders]);

  const activeOrders = kitchenOrders.filter(
    (o) => !o.kitchenStatus || o.kitchenStatus === 'pending' || o.kitchenStatus === 'preparing'
  );
  const readyOrders = kitchenOrders.filter((o) => o.kitchenStatus === 'ready');
  const deliveredOrders = kitchenOrders.filter((o) => o.kitchenStatus === 'delivered');

  const displayedOrders = useMemo(() => {
    if (filter === 'active') {
      return [...activeOrders].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    }
    if (filter === 'ready') {
      return [...readyOrders].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
    }
    return [...deliveredOrders]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 30);
  }, [filter, activeOrders, readyOrders, deliveredOrders]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const getMinutesElapsed = (timestamp: string) => {
    const elapsedMs = now - new Date(timestamp).getTime();
    return Math.max(0, Math.floor(elapsedMs / (1000 * 60)));
  };

  return (
    <div className="h-[100dvh] w-full max-w-full bg-slate-950 text-slate-100 flex flex-col font-sans select-none overflow-hidden">
      {/* Responsive KDS Header (2 rows on mobile, 1 row on lg:) */}
      <header className="bg-slate-900 border-b border-slate-800 px-3 sm:px-4 py-2.5 lg:py-0 lg:h-16 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 shrink-0 shadow-lg">
        {/* Top Row: Back, Title, Sound & Fullscreen */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToPos}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Caisse</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <ChefHat className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                    Cuisine &amp; Salé
                  </h1>
                  <span className="hidden sm:inline-block bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-wider shrink-0">
                    KDS
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono hidden xl:block truncate">
                  Commandes contenant du salé / chaud en temps réel
                </p>
              </div>
            </div>
          </div>

          {/* Mobile Sound & Fullscreen buttons */}
          <div className="flex lg:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-slate-800 border-slate-700 text-amber-400'
                  : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
              title={soundEnabled ? 'Son activé' : 'Son désactivé'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
              title="Plein écran"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs + Desktop Controls */}
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-3 lg:flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 w-full lg:w-auto gap-1">
            <button
              type="button"
              onClick={() => setFilter('active')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 tabular-nums ${
                filter === 'active'
                  ? 'bg-amber-500 text-slate-950 shadow-2xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="truncate">À préparer</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  filter === 'active'
                    ? 'bg-slate-950/25 text-slate-950'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {activeOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilter('ready')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 tabular-nums ${
                filter === 'ready'
                  ? 'bg-emerald-500 text-slate-950 shadow-2xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="truncate">Prêtes</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  filter === 'ready'
                    ? 'bg-slate-950/25 text-slate-950'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {readyOrders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFilter('history')}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 tabular-nums ${
                filter === 'history'
                  ? 'bg-slate-700 text-white shadow-2xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="truncate">Terminés</span>
              <span className="text-[10px] font-mono opacity-80">({deliveredOrders.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`hidden lg:flex w-9 h-9 rounded-xl border items-center justify-center transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-slate-800 border-slate-700 text-amber-400 hover:bg-slate-700'
                : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400'
            }`}
            title={soundEnabled ? 'Son activé' : 'Son désactivé'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden lg:flex w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:text-white items-center justify-center transition-colors cursor-pointer"
            title="Plein écran tablette cuisine"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Grid of Orders */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950 pb-safe">
        {displayedOrders.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
              <ChefHat className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-300">
                {filter === 'active'
                  ? 'Aucune commande salée en attente'
                  : filter === 'ready'
                  ? 'Aucun bipper appelé en attente de retrait'
                  : 'Aucune commande terminée'}
              </h3>
              <p className="text-xs text-slate-500 max-w-sm mt-1 leading-relaxed">
                Dès qu’un client commande un burger, des frites, un panini ou un plat chaud à la
                caisse, son ticket et son N° de bipper s’affichent automatiquement ici.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {displayedOrders.map((order) => {
              const minutesElapsed = getMinutesElapsed(order.timestamp);
              const isUrgent = minutesElapsed >= 10;
              const isWarning = minutesElapsed >= 6 && minutesElapsed < 10;
              const status: KitchenStatus = order.kitchenStatus || 'pending';

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border flex flex-col justify-between overflow-hidden transition-all shadow-md ${
                    status === 'ready'
                      ? 'bg-emerald-950/40 border-emerald-500/60 ring-2 ring-emerald-500/40'
                      : isUrgent
                      ? 'bg-rose-950/35 border-rose-500 ring-2 ring-rose-500/50'
                      : isWarning
                      ? 'bg-amber-950/20 border-amber-500/80'
                      : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  {/* Card Header: Ticket Number & Bipper Banner */}
                  <div className="p-3.5 border-b border-slate-800/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base font-black text-white font-mono tabular-nums shrink-0">
                          Ticket #{order.orderNumber}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums shrink-0">
                          {new Date(order.timestamp).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {order.sellerName && (
                          <span className="text-[11px] text-slate-400 truncate">
                            · {order.sellerName}
                          </span>
                        )}
                      </div>

                      {/* Timer Badge */}
                      <div
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-mono font-bold tabular-nums ${
                          isUrgent
                            ? 'bg-rose-500 text-white'
                            : isWarning
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-emerald-400 border border-slate-700'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{minutesElapsed} min</span>
                      </div>
                    </div>

                    {/* Prominent Bipper Display */}
                    <div className="p-2.5 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-slate-950 shrink-0" />
                        <span className="text-xs font-black uppercase tracking-wider">
                          Bipper Client
                        </span>
                      </div>
                      <span className="text-xl sm:text-2xl font-black font-mono tracking-tight bg-slate-950 text-amber-300 px-3 py-0.5 rounded-lg tabular-nums">
                        {order.pagerNumber ? `#${order.pagerNumber}` : 'SANS N°'}
                      </span>
                    </div>
                  </div>

                  {/* Card Body: Items List */}
                  <div className="p-3.5 space-y-2 flex-1 overflow-y-auto max-h-[300px]">
                    <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>Articles à préparer</span>
                    </div>

                    <div className="space-y-2">
                      {order.items.map((item, itIdx) => {
                        const isSavory = Boolean(
                          item.product.isSavory ||
                            item.formulaSelections?.some((c) => c.isSavory)
                        );

                        return (
                          <div
                            key={itIdx}
                            className={`p-2.5 rounded-xl border ${
                              isSavory
                                ? 'bg-amber-950/20 border-amber-500/30'
                                : 'bg-slate-800/40 border-slate-800 opacity-70'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-7 h-7 rounded-lg bg-amber-400 text-slate-950 text-sm font-black flex items-center justify-center font-mono shrink-0 tabular-nums">
                                  {item.quantity}x
                                </span>
                                <div className="text-sm font-extrabold text-white leading-snug">
                                  {item.product.name}
                                </div>
                              </div>

                              {isSavory && (
                                <span className="text-[9px] uppercase font-bold text-amber-300 shrink-0">
                                  Salé
                                </span>
                              )}
                            </div>

                            {item.formulaSelections && item.formulaSelections.length > 0 && (
                              <div className="mt-1.5 pl-9 space-y-0.5">
                                {item.formulaSelections.map((choice, cIdx) => (
                                  <div
                                    key={cIdx}
                                    className="text-xs font-bold flex flex-wrap items-center gap-1"
                                  >
                                    <span className="text-amber-400">→</span>
                                    <span className="text-slate-400">{choice.stepTitle} :</span>
                                    <span className="text-white font-extrabold">
                                      {choice.productName}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {(() => {
                              const visibleOpts = getVisibleSelectedOptions(item.selectedOptions);
                              if (visibleOpts.length === 0) return null;
                              return (
                                <div className="mt-1.5 pl-9 space-y-0.5">
                                  {visibleOpts.map((opt, optIdx) => (
                                    <div
                                      key={optIdx}
                                      className="text-xs text-amber-200 font-semibold flex flex-wrap items-center gap-1"
                                    >
                                      <span className="text-amber-400 font-bold">›</span>
                                      <span className="text-slate-400">{opt.groupName}:</span>
                                      <span className="text-amber-300 font-bold">
                                        {opt.optionName}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              );
                            })()}

                            {item.notes && (
                              <div className="mt-1 pl-9 text-xs text-rose-300 italic">
                                Note : {item.notes}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card Footer: Action Workflow Buttons */}
                  <div className="p-3 border-t border-slate-800 bg-slate-900/60 flex items-center gap-2">
                    {status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => onUpdateKitchenStatus(order.id, 'preparing')}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                      >
                        <ChefHat className="w-4 h-4 shrink-0" />
                        <span>Démarrer préparation</span>
                      </button>
                    )}

                    {status === 'preparing' && (
                      <button
                        type="button"
                        onClick={() => onUpdateKitchenStatus(order.id, 'ready')}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Commande prête</span>
                      </button>
                    )}

                    {status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => onUpdateKitchenStatus(order.id, 'delivered')}
                        className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Remis au client</span>
                      </button>
                    )}

                    {status === 'delivered' && (
                      <div className="flex-1 min-h-[44px] flex items-center justify-between text-xs text-slate-400 font-mono">
                        <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Commande servie</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateKitchenStatus(order.id, 'preparing')}
                          className="min-h-[36px] px-2 text-xs text-slate-400 hover:text-white underline cursor-pointer"
                        >
                          Rouvrir
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handlePrintKitchenTicket(order)}
                      title="Imprimer le bon de préparation cuisine"
                      className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-400 border border-slate-700 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {printNotice && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-slate-900 border border-emerald-500/60 text-white px-4 py-2.5 text-xs font-bold shadow-2xl">
          {printNotice}
        </div>
      )}
    </div>
  );
};
