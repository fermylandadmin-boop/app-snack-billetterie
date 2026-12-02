import React, { useState, useEffect } from 'react';
import {
  Package,
  Tag,
  Sliders,
  CreditCard,
  BarChart3,
  ArrowLeft,
  RotateCcw,
  Settings2,
  Truck,
  ShoppingCart,
  Layers,
  Database,
  Sparkles,
  AlertTriangle,
  Boxes,
  Percent,
  KeyRound,
  Check,
  Printer,
  Menu,
  X,
  ChevronRight,
  Utensils,
  Ticket,
  FileText,
  QrCode,
  RefreshCw,
  UploadCloud,
  CalendarCheck,
  Trash2,
  UserCheck,
  Eye,
  EyeOff,
  Lock,
  IdCard,
  FlaskConical,
  Power,
} from 'lucide-react';
import { FIREBASE_CONFIG_SUMMARY } from '../../firebase';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { ProductsManager } from './ProductsManager';
import { CategoriesManager } from './CategoriesManager';
import { OptionsManager } from './OptionsManager';
import { PaymentMethodsManager } from './PaymentMethodsManager';
import { SalesManager } from './SalesManager';
import { DeliveriesManager } from './DeliveriesManager';
import { SuppliersManager } from './SuppliersManager';
import { InventoryManager } from './InventoryManager';
import { VatManager } from './VatManager';
import { DiscountsManager } from './DiscountsManager';
import { PrintersAndTicketsManager } from './PrintersAndTicketsManager';
import { InvoiceCustomizationManager } from './InvoiceCustomizationManager';
import { BilletwebConfigManager } from './BilletwebConfigManager';
import { BilletwebDailyRulesPanel } from './BilletwebDailyRulesPanel';
import { SellersManager } from './SellersManager';
import { SeasonPassesManager } from './SeasonPassesManager';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import { resolveBilletwebRuleForDate } from '../../utils/billetwebSchedule';
import { getSnackStockMode, getManualSupplyUnit } from '../../utils/snackStockUtils';
import {
  Product,
  Category,
  ProductOptionGroup,
  PaymentMethodConfig,
  CompletedOrder,
  Supplier,
  Delivery,
  ShoppingListItem,
  VatRateConfig,
  InventorySession,
  StockOutflowRecord,
  PredefinedDiscount,
  TicketCustomizationConfig,
  PrinterDeviceConfig,
  SeasonPass,
} from '../../types';

interface AdminLayoutProps {
  products: Product[];
  categories: Category[];
  optionGroups: ProductOptionGroup[];
  paymentMethods: PaymentMethodConfig[];
  orders: CompletedOrder[];
  suppliers: Supplier[];
  deliveries: Delivery[];
  shoppingList: ShoppingListItem[];
  vatRates: VatRateConfig[];
  inventories: InventorySession[];
  stockOutflows: StockOutflowRecord[];
  discounts?: PredefinedDiscount[];
  securityCode: string;
  onBackToPos: () => void;
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onToggleProductAvailability: (id: string) => void;
  onUpdateStock: (id: string, newStock: number) => void;
  onBatchUpdateStock: (updates: { id: string; stock: number }[]) => void;
  onBatchUpdateManualCount?: (updates: { id: string; manualCount: number }[]) => void;
  onSaveCategory: (category: Category) => void;
  onDeleteCategory: (id: string) => void;
  onSaveOptionGroup: (group: ProductOptionGroup) => void;
  onDeleteOptionGroup: (id: string) => void;
  onTogglePaymentMethod: (id: string) => void;
  onAddPaymentMethod: (method: PaymentMethodConfig) => void;
  onUpdatePaymentMethod: (method: PaymentMethodConfig) => void;
  onDeletePaymentMethod: (id: string) => void;
  onRefundOrder: (orderId: string) => void;
  onDeleteOrder: (orderId: string) => void;
  onUpdateOrder: (updatedOrder: CompletedOrder) => void;
  onSaveSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (id: string) => void;
  onSaveDelivery: (delivery: Delivery, incrementStock: boolean) => void;
  onDeleteDelivery: (deliveryId: string) => void;
  onSaveShoppingItem: (item: ShoppingListItem) => void;
  onDeleteShoppingItem: (id: string) => void;
  onToggleShoppingItemPurchased: (id: string) => void;
  onAddLowStockToShoppingList: () => void;
  onConvertShoppingToDelivery: (
    items: ShoppingListItem[],
    supplierName: string,
    orderDate?: string
  ) => void;
  onToggleShoppingItem?: (product: Product, addToShopping: boolean) => void;
  onSaveVatRate: (rate: VatRateConfig) => void;
  onDeleteVatRate: (id: string) => void;
  onSetDefaultVatRate: (id: string) => void;
  onSaveInventorySession: (session: InventorySession) => void;
  onSaveStockOutflow: (outflow: StockOutflowRecord) => void;
  onSaveDiscount?: (discount: PredefinedDiscount) => void;
  onDeleteDiscount?: (id: string) => void;
  onUpdateSecurityCode: (newCode: string) => void;
  onResetToDefaults: () => void;
  onResetAllSales?: () => Promise<void> | void;
  ticketConfig?: TicketCustomizationConfig;
  onSaveTicketConfig?: (config: TicketCustomizationConfig) => void;
  printers?: PrinterDeviceConfig[];
  onSavePrinters?: (printers: PrinterDeviceConfig[]) => void;
  onUpdatePrinter?: (printerId: string, updates: Partial<PrinterDeviceConfig>) => void;
  onPrintOrder?: (order: CompletedOrder) => void;
  onSendInvoice?: (order: CompletedOrder) => void;
  syncStatus?: 'connected' | 'syncing' | 'offline';
  syncError?: string | null;
  lastSyncTime?: Date | null;
  onRefreshSync?: () => void;
  onPushLocalToCloud?: () => void;
  sellers?: string[];
  activeSeller?: string;
  onUpdateSellers?: (sellers: string[]) => void;
  onChangeActiveSeller?: (seller: string) => void;
  seasonPasses?: SeasonPass[];
  onSaveSeasonPass?: (pass: SeasonPass) => void;
  onDeleteSeasonPass?: (passId: string) => void;
  onRecordSeasonPassEntry?: (pass: SeasonPass) => void;
  onRemoveSeasonPassVisit?: (passId: string, visitId: string) => void;
  onSendPassTariffToPos?: (pass: SeasonPass, tariff: Product) => void;
  onOpenScanner?: () => void;
  isTestMode?: boolean;
  onToggleTestMode?: () => void;
  onResetTestSandbox?: () => void;
}

type MacroSection = 'sales' | 'catalog_snack' | 'catalog_billetterie' | 'inventory' | 'config';
type CatalogSubTab = 'products' | 'categories' | 'options';
type BilletterieCatalogSubTab = 'products' | 'season_passes' | 'categories' | 'billetweb_rules';
type InventorySubTab = 'inventories' | 'deliveries' | 'suppliers';
type ConfigSubTab =
  | 'sellers'
  | 'payments'
  | 'vat'
  | 'discounts'
  | 'printers'
  | 'invoices'
  | 'billetweb'
  | 'system';

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  products,
  categories,
  optionGroups,
  paymentMethods,
  orders,
  suppliers,
  deliveries,
  shoppingList,
  vatRates,
  inventories,
  stockOutflows,
  discounts = [],
  securityCode,
  onBackToPos,
  onSaveProduct,
  onDeleteProduct,
  onToggleProductAvailability,
  onUpdateStock,
  onBatchUpdateStock,
  onBatchUpdateManualCount,
  onSaveCategory,
  onDeleteCategory,
  onSaveOptionGroup,
  onDeleteOptionGroup,
  onTogglePaymentMethod,
  onAddPaymentMethod,
  onUpdatePaymentMethod,
  onDeletePaymentMethod,
  onRefundOrder,
  onDeleteOrder,
  onUpdateOrder,
  onSaveSupplier,
  onDeleteSupplier,
  onSaveDelivery,
  onDeleteDelivery,
  onSaveShoppingItem,
  onDeleteShoppingItem,
  onToggleShoppingItemPurchased,
  onAddLowStockToShoppingList,
  onConvertShoppingToDelivery,
  onToggleShoppingItem,
  onSaveVatRate,
  onDeleteVatRate,
  onSetDefaultVatRate,
  onSaveInventorySession,
  onSaveStockOutflow,
  onSaveDiscount,
  onDeleteDiscount,
  onUpdateSecurityCode,
  onResetToDefaults,
  onResetAllSales,
  ticketConfig,
  onSaveTicketConfig,
  printers = [],
  onSavePrinters,
  onUpdatePrinter,
  onPrintOrder,
  onSendInvoice,
  syncStatus = 'syncing',
  syncError = null,
  lastSyncTime = null,
  onRefreshSync,
  onPushLocalToCloud,
  sellers = [],
  activeSeller = '',
  onUpdateSellers,
  onChangeActiveSeller,
  seasonPasses = [],
  onSaveSeasonPass,
  onDeleteSeasonPass,
  onRecordSeasonPassEntry,
  onRemoveSeasonPassVisit,
  onSendPassTariffToPos,
  onOpenScanner,
  isTestMode = false,
  onToggleTestMode,
  onResetTestSandbox,
}) => {
  // Navigation State
  const [activeSection, setActiveSection] = useState<MacroSection>('sales');
  const [snackCatalogTab, setSnackCatalogTab] = useState<CatalogSubTab>('products');
  const [billetterieCatalogTab, setBilletterieCatalogTab] =
    useState<BilletterieCatalogSubTab>('products');
  const [inventoryTab, setInventoryTab] = useState<InventorySubTab>('suppliers');
  const [configTab, setConfigTab] = useState<ConfigSubTab>('sellers');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Security code & maintenance actions in config
  const [newPinCode, setNewPinCode] = useState(securityCode);
  const [showPinValue, setShowPinValue] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinChangeSuccess, setPinChangeSuccess] = useState(false);
  const [confirmFactoryReset, setConfirmFactoryReset] = useState(false);
  const [confirmResetSales, setConfirmResetSales] = useState(false);
  const [isResettingSales, setIsResettingSales] = useState(false);
  const [resetSalesSuccess, setResetSalesSuccess] = useState(false);

  useEffect(() => {
    setNewPinCode(securityCode);
  }, [securityCode]);

  // Quick statistics for indicators
  const pendingShoppingCount = shoppingList.filter(i => !i.isPurchased).length;
  const lowStockCount = products.filter(
    (p) =>
      p.module === 'snack' &&
      getSnackStockMode(p) === 'auto' &&
      p.trackStock &&
      !p.isBundle &&
      !p.isFormula &&
      (p.stock === undefined || p.stock <= 5)
  ).length;
  const defaultVatRate = vatRates.find(v => v.isDefault)?.rate || 10;

  // Separate counts for Snack vs Billetterie macro-sections
  const snackProductsCount = products.filter(p => p.module === 'snack').length;
  const snackCategoriesCount = categories.filter(c => c.module === 'snack').length;
  const snackOptionsCount = optionGroups.filter(g => (g.module || 'snack') === 'snack').length;

  const billetterieProductsCount = products.filter(
    p => p.module === 'billetterie' && p.categoryId !== 'abonnements'
  ).length;
  const billetterieCategoriesCount = categories.filter(
    c => c.module === 'billetterie' && c.id !== 'abonnements'
  ).length;
  const todayBilletwebRule = resolveBilletwebRuleForDate(ticketConfig);

  const handleQuickAddProductToShoppingList = (product: Product) => {
    if (product.module === 'billetterie') return;
    const isManualSupply = getSnackStockMode(product) === 'manual_supply';
    const unit = getManualSupplyUnit(product);
    const existing = shoppingList.find(s => s.productId === product.id && !s.isPurchased);
    if (existing) {
      onSaveShoppingItem({
        ...existing,
        unit: existing.unit || unit,
        quantityNeeded: existing.quantityNeeded + 5,
      });
    } else {
      onSaveShoppingItem({
        id: `shop-${Date.now()}`,
        productId: product.id,
        productName: product.name,
        quantityNeeded: isManualSupply ? 5 : 10,
        unit,
        isPurchased: false,
        notes: isManualSupply
          ? `Ajouté depuis la réserve (Compté main : ${product.manualCount ?? 0} ${unit})`
          : `Ajouté depuis le catalogue (Stock actuel : ${product.stock ?? 0})`,
      });
    }
  };

  // Current Breadcrumb Title & Subtitle for Top Content Bar
  const getCurrentBreadcrumb = (): { section: string; sub?: string } => {
    if (activeSection === 'sales') {
      return { section: 'Ventes & Analyse', sub: 'Historique, Produits & Suppléments' };
    }
    if (activeSection === 'catalog_snack') {
      const subMap: Record<CatalogSubTab, string> = {
        products: 'Articles & Formules Snack',
        categories: 'Catégories Snack',
        options: 'Options & Suppléments Snack',
      };
      return { section: 'Carte & Produits — Snack', sub: subMap[snackCatalogTab] };
    }
    if (activeSection === 'catalog_billetterie') {
      const subMap: Record<BilletterieCatalogSubTab, string> = {
        products: 'Tarifs, Billets & Activités',
        season_passes: 'Pass Saison (Création, Tarifs, Analyses & Carte)',
        categories: 'Catégories Billetterie',
        billetweb_rules: 'Billets Billetweb du jour (Haute / Basse Saison)',
      };
      return { section: 'Carte & Produits — Billetterie', sub: subMap[billetterieCatalogTab] };
    }
    if (activeSection === 'inventory') {
      const subMap: Record<InventorySubTab, string> = {
        inventories: 'Inventaire & Ajustements',
        deliveries: 'Livraisons & Arrivages',
        suppliers: 'Fournisseurs & Courses',
      };
      return { section: 'Stocks & Appro', sub: subMap[inventoryTab] };
    }
    const subMap: Record<ConfigSubTab, string> = {
      sellers: 'Vendeurs & Équipe en Caisse',
      payments: 'Modes de Règlement',
      vat: 'Taux de TVA & Défaut',
      discounts: 'Remises & Réductions',
      printers: 'Imprimantes & Tickets',
      invoices: 'Factures A4 & Envoi Mail Automatique',
      billetweb: 'Billetweb & Scanette Code-Barres',
      system: 'Système & Maintenance',
    };
    return { section: 'Configuration Caisse', sub: subMap[configTab] };
  };

  const breadcrumb = getCurrentBreadcrumb();

  const renderSidebarNavigation = () => (
    <div className="flex flex-col h-full bg-white text-slate-900">
      {/* Sidebar Header : Retour Caisse & Titre */}
      <div className="p-4 border-b border-slate-200 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackToPos}
            className="flex-1 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-95"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Retour Caisse</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-1">
          <div className="text-xs font-extrabold text-slate-900 tracking-tight">
            Administration
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            FERMYLAND · Snack &amp; Billetterie
          </div>
        </div>
      </div>

      {/* Scrollable Vertical Tree: 4 Grandes Parties + Sous-Parties */}
      <nav
        aria-label="Navigation administration"
        className="flex-1 overflow-y-auto p-3 space-y-5"
      >
        {/* 1. VENTES & ANALYSE */}
        <div className="space-y-1">
          <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            1. Activité commerciale
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveSection('sales');
              setMobileMenuOpen(false);
            }}
            className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between gap-2 transition-all cursor-pointer ${
              activeSection === 'sales'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
            }`}
          >
            <span className="flex items-center gap-2.5 truncate">
              <BarChart3
                className={`w-4 h-4 shrink-0 ${
                  activeSection === 'sales' ? 'text-emerald-400' : 'text-emerald-600'
                }`}
              />
              <span className="truncate">Ventes &amp; Analyse</span>
            </span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                activeSection === 'sales'
                  ? 'bg-slate-800 text-emerald-300'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {orders.length}
            </span>
          </button>
        </div>

        {/* 2. CARTE & PRODUITS — SNACK + SOUS-PARTIES */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveSection('catalog_snack');
            }}
            className="w-full px-2.5 py-1 flex items-center justify-between text-left group cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 group-hover:text-slate-950">
              <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>2. Carte &amp; Produits — Snack</span>
            </span>
          </button>

          <div className="ml-3 pl-2.5 border-l border-amber-200/80 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_snack');
                setSnackCatalogTab('products');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_snack' && snackCatalogTab === 'products'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Articles &amp; Formules</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_snack' && snackCatalogTab === 'products'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {snackProductsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_snack');
                setSnackCatalogTab('categories');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_snack' && snackCatalogTab === 'categories'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Catégories Snack</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_snack' && snackCatalogTab === 'categories'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {snackCategoriesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_snack');
                setSnackCatalogTab('options');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_snack' && snackCatalogTab === 'options'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Options &amp; Suppléments</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_snack' && snackCatalogTab === 'options'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {snackOptionsCount}
              </span>
            </button>
          </div>
        </div>

        {/* 3. CARTE & PRODUITS — BILLETTERIE + SOUS-PARTIES */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveSection('catalog_billetterie');
            }}
            className="w-full px-2.5 py-1 flex items-center justify-between text-left group cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 group-hover:text-slate-950">
              <Ticket className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>3. Carte &amp; Produits — Billetterie</span>
            </span>
          </button>

          <div className="ml-3 pl-2.5 border-l border-indigo-200/80 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_billetterie');
                setBilletterieCatalogTab('products');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'products'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Ticket className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tarifs &amp; Billets</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'products'
                    ? 'bg-indigo-700 text-indigo-100'
                    : 'bg-indigo-50 text-indigo-700'
                }`}
              >
                {billetterieProductsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_billetterie');
                setBilletterieCatalogTab('season_passes');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'season_passes'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <IdCard className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Pass Saison</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_billetterie' &&
                  billetterieCatalogTab === 'season_passes'
                    ? 'bg-indigo-700 text-indigo-100'
                    : 'bg-teal-50 text-teal-800 font-bold'
                }`}
              >
                {seasonPasses.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_billetterie');
                setBilletterieCatalogTab('categories');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'categories'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Catégories Billetterie</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'categories'
                    ? 'bg-indigo-700 text-indigo-100'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {billetterieCategoriesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('catalog_billetterie');
                setBilletterieCatalogTab('billetweb_rules');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'catalog_billetterie' &&
                billetterieCatalogTab === 'billetweb_rules'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Billetweb du jour (Calendrier)</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${
                  activeSection === 'catalog_billetterie' &&
                  billetterieCatalogTab === 'billetweb_rules'
                    ? 'bg-indigo-700 text-indigo-100'
                    : todayBilletwebRule.restrictionMode === 'custom'
                    ? 'bg-amber-100 text-amber-900 font-bold'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {todayBilletwebRule.badge.shortLabel}
              </span>
            </button>
          </div>
        </div>

        {/* 4. STOCKS & APPRO + SOUS-PARTIES */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveSection('inventory');
            }}
            className="w-full px-2.5 py-1 flex items-center justify-between text-left group cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 group-hover:text-slate-950">
              <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>4. Stocks &amp; Appro</span>
            </span>
            {lowStockCount > 0 && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 tabular-nums">
                {lowStockCount} bas
              </span>
            )}
          </button>

          <div className="ml-3 pl-2.5 border-l border-slate-200 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveSection('inventory');
                setInventoryTab('suppliers');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'inventory' && inventoryTab === 'suppliers'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Liste de courses &amp; Fourn.</span>
              </span>
              {pendingShoppingCount > 0 ? (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-bold tabular-nums shrink-0">
                  {pendingShoppingCount}
                </span>
              ) : (
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                    activeSection === 'inventory' && inventoryTab === 'suppliers'
                      ? 'bg-slate-800 text-amber-300'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {suppliers.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('inventory');
                setInventoryTab('inventories');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'inventory' && inventoryTab === 'inventories'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Boxes className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Inventaire &amp; Sorties</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'inventory' && inventoryTab === 'inventories'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {inventories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('inventory');
                setInventoryTab('deliveries');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'inventory' && inventoryTab === 'deliveries'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Livraisons &amp; Arrivages</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'inventory' && inventoryTab === 'deliveries'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {deliveries.length}
              </span>
            </button>
          </div>
        </div>

        {/* 5. CONFIGURATION CAISSE + SOUS-PARTIES */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveSection('config');
            }}
            className="w-full px-2.5 py-1 flex items-center justify-between text-left group cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-700 group-hover:text-slate-950">
              <Settings2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>5. Configuration Caisse</span>
            </span>
          </button>

          <div className="ml-3 pl-2.5 border-l border-slate-200 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('sellers');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'sellers'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Vendeurs &amp; Équipe</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'config' && configTab === 'sellers'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {sellers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('payments');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'payments'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <CreditCard className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Modes de Règlement</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'config' && configTab === 'payments'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {paymentMethods.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('vat');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'vat'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Percent className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Taux de TVA</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'config' && configTab === 'vat'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {vatRates.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('discounts');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'discounts'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Tag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Remises &amp; Réductions</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'config' && configTab === 'discounts'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {discounts.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('printers');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'printers'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Imprimantes &amp; Tickets</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                  activeSection === 'config' && configTab === 'printers'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {printers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('invoices');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'invoices'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Factures &amp; Envoi Mail</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${
                  activeSection === 'config' && configTab === 'invoices'
                    ? 'bg-slate-800 text-amber-300'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                Auto
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('billetweb');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'billetweb'
                  ? 'bg-indigo-600 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Billetweb &amp; Scanette</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${
                  activeSection === 'config' && configTab === 'billetweb'
                    ? 'bg-indigo-700 text-indigo-100'
                    : 'bg-indigo-50 text-indigo-700'
                }`}
              >
                API
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveSection('config');
                setConfigTab('system');
                setMobileMenuOpen(false);
              }}
              className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-all cursor-pointer ${
                activeSection === 'config' && configTab === 'system'
                  ? 'bg-slate-900 text-white font-bold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Système &amp; Maintenance</span>
              </span>
            </button>
          </div>
        </div>
      </nav>

      {/* Sidebar Footer: Real-time Cloud Sync Status */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveSection('config');
            setConfigTab('system');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
            syncStatus === 'connected'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              : syncStatus === 'syncing'
              ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                syncStatus === 'connected'
                  ? 'bg-emerald-500'
                  : syncStatus === 'syncing'
                  ? 'bg-amber-500 animate-pulse'
                  : 'bg-rose-500'
              }`}
            />
            <span>Cloud Firebase</span>
          </span>
          <span className="font-bold">
            {syncStatus === 'connected'
              ? 'En ligne'
              : syncStatus === 'syncing'
              ? 'Connexion...'
              : 'Hors-ligne'}
          </span>
        </button>
        <div className="px-1 flex items-center justify-between text-[10px] font-mono text-slate-500 tabular-nums">
          <span>{products.length} réf.</span>
          <span>·</span>
          <span>{categories.length} catég.</span>
          <span>·</span>
          <span>{orders.length} tickets</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex-1 min-h-0 h-full w-full max-w-full overflow-hidden bg-slate-50/70 text-slate-900 flex flex-col md:flex-row font-sans select-none">
      {/* Desktop Left Sidebar — permanently fixed on left while main content scrolls */}
      <aside className="hidden md:flex md:w-72 shrink-0 border-r border-slate-200 bg-white h-full flex-col z-30 overflow-hidden">
        {renderSidebarNavigation()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-white shadow-2xl z-10 flex flex-col pb-safe">
            {renderSidebarNavigation()}
          </aside>
        </div>
      )}

      {/* Right Viewport: Contextual Header + Independent Scrollable Active Manager */}
      <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden">
        {/* Top Contextual Bar */}
        <header className="min-h-[54px] md:h-14 shrink-0 bg-white border-b border-slate-200 px-3 sm:px-6 py-1.5 md:py-0 flex items-center justify-between gap-2.5 z-20 shadow-2xs">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Bouton Liste de courses complètement à gauche */}
            <button
              type="button"
              onClick={() => {
                setActiveSection('inventory');
                setInventoryTab('suppliers');
              }}
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 tabular-nums ${
                activeSection === 'inventory' && inventoryTab === 'suppliers'
                  ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-2xs'
                  : pendingShoppingCount > 0
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
              }`}
              title="Ouvrir la liste de courses"
            >
              <ShoppingCart
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeSection === 'inventory' && inventoryTab === 'suppliers'
                    ? 'text-slate-950'
                    : pendingShoppingCount > 0
                    ? 'text-rose-600'
                    : 'text-amber-600'
                }`}
              />
              <span>Liste de courses</span>
              {pendingShoppingCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-black ${
                    activeSection === 'inventory' && inventoryTab === 'suppliers'
                      ? 'bg-slate-950 text-amber-300'
                      : 'bg-rose-600 text-white'
                  }`}
                >
                  {pendingShoppingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden min-w-[40px] min-h-[40px] text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Ouvrir le menu d'administration"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Stacked Kicker + Title on Mobile; Inline Breadcrumb on Desktop */}
            <div className="hidden sm:block md:hidden min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                {breadcrumb.section}
              </div>
              <div className="text-xs font-extrabold text-slate-900 truncate">
                {breadcrumb.sub || breadcrumb.section}
              </div>
            </div>

            <div className="hidden md:flex items-center gap-1.5 text-sm min-w-0">
              <span className="font-semibold text-slate-500 truncate">
                {breadcrumb.section}
              </span>
              {breadcrumb.sub && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-bold text-slate-900 truncate">
                    {breadcrumb.sub}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton label="Installer App" />

            {onToggleTestMode && (
              <button
                type="button"
                onClick={onToggleTestMode}
                className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  isTestMode
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-500 shadow-2xs'
                    : 'bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-950 border-slate-200'
                }`}
                title={
                  isTestMode
                    ? 'Désactiver le Mode Test et restaurer vos vraies données'
                    : 'Activer le Mode Test / Formation employés (sans modifier les vraies valeurs)'
                }
              >
                <FlaskConical
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isTestMode ? 'text-slate-950' : 'text-amber-600'
                  }`}
                />
                <span className="hidden sm:inline">
                  {isTestMode ? 'Quitter Mode Test' : 'Mode Test'}
                </span>
              </button>
            )}

            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('catalog_snack');
                  setSnackCatalogTab('products');
                }}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-colors cursor-pointer tabular-nums"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>{lowStockCount} stock(s) bas</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToPos}
              className="md:hidden min-h-[38px] px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Caisse</span>
            </button>
          </div>
        </header>

        {/* Mobile Quick Sub-Tab Strip (1-tap switching without opening the drawer) */}
        {activeSection !== 'sales' && (
          <div className="md:hidden shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar z-10">
            {activeSection === 'catalog_snack' &&
              (
                [
                  { id: 'products', label: 'Articles Snack' },
                  { id: 'categories', label: 'Catégories' },
                  { id: 'options', label: 'Options & Suppléments' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSnackCatalogTab(tab.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    snackCatalogTab === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

            {activeSection === 'catalog_billetterie' &&
              (
                [
                  { id: 'products', label: 'Tarifs & Billets' },
                  { id: 'season_passes', label: 'Pass Saison' },
                  { id: 'billetweb_rules', label: 'Billetweb du jour' },
                  { id: 'categories', label: 'Catégories' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBilletterieCatalogTab(tab.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    billetterieCatalogTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

            {activeSection === 'inventory' &&
              (
                [
                  { id: 'suppliers', label: 'Liste de courses & Fourn.' },
                  { id: 'inventories', label: 'Inventaire' },
                  { id: 'deliveries', label: 'Livraisons' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInventoryTab(tab.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    inventoryTab === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

            {activeSection === 'config' &&
              (
                [
                  { id: 'sellers', label: 'Vendeurs' },
                  { id: 'payments', label: 'Règlements' },
                  { id: 'vat', label: 'TVA' },
                  { id: 'discounts', label: 'Remises' },
                  { id: 'printers', label: 'Tickets' },
                  { id: 'invoices', label: 'Factures PDF' },
                  { id: 'billetweb', label: 'API Billetweb' },
                  { id: 'system', label: 'Système' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setConfigTab(tab.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    configTab === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </div>
        )}

        {/* Main Content Viewport (independent vertical scroll so left sidebar never disappears) */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <main className="p-3.5 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6 pb-safe">
          {/* 1. SECTION VENTES & HISTORIQUE */}
          {activeSection === 'sales' && (
            <SalesManager
              orders={orders}
              products={products}
              seasonPasses={seasonPasses}
              onRefundOrder={onRefundOrder}
              onDeleteOrder={onDeleteOrder}
              onUpdateOrder={onUpdateOrder}
              onPrintOrder={onPrintOrder}
              onSendInvoice={onSendInvoice}
            />
          )}

          {/* 2. SECTION CARTE & PRODUITS — SNACK */}
          {activeSection === 'catalog_snack' && snackCatalogTab === 'products' && (
            <ProductsManager
              key="products-snack"
              fixedModule="snack"
              products={products}
              categories={categories}
              optionGroups={optionGroups}
              shoppingList={shoppingList}
              vatRates={vatRates}
              defaultVatRate={defaultVatRate}
              onSaveProduct={onSaveProduct}
              onDeleteProduct={onDeleteProduct}
              onToggleAvailability={onToggleProductAvailability}
              onUpdateStock={onUpdateStock}
              onAddToShoppingList={handleQuickAddProductToShoppingList}
              onToggleShoppingItem={onToggleShoppingItem}
            />
          )}

          {activeSection === 'catalog_snack' && snackCatalogTab === 'categories' && (
            <CategoriesManager
              key="categories-snack"
              fixedModule="snack"
              categories={categories}
              products={products}
              onSaveCategory={onSaveCategory}
              onDeleteCategory={onDeleteCategory}
            />
          )}

          {activeSection === 'catalog_snack' && snackCatalogTab === 'options' && (
            <OptionsManager
              key="options-snack"
              fixedModule="snack"
              optionGroups={optionGroups}
              onSaveOptionGroup={onSaveOptionGroup}
              onDeleteOptionGroup={onDeleteOptionGroup}
            />
          )}

          {/* 3. SECTION CARTE & PRODUITS — BILLETTERIE */}
          {activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'products' && (
            <div className="space-y-4">
              {/* Quick Bar: Today's Accepted Billetweb Events / Seasons */}
              <div className="p-3.5 bg-white rounded-2xl border border-indigo-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Contrôle Billetweb du jour (Haute / Basse Saison) :{' '}
                      {ticketConfig?.billetwebRestrictionMode === 'custom' ? (
                        <span className="text-amber-700">
                          Restreint ({ticketConfig.billetwebAcceptedEventIds?.length || 0}{' '}
                          événement(s) / {ticketConfig.billetwebAcceptedTicketKeys?.length || 0}{' '}
                          billet(s) autorisé(s))
                        </span>
                      ) : (
                        <span className="text-emerald-700">
                          Tous les billets Billetweb valides sont acceptés
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      Choisissez quels événements et billets importés de Billetweb sont acceptés à la Scanette aujourd’hui.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setBilletterieCatalogTab('billetweb_rules')}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Paramétrer les billets Billetweb du jour</span>
                </button>
              </div>

              <ProductsManager
                key="products-billetterie"
                fixedModule="billetterie"
                products={products}
                categories={categories}
                optionGroups={optionGroups}
                shoppingList={shoppingList}
                vatRates={vatRates}
                defaultVatRate={defaultVatRate}
                onSaveProduct={onSaveProduct}
                onDeleteProduct={onDeleteProduct}
                onToggleAvailability={onToggleProductAvailability}
                onUpdateStock={onUpdateStock}
                onAddToShoppingList={handleQuickAddProductToShoppingList}
                onToggleShoppingItem={onToggleShoppingItem}
              />
            </div>
          )}

          {activeSection === 'catalog_billetterie' &&
            billetterieCatalogTab === 'season_passes' && (
              <SeasonPassesManager
                seasonPasses={seasonPasses}
                products={products}
                vatRates={vatRates}
                defaultVatRate={defaultVatRate}
                ticketConfig={ticketConfig}
                activeSeller={activeSeller}
                onSaveSeasonPass={onSaveSeasonPass || (() => {})}
                onDeleteSeasonPass={onDeleteSeasonPass || (() => {})}
                onRecordSeasonPassEntry={onRecordSeasonPassEntry || (() => {})}
                onRemoveSeasonPassVisit={onRemoveSeasonPassVisit || (() => {})}
                onSaveProduct={onSaveProduct}
                onDeleteProduct={onDeleteProduct}
                onToggleProductAvailability={onToggleProductAvailability}
                onSendPassTariffToPos={onSendPassTariffToPos}
                onSaveTicketConfig={onSaveTicketConfig}
                onOpenScanner={onOpenScanner}
              />
            )}

          {activeSection === 'catalog_billetterie' && billetterieCatalogTab === 'categories' && (
            <CategoriesManager
              key="categories-billetterie"
              fixedModule="billetterie"
              categories={categories}
              products={products}
              onSaveCategory={onSaveCategory}
              onDeleteCategory={onDeleteCategory}
            />
          )}

          {activeSection === 'catalog_billetterie' &&
            billetterieCatalogTab === 'billetweb_rules' && (
              <BilletwebDailyRulesPanel
                config={ticketConfig || DEFAULT_TICKET_CONFIG}
                onSaveConfig={onSaveTicketConfig || (() => {})}
                products={products}
                categories={categories}
                onImportTariffToPos={onSaveProduct}
              />
            )}

          {/* 4. SECTION STOCKS & APPRO */}
          {activeSection === 'inventory' && inventoryTab === 'inventories' && (
            <InventoryManager
              products={products}
              categories={categories}
              inventories={inventories}
              stockOutflows={stockOutflows}
              securityCode={securityCode}
              onUpdateStock={onUpdateStock}
              onBatchUpdateStock={onBatchUpdateStock}
              onBatchUpdateManualCount={onBatchUpdateManualCount}
              onSaveProduct={onSaveProduct}
              onSaveInventorySession={onSaveInventorySession}
              onSaveStockOutflow={onSaveStockOutflow}
            />
          )}

          {activeSection === 'inventory' && inventoryTab === 'deliveries' && (
            <DeliveriesManager
              deliveries={deliveries}
              products={products}
              suppliers={suppliers}
              onSaveDelivery={onSaveDelivery}
              onDeleteDelivery={onDeleteDelivery}
            />
          )}

          {activeSection === 'inventory' && inventoryTab === 'suppliers' && (
            <SuppliersManager
              suppliers={suppliers}
              shoppingList={shoppingList}
              products={products}
              onSaveSupplier={onSaveSupplier}
              onDeleteSupplier={onDeleteSupplier}
              onSaveShoppingItem={onSaveShoppingItem}
              onDeleteShoppingItem={onDeleteShoppingItem}
              onToggleShoppingItemPurchased={onToggleShoppingItemPurchased}
              onAddLowStockToShoppingList={onAddLowStockToShoppingList}
              onConvertShoppingToDelivery={onConvertShoppingToDelivery}
            />
          )}

          {/* 5. SECTION CONFIGURATION & SYSTÈME */}
          {activeSection === 'config' && configTab === 'sellers' && (
            <SellersManager
              sellers={sellers}
              activeSeller={activeSeller}
              orders={orders}
              onUpdateSellers={onUpdateSellers || (() => {})}
              onChangeActiveSeller={onChangeActiveSeller || (() => {})}
            />
          )}

          {activeSection === 'config' && configTab === 'payments' && (
            <PaymentMethodsManager
              paymentMethods={paymentMethods}
              onTogglePaymentMethod={onTogglePaymentMethod}
              onAddPaymentMethod={onAddPaymentMethod}
              onUpdatePaymentMethod={onUpdatePaymentMethod}
              onDeletePaymentMethod={onDeletePaymentMethod}
            />
          )}

          {activeSection === 'config' && configTab === 'vat' && (
            <VatManager
              vatRates={vatRates}
              onSaveVatRate={onSaveVatRate}
              onDeleteVatRate={onDeleteVatRate}
              onSetDefaultVatRate={onSetDefaultVatRate}
            />
          )}

          {activeSection === 'config' && configTab === 'discounts' && (
            <DiscountsManager
              discounts={discounts}
              onSaveDiscount={onSaveDiscount || (() => {})}
              onDeleteDiscount={onDeleteDiscount || (() => {})}
            />
          )}

          {activeSection === 'config' && configTab === 'printers' && (
            <PrintersAndTicketsManager
              config={ticketConfig || DEFAULT_TICKET_CONFIG}
              onSaveConfig={onSaveTicketConfig || (() => {})}
              printers={printers}
              onSavePrinters={onSavePrinters}
              onUpdatePrinter={onUpdatePrinter || (() => {})}
            />
          )}

          {activeSection === 'config' && configTab === 'invoices' && (
            <InvoiceCustomizationManager
              config={ticketConfig || DEFAULT_TICKET_CONFIG}
              onSaveConfig={onSaveTicketConfig || (() => {})}
            />
          )}

          {activeSection === 'config' && configTab === 'billetweb' && (
            <BilletwebConfigManager
              config={ticketConfig || DEFAULT_TICKET_CONFIG}
              onSaveConfig={onSaveTicketConfig || (() => {})}
              products={products}
              categories={categories}
              onImportTariffToPos={onSaveProduct}
            />
          )}

          {activeSection === 'config' && configTab === 'system' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Test / Training Sandbox Mode Card */}
              <div
                className={`md:col-span-2 p-6 rounded-2xl border shadow-xs space-y-4 ${
                  isTestMode
                    ? 'bg-amber-50/90 border-amber-400'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${
                        isTestMode
                          ? 'bg-slate-950 text-amber-400 border-slate-900'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      <FlaskConical className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Mode Test &amp; Formation Employés (Bac à sable isolé)
                      </h3>
                      <p className="text-xs text-slate-600">
                        Montrez et testez toutes les fonctionnalités sans jamais modifier vos vraies valeurs
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-xl border shrink-0 self-start sm:self-auto ${
                      isTestMode
                        ? 'bg-amber-400 text-slate-950 border-amber-500'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span>{isTestMode ? 'Mode Test ACTIF' : 'Mode Production (Réel)'}</span>
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed bg-white/80 p-3.5 rounded-xl border border-slate-200">
                  Lorsque le <strong>Mode Test</strong> est activé, une copie temporaire de votre caisse est créée en mémoire : vos employés peuvent encaisser des tickets, modifier les stocks, scanner des billets ou des <strong>Pass Saison</strong>, créer des cartes d&apos;abonnés ou même tester la remise à zéro des ventes. <strong>Aucune écriture n&apos;est envoyée vers Firebase Cloud, le stockage local ou Billetweb.</strong> Dès que vous désactivez le Mode Test, vos vraies valeurs exactes sont immédiatement restaurées.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  {onToggleTestMode && (
                    <button
                      type="button"
                      onClick={onToggleTestMode}
                      className={`min-h-[42px] px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs ${
                        isTestMode
                          ? 'bg-slate-950 hover:bg-slate-800 text-white'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                    >
                      {isTestMode ? (
                        <>
                          <Power className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>Désactiver le Mode Test et restaurer les vraies valeurs</span>
                        </>
                      ) : (
                        <>
                          <FlaskConical className="w-4 h-4 shrink-0" />
                          <span>Activer le Mode Test / Formation</span>
                        </>
                      )}
                    </button>
                  )}

                  {isTestMode && onResetTestSandbox && (
                    <button
                      type="button"
                      onClick={onResetTestSandbox}
                      className="min-h-[42px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-amber-400 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Réinitialiser les essais de formation</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Security PIN card */}
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Code PIN responsable</h3>
                      <p className="text-xs text-slate-500">
                        Code demandé pour se connecter à l&apos;Administration
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>Actif</span>
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Ce code verrouille l&apos;accès à la partie <strong>Administration</strong> depuis la caisse. Dès que vous cliquez sur « Retour Caisse », l&apos;accès est de nouveau protégé par ce code PIN.
                </p>

                <form
                  onSubmit={e => {
                    e.preventDefault();
                    const cleaned = newPinCode.trim();
                    if (cleaned.length < 4 || cleaned.length > 8) {
                      setPinError('Le code PIN responsable doit contenir entre 4 et 8 chiffres.');
                      return;
                    }
                    setPinError(null);
                    onUpdateSecurityCode(cleaned);
                    setPinChangeSuccess(true);
                    setTimeout(() => setPinChangeSuccess(false), 3000);
                  }}
                  className="space-y-3 text-xs"
                >
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Code PIN responsable (4 à 8 chiffres)
                    </label>
                    <div className="relative">
                      <input
                        type={showPinValue ? 'text' : 'password'}
                        inputMode="numeric"
                        minLength={4}
                        maxLength={8}
                        value={newPinCode}
                        onChange={e => {
                          setPinError(null);
                          setNewPinCode(e.target.value);
                        }}
                        placeholder="Ex: 1234"
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl pl-3.5 pr-10 py-2 font-mono text-sm font-extrabold tracking-widest text-slate-900 focus:outline-none focus:border-amber-400 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPinValue(v => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
                        title={showPinValue ? 'Masquer le code PIN' : 'Afficher le code PIN'}
                      >
                        {showPinValue ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {pinError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{pinError}</span>
                    </div>
                  )}

                  {pinChangeSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Code PIN responsable enregistré et synchronisé.</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[42px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>Enregistrer le code PIN responsable</span>
                  </button>
                </form>
              </div>

              {/* Reset all sales card */}
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Réinitialiser toutes les ventes
                      </h3>
                      <p className="text-xs text-slate-500">
                        Remise à zéro des tickets et du chiffre d’affaires
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 tabular-nums shrink-0">
                    {orders.length} ticket{orders.length > 1 ? 's' : ''}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Supprime définitivement tout l’historique des ventes (sur cet appareil et dans Firebase Cloud) et remet la numérotation des tickets à zéro. Vos produits, catégories, stocks, fournisseurs et réglages sont intégralement conservés.
                </p>

                {resetSalesSuccess && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Toutes les ventes ont été effacées avec succès.</span>
                  </div>
                )}

                {!confirmResetSales ? (
                  <button
                    type="button"
                    disabled={isResettingSales}
                    onClick={() => {
                      setResetSalesSuccess(false);
                      setConfirmResetSales(true);
                    }}
                    className="px-4 py-2.5 text-xs font-bold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer w-full disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      Réinitialiser toutes les ventes ({orders.length})
                    </span>
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                    <p className="text-xs font-bold text-rose-900 leading-snug">
                      Confirmer la suppression définitive de toutes les ventes ({orders.length} ticket{orders.length > 1 ? 's' : ''}) ? Cette opération est irréversible.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isResettingSales}
                        onClick={async () => {
                          if (!onResetAllSales) return;
                          setIsResettingSales(true);
                          try {
                            await onResetAllSales();
                            setResetSalesSuccess(true);
                            setTimeout(() => setResetSalesSuccess(false), 5000);
                          } finally {
                            setIsResettingSales(false);
                            setConfirmResetSales(false);
                          }
                        }}
                        className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {isResettingSales ? 'Suppression...' : 'Oui, effacer toutes les ventes'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isResettingSales}
                        onClick={() => setConfirmResetSales(false)}
                        className="flex-1 py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Reset to defaults card */}
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center border border-red-100">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Restaurer les données d’usine</h3>
                    <p className="text-xs text-slate-500">Remise à zéro du catalogue d’origine</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Cette action réinitialise les produits du Snack &amp; Billetterie par défaut du Parc, les catégories initiales, les formules, les stocks et les modes de règlement.
                </p>

                {!confirmFactoryReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmFactoryReset(true)}
                    className="px-4 py-2.5 text-xs font-bold text-red-700 hover:text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer w-full"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Restaurer les données par défaut</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-2">
                    <p className="text-xs font-bold text-red-800">
                      Confirmer la remise à zéro du catalogue d’origine ?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmFactoryReset(false);
                          onResetToDefaults();
                        }}
                        className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmFactoryReset(false)}
                        className="flex-1 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Cloud Sync Diagnostic & Status */}
              <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                      syncStatus === 'connected'
                        ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                        : syncStatus === 'syncing'
                        ? 'bg-amber-50 text-amber-600 border-amber-100'
                        : 'bg-rose-50 text-rose-600 border-rose-100'
                    }`}
                  >
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Synchronisation Cloud &amp; Cache
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      Projet : {FIREBASE_CONFIG_SUMMARY.projectId}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between items-center p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-slate-600 font-medium">Base de données Firebase</span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded-md border ${
                        syncStatus === 'connected'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          : syncStatus === 'syncing'
                          ? 'text-amber-700 bg-amber-50 border-amber-200'
                          : 'text-rose-700 bg-rose-50 border-rose-200'
                      }`}
                    >
                      {syncStatus === 'connected'
                        ? 'Connectée en direct'
                        : syncStatus === 'syncing'
                        ? 'Connexion...'
                        : 'Hors-ligne / Erreur'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-slate-600 font-medium">Dernière synchronisation</span>
                    <span className="font-mono text-slate-800 font-bold tabular-nums">
                      {lastSyncTime ? lastSyncTime.toLocaleTimeString('fr-FR') : 'En attente'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                    <span className="text-slate-600 font-medium">Commandes archivées</span>
                    <span className="font-mono text-slate-800 font-bold tabular-nums">
                      {orders.length}
                    </span>
                  </div>
                </div>

                {syncError && (
                  <div className="p-3 bg-rose-50 rounded-xl border border-rose-200 text-xs text-rose-800 space-y-1">
                    <div className="font-bold text-rose-900 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Détail de l’erreur Firebase :</span>
                    </div>
                    <p className="leading-snug">{syncError}</p>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  {onPushLocalToCloud && (
                    <button
                      type="button"
                      onClick={onPushLocalToCloud}
                      className="w-full py-2.5 px-3 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>Envoyer mes données locales vers le Cloud</span>
                    </button>
                  )}

                  {onRefreshSync && (
                    <button
                      type="button"
                      onClick={onRefreshSync}
                      className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Tester &amp; Re-synchroniser maintenant</span>
                    </button>
                  )}
                </div>

                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/60 flex items-start gap-2 text-xs text-amber-900">
                  <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Vos articles, suppléments, stocks, factures, réglages Billetweb et ventes sont synchronisés en temps réel entre tous vos écrans.
                  </span>
                </div>
              </div>
            </div>
          )}
          </main>
        </div>
      </div>
    </div>
  );
};
