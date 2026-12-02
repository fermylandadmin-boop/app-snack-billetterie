import React, { useState, useEffect } from 'react';
import { ProductModule } from '../../types';
import {
  Clock,
  Receipt,
  Pause,
  Maximize2,
  Settings,
  Flame,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  QrCode,
  Smartphone,
  Copy,
  Check,
  X,
  ChefHat,
  Ticket,
  Utensils,
  Users,
  Plus,
  Minus,
  RotateCcw,
  UploadCloud,
  Menu,
  ChevronRight,
  UserCheck,
  FlaskConical,
} from 'lucide-react';
import { FIREBASE_CONFIG_SUMMARY } from '../../firebase';

interface PosHeaderProps {
  activeModule: ProductModule;
  onChangeModule: (module: ProductModule) => void;
  onOpenKitchen: () => void;
  kitchenOrdersCount: number;
  todaySalesCount: number;
  heldOrdersCount: number;
  parkVisitorsCount: number;
  autoParkEntriesCount: number;
  parkManualDelta: number;
  onAdjustParkVisitors: (deltaChange: number) => void;
  onSetExactParkVisitors: (exactCount: number) => void;
  onResetParkDelta: () => void;
  syncStatus: 'connected' | 'syncing' | 'offline';
  syncError?: string | null;
  lastSyncTime?: Date | null;
  onOpenTodaySales: () => void;
  onOpenHeldOrders: () => void;
  onOpenAdmin: () => void;
  onRefreshSync?: () => void;
  onPushLocalToCloud?: () => void;
  onSendTestOrder?: () => void;
  onOpenBilletwebScanner?: () => void;
  sellers?: string[];
  activeSeller?: string;
  onChangeActiveSeller?: (seller: string) => void;
  onAddSeller?: (sellerName: string) => void;
  isTestMode?: boolean;
  onRequestToggleTestMode?: () => void;
}

export const PosHeader: React.FC<PosHeaderProps> = ({
  activeModule,
  onChangeModule,
  onOpenKitchen,
  kitchenOrdersCount,
  todaySalesCount,
  heldOrdersCount,
  parkVisitorsCount,
  autoParkEntriesCount,
  parkManualDelta,
  onAdjustParkVisitors,
  onSetExactParkVisitors,
  onResetParkDelta,
  syncStatus,
  syncError,
  lastSyncTime,
  onOpenTodaySales,
  onOpenHeldOrders,
  onOpenAdmin,
  onRefreshSync,
  onPushLocalToCloud,
  onSendTestOrder,
  onOpenBilletwebScanner,
  sellers = [],
  activeSeller = '',
  onChangeActiveSeller,
  onAddSeller,
  isTestMode = false,
  onRequestToggleTestMode,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [showStatusDetails, setShowStatusDetails] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showParkModal, setShowParkModal] = useState(false);
  const [showSellerModal, setShowSellerModal] = useState(false);
  const [newQuickSeller, setNewQuickSeller] = useState('');
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [exactVisitorsInput, setExactVisitorsInput] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [currentUrl, setCurrentUrl] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCurrentUrl(window.location.href);
    }
  }, []);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleCopyUrl = () => {
    if (navigator.clipboard && currentUrl) {
      navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const qrCodeImageUrl = currentUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(
        currentUrl
      )}`
    : '';

  const mobileAttentionCount = kitchenOrdersCount + heldOrdersCount;

  return (
    <>
      <header className="h-[52px] lg:h-14 bg-white border-b border-slate-200 px-2.5 sm:px-4 flex items-center justify-between shrink-0 select-none shadow-2xs relative gap-2">
        {/* Left: Active Register Switcher (Snack vs Billetterie) + Cloud Sync */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => onChangeModule('snack')}
              className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeModule === 'snack'
                  ? 'bg-amber-400 text-slate-950 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Utensils className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Snack</span>
              <span className="hidden sm:inline">Caisse Snack</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeModule('billetterie')}
              className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeModule === 'billetterie'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Billetterie</span>
              <span className="hidden sm:inline">Caisse Billetterie</span>
            </button>
          </div>

          <div className="hidden 2xl:flex items-center gap-1.5 text-[11px] text-slate-700 font-mono bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200 tabular-nums shrink-0">
            <Clock className="w-3 h-3 text-amber-600" />
            <span>{currentTime || '00:00:00'}</span>
          </div>

          {/* Real-time Firebase Sync Status Button (compact icon on phone, full label on sm+) */}
          <button
            type="button"
            onClick={() => setShowStatusDetails(true)}
            className={`min-h-[36px] flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-xl border text-xs font-medium transition-all cursor-pointer shadow-2xs shrink-0 ${
              syncStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                : syncStatus === 'syncing'
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
            }`}
            title="Cliquez pour voir les détails de synchronisation Firebase en direct"
            aria-label="Statut de synchronisation Cloud"
          >
            <Flame
              className={`w-3.5 h-3.5 shrink-0 ${
                syncStatus === 'connected'
                  ? 'text-emerald-600 fill-emerald-500'
                  : syncStatus === 'syncing'
                  ? 'text-amber-600 fill-amber-500 animate-spin'
                  : 'text-rose-600 fill-rose-500'
              }`}
            />
            <span className="hidden md:inline font-bold text-xs tracking-tight whitespace-nowrap">
              {syncStatus === 'connected'
                ? 'Cloud En Ligne'
                : syncStatus === 'syncing'
                ? 'Connexion...'
                : 'Hors-ligne'}
            </span>
          </button>
        </div>

        {/* Right: Seller + Park Visitors + Desktop Toolbar OR Mobile Menu Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onChangeActiveSeller && (
            <button
              type="button"
              onClick={() => setShowSellerModal(true)}
              className={`min-h-[36px] px-2.5 py-1 rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 whitespace-nowrap ${
                activeSeller
                  ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-950'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
              title="Sélectionner le vendeur en caisse"
            >
              <UserCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="text-xs font-bold max-w-[92px] truncate">
                {activeSeller || 'Vendeur'}
              </span>
            </button>
          )}

          {/* Park Visitors Counter (Compact on mobile, labeled on md+) */}
          <button
            type="button"
            onClick={() => {
              setExactVisitorsInput(parkVisitorsCount.toString());
              setShowParkModal(true);
            }}
            className="min-h-[36px] px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-950 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
            title="Personnes présentes dans le parc (calculé avec les entrées du jour + ajustement sorties)"
          >
            <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="hidden xl:inline text-xs font-semibold text-indigo-800 whitespace-nowrap">
              Présents Parc :
            </span>
            <span className="font-mono font-extrabold text-xs text-indigo-950 tabular-nums whitespace-nowrap">
              {parkVisitorsCount}
              <span className="hidden sm:inline"> pers.</span>
            </span>
          </button>

          {/* DESKTOP & TABLET LANDSCAPE ACTIONS (lg+) */}
          <div className="hidden lg:flex items-center gap-2">
            {onOpenBilletwebScanner && (
              <button
                type="button"
                onClick={onOpenBilletwebScanner}
                className="min-h-[36px] px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 text-xs font-bold whitespace-nowrap"
                title="Scanner un billet Billetweb ou un Pass Saison QR (caméra ou scanette USB/Bluetooth)"
              >
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span>Scanette</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenTodaySales}
              className="min-h-[36px] px-3 py-1 text-xs font-bold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
              title="Voir les ventes validées du jour (réimprimer, modifier règlement/contenu, annuler)"
            >
              <Receipt className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Ventes du jour</span>
              <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-800 px-1.5 py-0.2 rounded tabular-nums">
                {todaySalesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenKitchen}
              className="min-h-[36px] px-3 py-1 text-xs font-black text-slate-100 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
              title="Ouvrir l'écran de préparation cuisine pour les commandes salées"
            >
              <ChefHat className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Vue Cuisine</span>
              {kitchenOrdersCount > 0 ? (
                <span className="px-1.5 py-0.2 text-[10px] font-mono font-black bg-amber-400 text-slate-950 rounded-full tabular-nums">
                  {kitchenOrdersCount}
                </span>
              ) : (
                <span className="hidden xl:inline text-[10px] text-slate-400 font-mono tabular-nums">
                  (0)
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenHeldOrders}
              className={`min-h-[36px] px-2.5 py-1 text-xs rounded-xl border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                heldOrdersCount > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title="Tickets mis en attente"
            >
              <Pause className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">En attente</span>
              {heldOrdersCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-mono font-bold bg-amber-500 text-white rounded-full tabular-nums">
                  {heldOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="min-h-[36px] px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
              title="Connecter ma tablette ou téléphone avec un QR Code"
            >
              <Smartphone className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            </button>

            {onRequestToggleTestMode && (
              <button
                type="button"
                onClick={onRequestToggleTestMode}
                className={`min-h-[36px] px-2.5 py-1 text-xs font-bold rounded-xl border transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap ${
                  isTestMode
                    ? 'bg-slate-950 text-amber-400 border-slate-900 hover:bg-slate-800'
                    : 'bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-950 border-slate-200'
                }`}
                title={
                  isTestMode
                    ? 'Quitter le Mode Test et restaurer les vraies valeurs'
                    : 'Activer le Mode Test / Formation employés (protégé par code PIN)'
                }
              >
                <FlaskConical
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isTestMode ? 'text-amber-400' : 'text-amber-600'
                  }`}
                />
                <span className="hidden 2xl:inline">
                  {isTestMode ? 'Quitter Test' : 'Mode Test'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[36px] px-3 py-1 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Admin</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden xl:flex min-h-[36px] p-2 text-slate-500 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer shrink-0 items-center justify-center"
              title="Plein écran"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* MOBILE & TABLET PORTRAIT MENU BUTTON (< lg) */}
          <button
            type="button"
            onClick={() => setShowMobileMenu(true)}
            className="lg:hidden relative min-w-[40px] min-h-[38px] px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shadow-2xs shrink-0"
            aria-label="Ouvrir le menu rapide"
          >
            <Menu className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Menu</span>
            {mobileAttentionCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-mono font-black flex items-center justify-center tabular-nums shadow-xs">
                {mobileAttentionCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* ============================================================== */}
      {/* MOBILE QUICK ACTIONS BOTTOM SHEET (< lg)                       */}
      {/* ============================================================== */}
      {showMobileMenu && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end justify-center lg:hidden select-none"
          onClick={() => setShowMobileMenu(false)}
        >
          <div
            className="bg-white rounded-t-3xl w-full max-w-lg p-4 pb-6 space-y-3.5 shadow-2xl border-t border-slate-200 text-slate-900 max-h-[88dvh] overflow-y-auto pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto" />

            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Accès rapide — FERMYLAND
                </h3>
                <p className="text-[11px] text-slate-500">
                  Cuisine, tickets en attente, jauge parc et administration
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileMenu(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Active Seller Strip in Mobile Sheet */}
            {onChangeActiveSeller && (
              <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      Vendeur :{' '}
                      <span className="text-amber-900 font-extrabold">
                        {activeSeller || 'Non sélectionné'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate">
                      Imprimé sur les tickets et suivi CA
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileMenu(false);
                    setShowSellerModal(true);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Changer
                </button>
              </div>
            )}

            {/* Quick Park Visitors Adjuster Strip */}
            <div className="p-3 rounded-2xl bg-indigo-50/80 border border-indigo-200/80 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setExactVisitorsInput(parkVisitorsCount.toString());
                  setShowParkModal(true);
                }}
                className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-indigo-950 truncate">
                    Présents Parc :{' '}
                    <span className="font-mono font-black tabular-nums">
                      {parkVisitorsCount} pers.
                    </span>
                  </div>
                  <div className="text-[11px] text-indigo-700 truncate">
                    Toucher pour saisir un nombre exact
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={parkVisitorsCount <= 0}
                  onClick={() => onAdjustParkVisitors(-1)}
                  className="w-10 h-10 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 border border-indigo-200 flex items-center justify-center text-slate-800 cursor-pointer"
                  aria-label="Retirer 1 visiteur"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustParkVisitors(1)}
                  className="w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Ajouter 1 visiteur"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Primary Navigation Cards */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  onOpenKitchen();
                }}
                className="w-full min-h-[56px] p-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-400 flex items-center justify-center shrink-0">
                    <ChefHat className="w-5 h-5" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold truncate">Vue Cuisine (Commandes salées)</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      Suivi préparation chaud &amp; bippers clients
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold tabular-nums ${
                      kitchenOrdersCount > 0
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {kitchenOrdersCount}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  onOpenHeldOrders();
                }}
                className="w-full min-h-[56px] p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <Pause className="w-4 h-4" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      Tickets mis en attente
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Reprendre un panier mis de côté
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-mono font-bold tabular-nums ${
                      heldOrdersCount > 0
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {heldOrdersCount}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  onOpenTodaySales();
                }}
                className="w-full min-h-[56px] p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      Ventes validées du jour
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Facture PDF par mail, réimpression, modification
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-800 text-xs font-mono font-bold tabular-nums">
                    {todaySalesCount}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>

              {onRequestToggleTestMode && (
                <button
                  type="button"
                  onClick={() => {
                    setShowMobileMenu(false);
                    onRequestToggleTestMode();
                  }}
                  className={`w-full min-h-[52px] p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer ${
                    isTestMode
                      ? 'bg-slate-950 text-white border-slate-900'
                      : 'bg-amber-50/70 hover:bg-amber-100 border-amber-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isTestMode
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-amber-200/80 text-amber-900'
                      }`}
                    >
                      <FlaskConical className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {isTestMode
                          ? 'Quitter le Mode Test / Formation'
                          : 'Activer le Mode Test / Formation'}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isTestMode ? 'text-amber-300' : 'text-slate-600'
                        }`}
                      >
                        {isTestMode
                          ? 'Restaurer immédiatement les vraies valeurs'
                          : 'Essayer la caisse sans modifier les vraies données'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isTestMode ? 'text-amber-400' : 'text-slate-500'
                    }`}
                  />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  onOpenAdmin();
                }}
                className="w-full min-h-[56px] p-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 flex items-center justify-between gap-3 cursor-pointer shadow-2xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-950/10 text-slate-950 flex items-center justify-center shrink-0">
                    <Settings className="w-4 h-4" />
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-xs font-extrabold truncate">
                      Administration, Pass Saison &amp; Stocks
                    </div>
                    <div className="text-[11px] text-slate-800 truncate">
                      Produits, Pass Saison, analyse CA, inventaires
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-900 shrink-0" />
              </button>
            </div>

            {/* Secondary Utility Row */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowStatusDetails(true);
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flame
                  className={`w-4 h-4 shrink-0 ${
                    syncStatus === 'connected' ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                />
                <span>État Cloud</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMobileMenu(false);
                  setShowQrModal(true);
                }}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>QR Code App</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Jauge / Personnes présentes dans le Parc */}
      {showParkModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowParkModal(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-6 sm:pb-5 shadow-2xl border border-slate-200 space-y-4 text-slate-900 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Personnes présentes dans le Parc
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Suivi en direct des entrées billetterie et des sorties
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowParkModal(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Big Counter */}
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-center space-y-2.5">
              <div className="text-xs font-semibold text-indigo-800">
                Visiteurs actuellement dans le parc
              </div>
              <div className="text-3xl font-black font-mono text-indigo-950 tabular-nums">
                {parkVisitorsCount} <span className="text-sm font-bold">pers.</span>
              </div>

              {/* Quick +/- buttons for exits / manual entries */}
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onAdjustParkVisitors(-5)}
                  disabled={parkVisitorsCount <= 0}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 border border-indigo-200 text-xs font-mono font-bold text-slate-700 cursor-pointer"
                >
                  -5
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustParkVisitors(-1)}
                  disabled={parkVisitorsCount <= 0}
                  className="w-11 h-11 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-40 border border-indigo-200 flex items-center justify-center text-slate-800 cursor-pointer"
                  title="Enregistrer 1 sortie"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustParkVisitors(1)}
                  className="w-11 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center cursor-pointer shadow-2xs"
                  title="Ajouter 1 entrée manuelle"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustParkVisitors(5)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-mono font-bold text-white cursor-pointer shadow-2xs"
                >
                  +5
                </button>
              </div>
            </div>

            {/* Breakdown */}
            <div className="space-y-1.5 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Entrées Billetterie validées du jour :</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {autoParkEntriesCount} pers.
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Sorties / Ajustement manuel :</span>
                <span className="font-mono font-bold text-slate-700 tabular-nums">
                  {parkManualDelta >= 0 ? `+${parkManualDelta}` : parkManualDelta} pers.
                </span>
              </div>
            </div>

            {/* Set Exact Count Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(exactVisitorsInput, 10);
                if (!Number.isNaN(parsed) && parsed >= 0) {
                  onSetExactParkVisitors(parsed);
                  setShowParkModal(false);
                }
              }}
              className="flex items-center gap-2 pt-1 text-xs"
            >
              <input
                type="number"
                min="0"
                value={exactVisitorsInput}
                onChange={(e) => setExactVisitorsInput(e.target.value)}
                placeholder="Nombre exact..."
                className="flex-1 min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-indigo-500 tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                Fixer
              </button>
              {parkManualDelta !== 0 && (
                <button
                  type="button"
                  onClick={onResetParkDelta}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200 cursor-pointer"
                  title="Réinitialiser l'ajustement manuel"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Synchronisation Status & Diagnostics Modal */}
      {showStatusDetails && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowStatusDetails(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-6 sm:pb-5 shadow-2xl border border-slate-200 space-y-4 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    syncStatus === 'connected'
                      ? 'bg-emerald-100 text-emerald-700'
                      : syncStatus === 'syncing'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  <Flame className="w-5 h-5 fill-current" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-slate-900 truncate">
                    Synchronisation Firebase Cloud
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    Projet : {FIREBASE_CONFIG_SUMMARY.projectId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStatusDetails(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 font-mono">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">Statut :</span>
                  <span
                    className={`font-bold flex items-center gap-1 ${
                      syncStatus === 'connected'
                        ? 'text-emerald-600'
                        : syncStatus === 'syncing'
                        ? 'text-amber-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {syncStatus === 'connected' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    {syncStatus === 'connected'
                      ? 'CONNECTÉ AU CLOUD'
                      : syncStatus === 'syncing'
                      ? 'CONNEXION EN COURS'
                      : 'HORS-LIGNE / ERREUR'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">Dernière synchro :</span>
                  <span className="text-slate-700 tabular-nums">
                    {lastSyncTime ? lastSyncTime.toLocaleTimeString('fr-FR') : 'En attente'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">Ventes validées du jour :</span>
                  <span className="text-slate-900 font-bold tabular-nums">
                    {todaySalesCount} tickets
                  </span>
                </div>
              </div>

              {syncError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5 text-rose-900 mb-0.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Diagnostic Firebase :</span>
                  </div>
                  <span>{syncError}</span>
                </div>
              )}
            </div>

            <div className="pt-1 flex flex-col gap-2">
              {onPushLocalToCloud && (
                <button
                  type="button"
                  onClick={() => {
                    onPushLocalToCloud();
                    setShowStatusDetails(false);
                  }}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <UploadCloud className="w-4 h-4 shrink-0" />
                  <span>Envoyer mes données locales vers le Cloud</span>
                </button>
              )}

              {onSendTestOrder && (
                <button
                  type="button"
                  onClick={() => {
                    onSendTestOrder();
                    setShowStatusDetails(false);
                  }}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <Flame className="w-4 h-4 shrink-0" />
                  <span>Envoyer un ticket test instantané</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onRefreshSync?.();
                  setShowStatusDetails(false);
                }}
                className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Re-synchroniser maintenant</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal for Phone Pairing */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-sm w-full p-5 pb-6 sm:p-6 shadow-2xl border border-slate-200 text-center space-y-4 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-indigo-100 text-indigo-700">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 text-left">
                  Ouvrir sur Téléphone
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 text-left">
              Scannez ce QR Code avec l’appareil photo de votre smartphone pour ouvrir la caisse directement :
            </p>

            <div className="flex justify-center p-3 bg-slate-50 border border-slate-200 rounded-2xl">
              {qrCodeImageUrl ? (
                <img
                  src={qrCodeImageUrl}
                  alt="QR Code d'accès mobile"
                  referrerPolicy="no-referrer"
                  className="w-48 h-48 rounded-lg shadow-xs"
                />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-slate-400">
                  <QrCode className="w-16 h-16" />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <div className="p-2.5 bg-slate-100 rounded-xl text-[11px] font-mono text-slate-700 truncate select-all">
                {currentUrl || 'https://parc-pos.app/'}
              </div>

              <button
                type="button"
                onClick={handleCopyUrl}
                className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>
                  {copied ? 'Lien copié dans le presse-papier !' : "Copier l'adresse"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sélection Rapide du Vendeur */}
      {showSellerModal && onChangeActiveSeller && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none"
          onClick={() => setShowSellerModal(false)}
        >
          <div
            className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-6 sm:pb-5 shadow-2xl border border-slate-200 space-y-4 text-slate-900 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 text-amber-800">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Qui encaisse sur cette caisse ?
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Touchez votre prénom pour signer les prochains tickets
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSellerModal(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {sellers.map((seller) => {
                const isSelected = activeSeller === seller;
                return (
                  <button
                    key={seller}
                    type="button"
                    onClick={() => {
                      onChangeActiveSeller(seller);
                      setShowSellerModal(false);
                    }}
                    className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 border-amber-500'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <span className="truncate">{seller}</span>
                    {isSelected && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  onChangeActiveSeller('');
                  setShowSellerModal(false);
                }}
                className={`min-h-[46px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                  !activeSeller
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                Aucun vendeur
              </button>
            </div>

            {onAddSeller && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = newQuickSeller.trim().slice(0, 60);
                  if (!cleaned) return;
                  onAddSeller(cleaned);
                  onChangeActiveSeller(cleaned);
                  setNewQuickSeller('');
                  setShowSellerModal(false);
                }}
                className="pt-2 border-t border-slate-100 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={60}
                  value={newQuickSeller}
                  onChange={(e) => setNewQuickSeller(e.target.value)}
                  placeholder="Nouveau prénom (ex: Thomas)..."
                  className="flex-1 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!newQuickSeller.trim()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Ajouter</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
