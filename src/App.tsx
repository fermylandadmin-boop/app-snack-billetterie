import React, { useState, useEffect, useRef } from 'react';
import { PosHeader } from './components/pos/PosHeader';
import { ProductGrid } from './components/pos/ProductGrid';
import { OrderTicket } from './components/pos/OrderTicket';
import { PaymentModal } from './components/pos/PaymentModal';
import { HeldOrdersModal } from './components/pos/HeldOrdersModal';
import { TodaySalesModal } from './components/pos/TodaySalesModal';
import { ProductOptionsModal } from './components/pos/ProductOptionsModal';
import { FormulaWizardModal } from './components/pos/FormulaWizardModal';
import {
  BilletwebScannerModal,
  ScanFeedbackState,
  formatBilletwebCheckinDate,
} from './components/pos/BilletwebScannerModal';
import { resolveBilletwebRuleForDate } from './utils/billetwebSchedule';
import { AdminLayout } from './components/admin/AdminLayout';
import { KitchenDisplay } from './components/kitchen/KitchenDisplay';
import { PrintTicketModal } from './components/common/PrintTicketModal';
import { SendInvoiceModal } from './components/common/SendInvoiceModal';
import { AdminPinModal } from './components/common/AdminPinModal';
import { TestModeBanner } from './components/common/TestModeBanner';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { CreateSeasonPassPosModal } from './components/pos/CreateSeasonPassPosModal';
import {
  findMatchingSeasonPass,
  isSeasonPassCodeCandidate,
  formatPassValidityDate,
  getEffectiveSeasonPassStatus,
  resolveSeasonPassValidFrom,
  resolveSeasonPassValidUntil,
  resolveSeasonPassYear,
} from './utils/seasonPassUtils';
import { getSnackStockMode, getManualSupplyUnit } from './utils/snackStockUtils';
import { getOrderItemUnitExtras } from './utils/orderRevenue';
import { CheckCircle2, AlertTriangle, RotateCcw, X, QrCode } from 'lucide-react';
import { 
  Product, 
  Category, 
  ProductOptionGroup, 
  PaymentMethodConfig, 
  PaymentMethodType, 
  OrderItem, 
  SelectedOption,
  SelectedFormulaChoice,
  CompletedOrder, 
  HeldOrder,
  ProductModule,
  KitchenStatus,
  AppViewMode,
  Supplier,
  Delivery,
  ShoppingListItem,
  VatRateConfig,
  InventorySession,
  StockOutflowRecord,
  PredefinedDiscount,
  TicketCustomizationConfig,
  PrinterDeviceConfig,
  ParkAttendanceState,
  BilletwebScannedTicket,
  InvoiceDetails,
  SeasonPass,
  SeasonPassVisit,
} from './types';
import { 
  DEFAULT_CATEGORIES, 
  DEFAULT_OPTION_GROUPS, 
  DEFAULT_PRODUCTS, 
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SELLERS
} from './data/products';
import {
  DEFAULT_SUPPLIERS,
  DEFAULT_DELIVERIES,
  DEFAULT_SHOPPING_LIST
} from './data/suppliers';
import {
  DEFAULT_VAT_RATES,
  DEFAULT_SECURITY_CODE
} from './data/vatAndSecurity';
import {
  DEFAULT_DISCOUNTS
} from './data/discounts';
import {
  DEFAULT_TICKET_CONFIG,
  DEFAULT_PRINTERS,
  normalizeLegacyParkDefaults,
} from './data/ticketConfig';
import {
  generateSnackTicketHtml,
  generateBilletterieTicketHtml,
  generateKitchenTicketHtml,
  getVisibleSelectedOptions
} from './utils/printUtils';
import { dispatchPrintForTarget } from './services/printBridgeService';
import {
  testFirestoreConnection,
  subscribeToFirestoreErrors,
  getHumanReadableFirestoreError,
} from './firebase';
import {
  subscribeToProducts,
  saveProductToFirestore,
  deleteProductFromFirestore,
  subscribeToCategories,
  saveCategoryToFirestore,
  deleteCategoryFromFirestore,
  subscribeToOptionGroups,
  saveOptionGroupToFirestore,
  deleteOptionGroupFromFirestore,
  subscribeToOrders,
  saveOrderToFirestore,
  deleteOrderFromFirestore,
  deleteAllOrdersFromFirestore,
  subscribeToSuppliers,
  saveSupplierToFirestore,
  deleteSupplierFromFirestore,
  subscribeToDeliveries,
  saveDeliveryToFirestore,
  deleteDeliveryFromFirestore,
  subscribeToShoppingList,
  saveShoppingItemToFirestore,
  deleteShoppingItemFromFirestore,
  subscribeToInventories,
  saveInventoryToFirestore,
  subscribeToStockOutflows,
  saveStockOutflowToFirestore,
  subscribeToVatRates,
  saveVatRateToFirestore,
  deleteVatRateFromFirestore,
  subscribeToParkAttendance,
  saveParkAttendanceToFirestore,
  subscribeToTicketConfig,
  saveTicketConfigToFirestore,
  subscribeToPosConfig,
  savePosConfigToFirestore,
  subscribeToSeasonPasses,
  saveSeasonPassToFirestore,
  deleteSeasonPassFromFirestore,
  setFirebaseSyncTestMode,
  syncLocalStateToCloudIfEmpty,
  forcePushAllLocalDataToCloud,
  LocalPosDataSnapshot,
} from './services/firebaseSync';
import { ShoppingBag, Grid, Receipt, ArrowRight } from 'lucide-react';

interface ProductionStateSnapshot {
  categories: Category[];
  optionGroups: ProductOptionGroup[];
  products: Product[];
  paymentMethods: PaymentMethodConfig[];
  suppliers: Supplier[];
  deliveries: Delivery[];
  shoppingList: ShoppingListItem[];
  vatRates: VatRateConfig[];
  inventories: InventorySession[];
  stockOutflows: StockOutflowRecord[];
  securityCode: string;
  completedOrders: CompletedOrder[];
  heldOrders: HeldOrder[];
  currentOrderNumber: number;
  currentItems: OrderItem[];
  discountPercent: number;
  appliedDiscount: { name: string; type: 'percent' | 'fixed'; value: number } | null;
  discounts: PredefinedDiscount[];
  ticketConfig: TicketCustomizationConfig;
  printers: PrinterDeviceConfig[];
  sellers: string[];
  activeSeller: string;
  parkAttendance: ParkAttendanceState;
  seasonPasses: SeasonPass[];
  recentBilletwebScans: ScanFeedbackState[];
}

export default function App() {
  // Current screen mode: 'pos' | 'kitchen' | 'admin'
  const [currentMode, setCurrentMode] = useState<AppViewMode>('pos');

  // Active module in POS: 'snack' or 'billetterie'
  const [activeModule, setActiveModule] = useState<ProductModule>('snack');

  // Master Data with LocalStorage Persistence & Firebase Sync
  const [categories, setCategories] = useState<Category[]>(() => {
    const saved = localStorage.getItem('pos_categories');
    return saved ? JSON.parse(saved) : DEFAULT_CATEGORIES;
  });

  const [optionGroups, setOptionGroups] = useState<ProductOptionGroup[]>(() => {
    const saved = localStorage.getItem('pos_option_groups');
    return saved ? JSON.parse(saved) : DEFAULT_OPTION_GROUPS;
  });

  const enrichLegacyDefaultFormulas = (list: Product[]): Product[] =>
    list.map((p) => {
      if (p.isFormula !== undefined || p.isBundle) return p;
      const def = DEFAULT_PRODUCTS.find(
        (dp) => dp.id === p.id && dp.isFormula && dp.formulaSteps && dp.formulaSteps.length > 0
      );
      if (!def) return p;
      return {
        ...p,
        isFormula: true,
        trackStock: false,
        formulaSteps: def.formulaSteps,
      };
    });

  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('pos_products');
    return saved ? enrichLegacyDefaultFormulas(JSON.parse(saved)) : DEFAULT_PRODUCTS;
  });

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>(() => {
    const saved = localStorage.getItem('pos_payment_methods');
    return saved ? JSON.parse(saved) : DEFAULT_PAYMENT_METHODS;
  });

  // Suppliers, Deliveries & Shopping List
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('pos_suppliers');
    return saved ? JSON.parse(saved) : DEFAULT_SUPPLIERS;
  });

  const [deliveries, setDeliveries] = useState<Delivery[]>(() => {
    const saved = localStorage.getItem('pos_deliveries');
    return saved ? JSON.parse(saved) : DEFAULT_DELIVERIES;
  });

  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(() => {
    const saved = localStorage.getItem('pos_shopping_list');
    return saved ? JSON.parse(saved) : DEFAULT_SHOPPING_LIST;
  });

  // VAT Rates Configuration
  const [vatRates, setVatRates] = useState<VatRateConfig[]>(() => {
    const saved = localStorage.getItem('pos_vat_rates');
    return saved ? JSON.parse(saved) : DEFAULT_VAT_RATES;
  });

  // Physical Inventories & Adjustments
  const [inventories, setInventories] = useState<InventorySession[]>(() => {
    const saved = localStorage.getItem('pos_inventories');
    return saved ? JSON.parse(saved) : [];
  });

  // Exceptional Stock Outflows (PIN-Protected)
  const [stockOutflows, setStockOutflows] = useState<StockOutflowRecord[]>(() => {
    const saved = localStorage.getItem('pos_stock_outflows');
    return saved ? JSON.parse(saved) : [];
  });

  // Security Code for Stock Outflows
  const [securityCode, setSecurityCode] = useState<string>(() => {
    return localStorage.getItem('pos_security_code') || DEFAULT_SECURITY_CODE;
  });

  // Completed Orders (synced with Firestore)
  const [completedOrders, setCompletedOrders] = useState<CompletedOrder[]>(() => {
    const saved = localStorage.getItem('pos_completed_orders');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fallback
      }
    }
    return [
      {
        id: 'ord-101',
        orderNumber: 101,
        timestamp: new Date(Date.now() - 1000 * 60 * 75).toISOString(),
        items: [
          {
            product: DEFAULT_PRODUCTS.find(p => p.id === 'cafe-expresso') || DEFAULT_PRODUCTS[0],
            quantity: 2
          },
          {
            product: DEFAULT_PRODUCTS.find(p => p.id === 'crepe-sucre') || DEFAULT_PRODUCTS[1],
            quantity: 1,
            selectedOptions: [
              { groupId: 'opt-crepe-parfum', groupName: 'Garniture', optionId: 'g-sucre', optionName: 'Beurre & Sucre', extraPrice: 0 }
            ]
          }
        ],
        total: 7.10,
        paymentMethod: 'cb',
        isRefunded: false
      },
      {
        id: 'ord-102',
        orderNumber: 102,
        timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
        items: [
          {
            product: DEFAULT_PRODUCTS.find(p => p.id === 'f-dej') || DEFAULT_PRODUCTS[0],
            quantity: 1,
            selectedOptions: [
              { groupId: 'opt-cuisson', groupName: 'Cuisson', optionId: 'c-apoint', optionName: 'À point', extraPrice: 0 },
              { groupId: 'opt-sauces', groupName: 'Sauce', optionId: 's-burger', optionName: 'Sauce Burger maison', extraPrice: 0 }
            ]
          }
        ],
        total: 13.50,
        paymentMethod: 'resto',
        isRefunded: false
      },
      {
        id: 'ord-103',
        orderNumber: 103,
        timestamp: new Date(Date.now() - 1000 * 60 * 20).toISOString(),
        items: [
          {
            product: DEFAULT_PRODUCTS.find(p => p.id === 'billet-adulte') || DEFAULT_PRODUCTS[0],
            quantity: 2
          },
          {
            product: DEFAULT_PRODUCTS.find(p => p.id === 'billet-enfant') || DEFAULT_PRODUCTS[1],
            quantity: 1
          }
        ],
        total: 32.50,
        paymentMethod: 'especes',
        amountTendered: 40,
        changeGiven: 7.50,
        isRefunded: false
      }
    ];
  });

  // Held Orders
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);

  // Current active ticket state
  const [currentOrderNumber, setCurrentOrderNumber] = useState<number>(104);
  const [currentItems, setCurrentItems] = useState<OrderItem[]>([]);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [appliedDiscount, setAppliedDiscount] = useState<{
    name: string;
    type: 'percent' | 'fixed';
    value: number;
  } | null>(null);

  // Predefined discounts (editable in back-office)
  const [discounts, setDiscounts] = useState<PredefinedDiscount[]>(() => {
    const saved = localStorage.getItem('pos_discounts');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // fallback
      }
    }
    return DEFAULT_DISCOUNTS;
  });

  // Cloud synchronization status & diagnostics
  const [syncStatus, setSyncStatus] = useState<'connected' | 'syncing' | 'offline'>('syncing');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncRefreshKey, setSyncRefreshKey] = useState<number>(0);
  const [liveAlert, setLiveAlert] = useState<{
    title: string;
    message: string;
    orderId: string;
    variant?: 'success' | 'warning';
    unvalidateTicket?: BilletwebScannedTicket;
  } | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const initialOrdersLoadedRef = useRef<boolean>(false);
  const lastOrdersCountRef = useRef<number>(0);

  // Ticket customization & 3-printers architecture configuration
  const [ticketConfig, setTicketConfig] = useState<TicketCustomizationConfig>(() => {
    const saved = localStorage.getItem('pos_ticket_config');
    if (saved) {
      try {
        const merged = { ...DEFAULT_TICKET_CONFIG, ...JSON.parse(saved) };
        return normalizeLegacyParkDefaults(merged).config;
      } catch {
        return DEFAULT_TICKET_CONFIG;
      }
    }
    return DEFAULT_TICKET_CONFIG;
  });

  const [printers, setPrinters] = useState<PrinterDeviceConfig[]>(() => {
    const saved = localStorage.getItem('pos_printers');
    return saved ? JSON.parse(saved) : DEFAULT_PRINTERS;
  });

  // Team / Sellers list (synced via PosGlobalConfig) & active cashier on this terminal
  const [sellers, setSellers] = useState<string[]>(() => {
    const saved = localStorage.getItem('pos_sellers');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // ignore parse error
      }
    }
    return DEFAULT_SELLERS;
  });

  const [activeSeller, setActiveSeller] = useState<string>(() => {
    const saved = localStorage.getItem('pos_active_seller');
    if (saved !== null) return saved;
    return DEFAULT_SELLERS[0] || '';
  });

  // Season Passes ("Pass Saison" with holder photo, QR code & venue tracking)
  const [seasonPasses, setSeasonPasses] = useState<SeasonPass[]>(() => {
    const saved = localStorage.getItem('pos_season_passes');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // ignore parse error
      }
    }
    return [];
  });

  // Isolated Test / Training Mode ("Mode Test") state
  const [isTestMode, setIsTestMode] = useState<boolean>(false);
  const isTestModeRef = useRef<boolean>(false);
  isTestModeRef.current = isTestMode;
  const productionSnapshotRef = useRef<ProductionStateSnapshot | null>(null);
  const lastSeasonPassScanGuardRef = useRef<{ passId: string; time: number }>({
    passId: '',
    time: 0,
  });

  // Modals state
  const [selectedProductForOptions, setSelectedProductForOptions] = useState<Product | null>(null);
  const [selectedProductForFormula, setSelectedProductForFormula] = useState<Product | null>(null);
  const [editingCartItemIndex, setEditingCartItemIndex] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType | null>(null);
  const [isTodaySalesOpen, setIsTodaySalesOpen] = useState(false);
  const [isHeldOrdersOpen, setIsHeldOrdersOpen] = useState(false);
  const [isBilletwebScannerOpen, setIsBilletwebScannerOpen] = useState(false);
  const [isCreateSeasonPassPosOpen, setIsCreateSeasonPassPosOpen] = useState(false);
  const [pinModalPurpose, setPinModalPurpose] = useState<'admin' | 'test_mode' | null>(null);
  const isAdminPinModalOpen = pinModalPurpose !== null;
  const [recentBilletwebScans, setRecentBilletwebScans] = useState<ScanFeedbackState[]>([]);
  const [printModalOrder, setPrintModalOrder] = useState<CompletedOrder | null>(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState<CompletedOrder | null>(null);

  const getLocalTodayKey = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  // Live Park Attendance state (auto Billetterie entries + manual delta for exits/passes)
  const [parkAttendance, setParkAttendance] = useState<ParkAttendanceState>(() => {
    const todayKey = getLocalTodayKey();
    const saved = localStorage.getItem('pos_park_attendance');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ParkAttendanceState;
        if (parsed && parsed.date === todayKey) {
          return parsed;
        }
      } catch {
        // ignore parse error
      }
    }
    return {
      date: todayKey,
      manualDelta: 0,
      updatedAt: new Date().toISOString(),
    };
  });

  // Mobile layout tab switcher ('products' or 'ticket')
  const [mobileTab, setMobileTab] = useState<'products' | 'ticket'>('products');

  // Keep current order number in sync with highest existing order number
  useEffect(() => {
    if (completedOrders.length > 0) {
      const maxNum = Math.max(...completedOrders.map(o => o.orderNumber || 0), 0);
      setCurrentOrderNumber(maxNum + 1);
    }
  }, [completedOrders]);

  const buildLocalSnapshot = (): LocalPosDataSnapshot => ({
    categories,
    optionGroups,
    products,
    orders: completedOrders,
    suppliers,
    deliveries,
    shoppingList,
    vatRates,
    inventories,
    stockOutflows,
    parkAttendance,
    ticketConfig,
    seasonPasses,
    posConfig: {
      paymentMethods,
      discounts,
      printers,
      securityCode,
      sellers,
      updatedAt: new Date().toISOString(),
    },
  });

  const captureCurrentProductionSnapshot = (): ProductionStateSnapshot =>
    JSON.parse(
      JSON.stringify({
        categories,
        optionGroups,
        products,
        paymentMethods,
        suppliers,
        deliveries,
        shoppingList,
        vatRates,
        inventories,
        stockOutflows,
        securityCode,
        completedOrders,
        heldOrders,
        currentOrderNumber,
        currentItems,
        discountPercent,
        appliedDiscount,
        discounts,
        ticketConfig,
        printers,
        sellers,
        activeSeller,
        parkAttendance,
        seasonPasses,
        recentBilletwebScans,
      } satisfies ProductionStateSnapshot)
    );

  const applyProductionSnapshot = (snap: ProductionStateSnapshot) => {
    const clone: ProductionStateSnapshot = JSON.parse(JSON.stringify(snap));
    setCategories(clone.categories);
    setOptionGroups(clone.optionGroups);
    setProducts(clone.products);
    setPaymentMethods(clone.paymentMethods);
    setSuppliers(clone.suppliers);
    setDeliveries(clone.deliveries);
    setShoppingList(clone.shoppingList);
    setVatRates(clone.vatRates);
    setInventories(clone.inventories);
    setStockOutflows(clone.stockOutflows);
    setSecurityCode(clone.securityCode);
    setCompletedOrders(clone.completedOrders);
    setHeldOrders(clone.heldOrders);
    setCurrentOrderNumber(clone.currentOrderNumber);
    setCurrentItems(clone.currentItems);
    setDiscountPercent(clone.discountPercent);
    setAppliedDiscount(clone.appliedDiscount);
    setDiscounts(clone.discounts);
    setTicketConfig(clone.ticketConfig);
    setPrinters(clone.printers);
    setSellers(clone.sellers);
    setActiveSeller(clone.activeSeller);
    setParkAttendance(clone.parkAttendance);
    setSeasonPasses(clone.seasonPasses);
    setRecentBilletwebScans(clone.recentBilletwebScans);
  };

  // Subscribe to structured Firestore errors for clear diagnostic feedback
  useEffect(() => {
    return subscribeToFirestoreErrors((errInfo) => {
      if (isTestModeRef.current) return;
      if (errInfo) {
        setSyncError(getHumanReadableFirestoreError(errInfo.error));
        setSyncStatus('offline');
      } else {
        setSyncError(null);
      }
    });
  }, []);

  // Real-time synchronization with Firestore (paused completely while Test Mode is active)
  useEffect(() => {
    if (isTestMode) {
      return;
    }

    let isMounted = true;
    const unsubs: Array<() => void> = [];

    const markOfflineWithError = (err?: unknown) => {
      if (!isMounted) return;
      setSyncStatus('offline');
      if (err) {
        const raw = err instanceof Error ? err.message : String(err);
        setSyncError(getHumanReadableFirestoreError(raw));
      }
    };

    const markConnected = () => {
      if (!isMounted) return;
      setSyncStatus('connected');
      setSyncError(null);
      setLastSyncTime(new Date());
    };

    const startCloudSync = async () => {
      setSyncStatus('syncing');

      const conn = await testFirestoreConnection(true);
      if (!isMounted) return;

      if (!conn.ok) {
        setSyncStatus('offline');
        setSyncError(conn.errorMessage || 'Connexion Cloud Firestore indisponible.');
      } else {
        // Upload local customizations first for any cloud collection/doc that is currently empty
        try {
          await syncLocalStateToCloudIfEmpty(buildLocalSnapshot());
          markConnected();
        } catch (seedErr) {
          console.warn('Initial cloud bootstrap warning:', seedErr);
          markOfflineWithError(seedErr);
        }
      }

      if (!isMounted) return;

      // 1. Subscribe to Orders in Cloud
      unsubs.push(
        subscribeToOrders(
          (cloudOrders) => {
            if (!isMounted) return;

            if (initialOrdersLoadedRef.current && cloudOrders.length > lastOrdersCountRef.current) {
              const newest = cloudOrders[0];
              if (newest) {
                setLiveAlert({
                  title: `Nouvelle vente reçue (Ticket #${newest.orderNumber}) !`,
                  message: `${newest.total.toFixed(2).replace('.', ',')} € encaissés en direct (${newest.paymentMethod.toUpperCase()})`,
                  orderId: newest.id,
                });
                setTimeout(() => {
                  setLiveAlert(null);
                }, 6000);
              }
            }

            initialOrdersLoadedRef.current = true;
            lastOrdersCountRef.current = cloudOrders.length;

            setCompletedOrders(cloudOrders);
            markConnected();
          },
          markOfflineWithError
        )
      );

      // 2. Subscribe to Products in Cloud
      unsubs.push(
        subscribeToProducts(
          (cloudProducts) => {
            if (!isMounted) return;
            if (cloudProducts && cloudProducts.length > 0) {
              setProducts(enrichLegacyDefaultFormulas(cloudProducts));
            }
            markConnected();
          },
          markOfflineWithError
        )
      );

      // 3. Subscribe to Categories in Cloud
      unsubs.push(
        subscribeToCategories(
          (cloudCategories) => {
            if (!isMounted) return;
            if (cloudCategories && cloudCategories.length > 0) {
              setCategories(cloudCategories);
            }
          },
          markOfflineWithError
        )
      );

      // 4. Subscribe to Option Groups in Cloud
      unsubs.push(
        subscribeToOptionGroups(
          (cloudGroups) => {
            if (!isMounted) return;
            if (cloudGroups && cloudGroups.length > 0) {
              setOptionGroups(cloudGroups);
            }
          },
          markOfflineWithError
        )
      );

      // 5. Subscribe to Suppliers
      unsubs.push(
        subscribeToSuppliers(
          (cloudSuppliers) => {
            if (!isMounted) return;
            setSuppliers(cloudSuppliers);
          },
          markOfflineWithError
        )
      );

      // 6. Subscribe to Deliveries
      unsubs.push(
        subscribeToDeliveries(
          (cloudDeliveries) => {
            if (!isMounted) return;
            setDeliveries(cloudDeliveries);
          },
          markOfflineWithError
        )
      );

      // 7. Subscribe to Shopping List
      unsubs.push(
        subscribeToShoppingList(
          (cloudShopping) => {
            if (!isMounted) return;
            setShoppingList(cloudShopping);
          },
          markOfflineWithError
        )
      );

      // 8. Subscribe to Inventories
      unsubs.push(
        subscribeToInventories(
          (cloudInventories) => {
            if (!isMounted) return;
            setInventories(cloudInventories);
          },
          markOfflineWithError
        )
      );

      // 9. Subscribe to Stock Outflows
      unsubs.push(
        subscribeToStockOutflows(
          (cloudOutflows) => {
            if (!isMounted) return;
            setStockOutflows(cloudOutflows);
          },
          markOfflineWithError
        )
      );

      // 10. Subscribe to VAT Rates
      unsubs.push(
        subscribeToVatRates(
          (cloudVat) => {
            if (!isMounted) return;
            if (cloudVat && cloudVat.length > 0) {
              setVatRates(cloudVat);
            }
          },
          markOfflineWithError
        )
      );

      // 11. Subscribe to Park Attendance live counter
      unsubs.push(
        subscribeToParkAttendance(
          (cloudAttendance) => {
            if (!isMounted || !cloudAttendance) return;
            setParkAttendance(cloudAttendance);
          },
          markOfflineWithError
        )
      );

      // 12. Subscribe to Ticket, Invoice & Billetweb customization config
      unsubs.push(
        subscribeToTicketConfig(
          (cloudConfig) => {
            if (!isMounted || !cloudConfig) return;
            const merged = {
              ...DEFAULT_TICKET_CONFIG,
              ...cloudConfig,
              billetwebScheduleByDate: cloudConfig.billetwebScheduleByDate || {},
              seasonPassEndDatesByYear: cloudConfig.seasonPassEndDatesByYear,
            };
            const { config: normalized, migrated } = normalizeLegacyParkDefaults(merged);
            setTicketConfig((prev) => ({
              ...prev,
              ...normalized,
            }));
            if (migrated) {
              saveTicketConfigToFirestore(normalized).catch(console.error);
            }
          },
          markOfflineWithError
        )
      );

      // 13. Subscribe to POS Global Config (payment methods, discounts, printers, PIN)
      unsubs.push(
        subscribeToPosConfig(
          (cloudPosConfig) => {
            if (!isMounted || !cloudPosConfig) return;
            if (Array.isArray(cloudPosConfig.paymentMethods) && cloudPosConfig.paymentMethods.length > 0) {
              setPaymentMethods(cloudPosConfig.paymentMethods);
            }
            if (Array.isArray(cloudPosConfig.discounts)) {
              setDiscounts(cloudPosConfig.discounts);
            }
            if (Array.isArray(cloudPosConfig.printers) && cloudPosConfig.printers.length > 0) {
              setPrinters(cloudPosConfig.printers);
            }
            if (typeof cloudPosConfig.securityCode === 'string' && cloudPosConfig.securityCode.length >= 4) {
              setSecurityCode(cloudPosConfig.securityCode);
            }
            if (Array.isArray(cloudPosConfig.sellers)) {
              setSellers(cloudPosConfig.sellers);
            }
          },
          markOfflineWithError
        )
      );
      // 14. Subscribe to Season Passes ("Pass Saison")
      unsubs.push(
        subscribeToSeasonPasses(
          (cloudPasses) => {
            if (!isMounted) return;
            setSeasonPasses(cloudPasses);
          },
          markOfflineWithError
        )
      );
    };

    startCloudSync();

    return () => {
      isMounted = false;
      unsubs.forEach((u) => u());
    };
  }, [syncRefreshKey, isTestMode]);

  // Sync to LocalStorage as offline backup (strictly disabled in Test Mode)
  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_categories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_option_groups', JSON.stringify(optionGroups));
  }, [optionGroups]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_payment_methods', JSON.stringify(paymentMethods));
  }, [paymentMethods]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_completed_orders', JSON.stringify(completedOrders));
  }, [completedOrders]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_suppliers', JSON.stringify(suppliers));
  }, [suppliers]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_deliveries', JSON.stringify(deliveries));
  }, [deliveries]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_shopping_list', JSON.stringify(shoppingList));
  }, [shoppingList]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_discounts', JSON.stringify(discounts));
  }, [discounts]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_ticket_config', JSON.stringify(ticketConfig));
  }, [ticketConfig]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_printers', JSON.stringify(printers));
  }, [printers]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_park_attendance', JSON.stringify(parkAttendance));
  }, [parkAttendance]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_sellers', JSON.stringify(sellers));
  }, [sellers]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_active_seller', activeSeller);
  }, [activeSeller]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_security_code', securityCode);
  }, [securityCode]);

  useEffect(() => {
    if (isTestModeRef.current) return;
    localStorage.setItem('pos_season_passes', JSON.stringify(seasonPasses));
  }, [seasonPasses]);

  const persistPosConfigToCloud = (overrides?: Partial<{
    paymentMethods: PaymentMethodConfig[];
    discounts: PredefinedDiscount[];
    printers: PrinterDeviceConfig[];
    securityCode: string;
    sellers: string[];
  }>) => {
    savePosConfigToFirestore({
      paymentMethods: overrides?.paymentMethods ?? paymentMethods,
      discounts: overrides?.discounts ?? discounts,
      printers: overrides?.printers ?? printers,
      securityCode: overrides?.securityCode ?? securityCode,
      sellers: overrides?.sellers ?? sellers,
      updatedAt: new Date().toISOString(),
    }).catch(console.error);
  };

  const handleUpdateSellers = (nextSellers: string[]) => {
    const cleaned = Array.from(new Set(nextSellers.map((s) => s.trim()).filter(Boolean)));
    setSellers(cleaned);
    persistPosConfigToCloud({ sellers: cleaned });
    if (activeSeller && !cleaned.includes(activeSeller)) {
      setActiveSeller(cleaned[0] || '');
    }
  };

  const handleAddSellerQuick = (sellerName: string) => {
    const trimmed = sellerName.trim();
    if (!trimmed) return;
    setSellers((prev) => {
      const existing = prev.find((s) => s.toLowerCase() === trimmed.toLowerCase());
      const next = existing ? prev : [...prev, trimmed];
      persistPosConfigToCloud({ sellers: next });
      setActiveSeller(existing || trimmed);
      return next;
    });
  };

  const handleSaveTicketConfig = (nextConfig: TicketCustomizationConfig) => {
    const merged = { ...DEFAULT_TICKET_CONFIG, ...nextConfig };
    setTicketConfig(merged);
    saveTicketConfigToFirestore(merged).catch(console.error);
  };

  const handleUpdatePrinter = (printerId: string, updates: Partial<PrinterDeviceConfig>) => {
    setPrinters(prev => {
      const next = prev.map(p => p.id === printerId ? { ...p, ...updates } : p);
      persistPosConfigToCloud({ printers: next });
      return next;
    });
  };

  const handleSavePrinters = (nextPrinters: PrinterDeviceConfig[]) => {
    setPrinters(nextPrinters);
    persistPosConfigToCloud({ printers: nextPrinters });
  };

  const showToastNotice = (
    title: string,
    message: string,
    orderId: string = '',
    options?: {
      variant?: 'success' | 'warning';
      durationMs?: number;
      unvalidateTicket?: BilletwebScannedTicket;
    }
  ) => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setLiveAlert({
      title,
      message,
      orderId,
      variant: options?.variant || 'success',
      unvalidateTicket: options?.unvalidateTicket,
    });
    toastTimeoutRef.current = window.setTimeout(() => {
      setLiveAlert(null);
      toastTimeoutRef.current = null;
    }, options?.durationMs ?? 5500);
  };

  const playScannerBeep = (isOk: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isOk ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(isOk ? 880 : 220, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (isOk ? 0.12 : 0.28));
    } catch {
      // ignore audio context restriction
    }
  };

  // Enter / Reset / Exit Isolated Test & Training Sandbox Mode
  const enterTestMode = () => {
    if (isTestModeRef.current) return;
    productionSnapshotRef.current = captureCurrentProductionSnapshot();
    setFirebaseSyncTestMode(true);
    isTestModeRef.current = true;
    setIsTestMode(true);
    showToastNotice(
      'Mode Test / Formation activé',
      'Toutes les ventes, entrées Pass Saison et modifications sont isolées : vos vraies valeurs restent intactes.',
      '',
      { variant: 'success', durationMs: 6500 }
    );
  };

  const resetTestSandbox = () => {
    if (!isTestModeRef.current || !productionSnapshotRef.current) return;
    applyProductionSnapshot(productionSnapshotRef.current);
    showToastNotice(
      'Démo réinitialisée',
      'Le bac à sable de formation a été remis à son état initial.',
      '',
      { variant: 'success', durationMs: 4500 }
    );
  };

  const exitTestMode = () => {
    if (!isTestModeRef.current) return;
    setFirebaseSyncTestMode(false);
    isTestModeRef.current = false;
    setIsTestMode(false);
    if (productionSnapshotRef.current) {
      applyProductionSnapshot(productionSnapshotRef.current);
      productionSnapshotRef.current = null;
    }
    setSyncRefreshKey((k) => k + 1);
    showToastNotice(
      'Mode Test désactivé — Vraies valeurs restaurées',
      'La synchronisation Cloud Firebase et vos données réelles sont de nouveau actives.',
      '',
      { variant: 'success', durationMs: 6000 }
    );
  };

  const handleToggleTestModeFromAdmin = () => {
    if (isTestModeRef.current) {
      exitTestMode();
    } else {
      enterTestMode();
    }
  };

  const handleRequestToggleTestModeFromPos = () => {
    if (isTestModeRef.current) {
      exitTestMode();
    } else {
      setPinModalPurpose('test_mode');
    }
  };

  // Season Pass CRUD & Venue Logging ("Pass Saison")
  const handleSaveSeasonPass = (pass: SeasonPass) => {
    setSeasonPasses((prev) => {
      const exists = prev.some((p) => p.id === pass.id);
      return exists ? prev.map((p) => (p.id === pass.id ? pass : p)) : [pass, ...prev];
    });
    saveSeasonPassToFirestore(pass).catch(console.error);
  };

  const handleCreateSeasonPassFromPos = (newPass: SeasonPass, tariffToAddToCart?: Product) => {
    handleSaveSeasonPass(newPass);
    const holderLabel = `${newPass.lastName.toUpperCase()} ${newPass.firstName}`.trim();
    const seasonEndStr = formatPassValidityDate(
      resolveSeasonPassValidUntil(newPass, ticketConfig)
    );
    if (tariffToAddToCart) {
      setActiveModule('billetterie');
      setCurrentItems((prev) => [
        ...prev,
        {
          product: tariffToAddToCart,
          quantity: 1,
          notes: `Pass Saison ${newPass.passNumber} — ${holderLabel}`,
          seasonPassId: newPass.id,
          seasonPassNumber: newPass.passNumber,
          seasonPassHolderName: holderLabel,
        },
      ]);
      showToastNotice(
        `Pass Saison ${newPass.passNumber} créé + ajouté au panier`,
        `${holderLabel} · Tarif « ${tariffToAddToCart.name} » prêt à être encaissé (sans impression obligatoire).`
      );
    } else {
      showToastNotice(
        `Pass Saison ${newPass.passNumber} créé`,
        `${holderLabel} · Valable pour la saison jusqu'au ${seasonEndStr}.`
      );
    }
  };

  const handleSendPassTariffToPosFromAdmin = (pass: SeasonPass, tariff: Product) => {
    handleSaveSeasonPass(pass);
    const holderLabel = `${pass.lastName.toUpperCase()} ${pass.firstName}`.trim();
    setActiveModule('billetterie');
    setCurrentItems((prev) => [
      ...prev,
      {
        product: tariff,
        quantity: 1,
        notes: `Pass Saison ${pass.passNumber} — ${holderLabel}`,
        seasonPassId: pass.id,
        seasonPassNumber: pass.passNumber,
        seasonPassHolderName: holderLabel,
      },
    ]);
    setCurrentMode('pos');
    showToastNotice(
      `Pass Saison ${pass.passNumber} prêt à encaisser`,
      `${holderLabel} · Tarif « ${tariff.name} » ajouté au panier Caisse (sans impression forcée).`
    );
  };

  const handleDeleteSeasonPass = (passId: string) => {
    setSeasonPasses((prev) => prev.filter((p) => p.id !== passId));
    deleteSeasonPassFromFirestore(passId).catch(console.error);
  };

  const recordSeasonPassVisitAndOrder = (
    targetPass: SeasonPass
  ): { updatedPass: SeasonPass; order: CompletedOrder } => {
    const nowIso = new Date().toISOString();
    const nextOrderNum =
      Math.max(...completedOrders.map((o) => o.orderNumber || 0), currentOrderNumber - 1, 100) + 1;
    const orderId = `ord-sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const visitId = `vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const holderFullName = `${targetPass.lastName.toUpperCase()} ${targetPass.firstName}`.trim();

    const newVisit: SeasonPassVisit = {
      id: visitId,
      timestamp: nowIso,
      sellerName: activeSeller.trim() || undefined,
      orderId,
    };

    const updatedPass: SeasonPass = {
      ...targetPass,
      visits: [newVisit, ...(targetPass.visits || [])],
    };

    setSeasonPasses((prev) =>
      prev.map((p) => (p.id === updatedPass.id ? updatedPass : p))
    );
    saveSeasonPassToFirestore(updatedPass).catch(console.error);

    const entranceOrder: CompletedOrder = {
      id: orderId,
      orderNumber: nextOrderNum,
      timestamp: nowIso,
      module: 'billetterie',
      paymentMethod: 'pass_saison',
      splitPayments: [{ method: 'pass_saison', amount: 0 }],
      total: 0,
      amountTendered: 0,
      changeGiven: 0,
      sellerName: activeSeller.trim() || undefined,
      hasSavory: false,
      isRefunded: false,
      notes: `Entrée Pass Saison ${targetPass.passNumber} — ${holderFullName}`,
      items: [
        {
          product: {
            id: 'entree-pass-saison',
            name: 'Entrée Pass Saison',
            categoryId: 'abonnements',
            module: 'billetterie',
            price: 0,
            vatRate: 0,
            isAvailable: true,
            trackStock: false,
            optionGroupIds: [],
            visitorsPerUnit: 1,
          },
          quantity: 1,
          seasonPassId: targetPass.id,
          seasonPassNumber: targetPass.passNumber,
          seasonPassHolderName: holderFullName,
        },
      ],
    };

    setCompletedOrders((prev) => [entranceOrder, ...prev.filter((o) => o.id !== entranceOrder.id)]);
    saveOrderToFirestore(entranceOrder).catch(console.error);

    return { updatedPass, order: entranceOrder };
  };

  const handleRecordSeasonPassEntryManual = (pass: SeasonPass) => {
    const latestPass = seasonPasses.find((p) => p.id === pass.id) || pass;
    const effective = getEffectiveSeasonPassStatus(
      latestPass,
      ticketConfig,
      getLocalTodayKey()
    );
    const passYear = resolveSeasonPassYear(latestPass);
    const validFromStr = formatPassValidityDate(resolveSeasonPassValidFrom(latestPass));
    const seasonEndStr = formatPassValidityDate(
      resolveSeasonPassValidUntil(latestPass, ticketConfig)
    );
    if (effective !== 'active') {
      showToastNotice(
        effective === 'expired'
          ? `Saison ${passYear} terminée (${seasonEndStr})`
          : effective === 'upcoming'
          ? `Pass Saison ${passYear} à venir`
          : 'Pass Saison suspendu',
        effective === 'expired'
          ? `La date de fin de saison ${passYear} (${seasonEndStr}) est dépassée : l'entrée est bloquée.`
          : effective === 'upcoming'
          ? `Ce Pass est vendu pour la saison ${passYear} et sera valable à partir du ${validFromStr}.`
          : `Impossible d'enregistrer une entrée pour ${latestPass.passNumber} car ce pass est suspendu.`,
        '',
        { variant: 'warning' }
      );
      return;
    }
    const { updatedPass } = recordSeasonPassVisitAndOrder(latestPass);
    showToastNotice(
      `Entrée Pass Saison validée (${updatedPass.passNumber})`,
      `${updatedPass.lastName.toUpperCase()} ${updatedPass.firstName} · Venue n°${updatedPass.visits.length} ajoutée aux présents et aux analyses.`
    );
  };

  const handleForceSeasonPassEntry = (pass: SeasonPass): ScanFeedbackState => {
    const latestPass = seasonPasses.find((p) => p.id === pass.id) || pass;
    const nowTime = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const effective = getEffectiveSeasonPassStatus(
      latestPass,
      ticketConfig,
      getLocalTodayKey()
    );
    const passYear = resolveSeasonPassYear(latestPass);
    const validFromStr = formatPassValidityDate(resolveSeasonPassValidFrom(latestPass));
    const seasonEndStr = formatPassValidityDate(
      resolveSeasonPassValidUntil(latestPass, ticketConfig)
    );
    if (effective !== 'active') {
      playScannerBeep(false);
      return {
        status: 'rejected_rule',
        message:
          effective === 'expired'
            ? `Scan arrêté : la date de fin de saison ${passYear} (${seasonEndStr}) est dépassée pour le Pass ${latestPass.passNumber}.`
            : effective === 'upcoming'
            ? `Pass Saison ${passYear} (${latestPass.passNumber}) non encore actif — valable à partir du ${validFromStr}.`
            : `Pass Saison ${latestPass.passNumber} suspendu — entrée refusée.`,
        seasonPass: latestPass,
        scannedAt: nowTime,
      };
    }
    const { updatedPass } = recordSeasonPassVisitAndOrder(latestPass);
    playScannerBeep(true);
    const okFeedback: ScanFeedbackState = {
      status: 'valid',
      message: `Nouvelle venue Pass Saison enregistrée pour ${updatedPass.lastName.toUpperCase()} ${updatedPass.firstName} (${updatedPass.visits.length} venue(s) au total).`,
      seasonPass: updatedPass,
      scannedAt: nowTime,
    };
    setRecentBilletwebScans((prev) => [okFeedback, ...prev].slice(0, 15));
    return okFeedback;
  };

  const handleRemoveSeasonPassVisit = (passId: string, visitId: string) => {
    const targetPass = seasonPasses.find((p) => p.id === passId);
    if (!targetPass) return;
    const targetVisit = (targetPass.visits || []).find((v) => v.id === visitId);
    const updatedPass: SeasonPass = {
      ...targetPass,
      visits: (targetPass.visits || []).filter((v) => v.id !== visitId),
    };
    setSeasonPasses((prev) => prev.map((p) => (p.id === passId ? updatedPass : p)));
    saveSeasonPassToFirestore(updatedPass).catch(console.error);

    if (targetVisit?.orderId) {
      setCompletedOrders((prev) => prev.filter((o) => o.id !== targetVisit.orderId));
      deleteOrderFromFirestore(targetVisit.orderId).catch(console.error);
    }
  };

  // Un-validate ("Dévalider") an already-scanned Billetweb ticket so it becomes valid again on Billetweb
  const handleUnvalidateBilletwebTicket = async (
    ticket: BilletwebScannedTicket
  ): Promise<boolean> => {
    if (isTestModeRef.current) {
      setCurrentItems((prev) =>
        prev.filter(
          (it) =>
            !(
              (ticket.id && it.billetwebAttendeeId === ticket.id) ||
              (ticket.barcode &&
                it.billetwebBarcode &&
                it.billetwebBarcode.toLowerCase() === ticket.barcode.toLowerCase())
            )
        )
      );
      setRecentBilletwebScans((prev) =>
        prev.map((scan) =>
          scan.ticket &&
          ((ticket.id && scan.ticket.id === ticket.id) ||
            (ticket.barcode && scan.ticket.barcode.toLowerCase() === ticket.barcode.toLowerCase()))
            ? {
                ...scan,
                status: 'unvalidated',
                message: `[Mode Test] Dévalidation simulée pour le billet #${ticket.barcode}`,
                ticket: { ...scan.ticket, used: false, usedDate: undefined },
              }
            : scan
        )
      );
      showToastNotice(
        `[Mode Test] Dévalidation simulée (#${ticket.barcode})`,
        'Aucune modification envoyée vers votre compte Billetweb réel.'
      );
      return true;
    }

    try {
      const resp = await fetch('/api/billetweb/unvalidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: ticket.eventId,
          attendeeId: ticket.id,
          barcode: ticket.barcode,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };

      if (!resp.ok || !data.ok) {
        showToastNotice(
          'Échec de la dévalidation Billetweb',
          data.error || 'Impossible de dévalider ce billet sur Billetweb.',
          '',
          { variant: 'warning', durationMs: 7000 }
        );
        return false;
      }

      // Remove from active POS cart if currently sitting in the cart
      setCurrentItems(prev =>
        prev.filter(
          it =>
            !(
              (ticket.id && it.billetwebAttendeeId === ticket.id) ||
              (ticket.barcode &&
                it.billetwebBarcode &&
                it.billetwebBarcode.toLowerCase() === ticket.barcode.toLowerCase())
            )
        )
      );

      // Update session scan history status
      setRecentBilletwebScans(prev =>
        prev.map(scan => {
          if (
            scan.ticket &&
            ((ticket.id && scan.ticket.id === ticket.id) ||
              (ticket.barcode &&
                scan.ticket.barcode.toLowerCase() === ticket.barcode.toLowerCase()))
          ) {
            return {
              ...scan,
              status: 'unvalidated',
              message: `Billet #${ticket.barcode} dévalidé — de nouveau valide sur Billetweb`,
              ticket: {
                ...scan.ticket,
                used: false,
                usedDate: undefined,
                lane: undefined,
              },
            };
          }
          return scan;
        })
      );

      showToastNotice(
        `🔓 Billet #${ticket.barcode} dévalidé sur Billetweb`,
        `${ticket.ticketName} (${ticket.buyerName}) a été remis en « Valide / Non composté ».`,
        '',
        { variant: 'success', durationMs: 6500 }
      );
      return true;
    } catch {
      showToastNotice(
        'Erreur réseau Billetweb',
        'Impossible de contacter le serveur pour dévalider ce billet.',
        '',
        { variant: 'warning', durationMs: 7000 }
      );
      return false;
    }
  };

  // Barcode / QR Scan -> 1) Check Season Pass ("Pass Saison") first -> 2) Verify / Validate Billetweb
  const handleScanBilletwebBarcode = async (rawCode: string): Promise<ScanFeedbackState> => {
    const trimmed = rawCode.trim();
    const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    if (!trimmed) {
      return {
        status: 'error',
        message: 'Code-barres vide.',
        scannedAt: nowTime,
      };
    }

    // 1. Check if scanned QR code matches an issued Season Pass ("PARC_PASS:PS-YYYY-XXXX" or "PS-YYYY-XXXX")
    const matchedSeasonPass = findMatchingSeasonPass(trimmed, seasonPasses);
    if (matchedSeasonPass) {
      const holderName = `${matchedSeasonPass.lastName.toUpperCase()} ${matchedSeasonPass.firstName}`.trim();
      const todayKey = getLocalTodayKey();
      const effectiveStatus = getEffectiveSeasonPassStatus(
        matchedSeasonPass,
        ticketConfig,
        todayKey
      );
      const resolvedUntil = resolveSeasonPassValidUntil(matchedSeasonPass, ticketConfig);

      if (effectiveStatus === 'suspended') {
        playScannerBeep(false);
        const suspendedFeedback: ScanFeedbackState = {
          status: 'rejected_rule',
          message: `Pass Saison ${matchedSeasonPass.passNumber} (${holderName}) suspendu — entrée refusée.`,
          seasonPass: matchedSeasonPass,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans((prev) => [suspendedFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice('Pass Saison suspendu', suspendedFeedback.message, '', {
            variant: 'warning',
          });
        }
        return suspendedFeedback;
      }

      if (effectiveStatus === 'upcoming') {
        playScannerBeep(false);
        const passYear = resolveSeasonPassYear(matchedSeasonPass);
        const validFromStr = formatPassValidityDate(
          resolveSeasonPassValidFrom(matchedSeasonPass)
        );
        const upcomingFeedback: ScanFeedbackState = {
          status: 'rejected_rule',
          message: `Scan refusé — Ce Pass est valable pour la Saison ${passYear} à partir du ${validFromStr} (${holderName}, ${matchedSeasonPass.passNumber}).`,
          seasonPass: matchedSeasonPass,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans((prev) => [upcomingFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice(
            `Pass Saison ${passYear} (à venir)`,
            upcomingFeedback.message,
            '',
            { variant: 'warning' }
          );
        }
        return upcomingFeedback;
      }

      if (effectiveStatus === 'expired') {
        playScannerBeep(false);
        const passYear = resolveSeasonPassYear(matchedSeasonPass);
        const expiredFeedback: ScanFeedbackState = {
          status: 'rejected_rule',
          message: `Scan refusé — Fin de saison ${passYear} atteinte le ${formatPassValidityDate(
            resolvedUntil
          )} pour le Pass Saison ${matchedSeasonPass.passNumber} (${holderName}).`,
          seasonPass: matchedSeasonPass,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans((prev) => [expiredFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice(
            `Saison ${passYear} terminée — Scan arrêté`,
            expiredFeedback.message,
            '',
            { variant: 'warning' }
          );
        }
        return expiredFeedback;
      }

      // Guard against sub-4s camera bounce right after validating the same pass
      const nowMs = Date.now();
      if (
        lastSeasonPassScanGuardRef.current.passId === matchedSeasonPass.id &&
        nowMs - lastSeasonPassScanGuardRef.current.time < 4000
      ) {
        return {
          status: 'valid',
          message: `Entrée Pass Saison déjà prise en compte à l'instant pour ${holderName} (${matchedSeasonPass.visits?.length || 1} venue(s)).`,
          seasonPass: matchedSeasonPass,
          scannedAt: nowTime,
        };
      }

      const existingTodayVisit = (matchedSeasonPass.visits || []).find((v) => {
        const d = new Date(v.timestamp);
        const vKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate()
        ).padStart(2, '0')}`;
        return vKey === todayKey;
      });

      if (existingTodayVisit) {
        playScannerBeep(false);
        const visitTimeStr = new Date(existingTodayVisit.timestamp).toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const alreadyTodayFeedback: ScanFeedbackState = {
          status: 'already_used',
          message: `Pass Saison ${matchedSeasonPass.passNumber} (${holderName}) déjà scanné aujourd'hui à ${visitTimeStr} · Cumul : ${
            matchedSeasonPass.visits?.length || 1
          } venue(s).`,
          seasonPass: matchedSeasonPass,
          allowForceSeasonPassEntry: true,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans((prev) => [alreadyTodayFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice(
            `Pass Saison déjà scanné aujourd'hui (${visitTimeStr})`,
            `${holderName} (${matchedSeasonPass.passNumber}) · Ouvrez la Scanette si vous souhaitez forcer une 2e venue.`,
            '',
            { variant: 'warning', durationMs: 8000 }
          );
        }
        return alreadyTodayFeedback;
      }

      lastSeasonPassScanGuardRef.current = { passId: matchedSeasonPass.id, time: nowMs };
      const { updatedPass } = recordSeasonPassVisitAndOrder(matchedSeasonPass);
      playScannerBeep(true);

      const passValidFeedback: ScanFeedbackState = {
        status: 'valid',
        message: `Entrée Pass Saison validée — ${holderName} (${updatedPass.passNumber}) · Venue n°${updatedPass.visits.length} enregistrée dans les analyses !`,
        seasonPass: updatedPass,
        scannedAt: nowTime,
      };
      setRecentBilletwebScans((prev) => [passValidFeedback, ...prev].slice(0, 15));

      if (!isBilletwebScannerOpen) {
        showToastNotice(
          `✅ Pass Saison validé : ${holderName}`,
          `Carte ${updatedPass.passNumber} · Venue n°${updatedPass.visits.length} ajoutée aux présents du parc et aux analyses.`,
          '',
          { variant: 'success', durationMs: 7500 }
        );
      }
      return passValidFeedback;
    }

    if (isSeasonPassCodeCandidate(trimmed)) {
      playScannerBeep(false);
      const unknownPassFeedback: ScanFeedbackState = {
        status: 'not_found',
        message: `Aucun Pass Saison enregistré ne correspond au code « ${trimmed} ».`,
        scannedAt: nowTime,
      };
      setRecentBilletwebScans((prev) => [unknownPassFeedback, ...prev].slice(0, 15));
      if (!isBilletwebScannerOpen) {
        showToastNotice('Pass Saison introuvable', unknownPassFeedback.message, '', {
          variant: 'warning',
        });
      }
      return unknownPassFeedback;
    }

    // Check if this barcode is already sitting in the active cart WITHOUT having been validated yet
    const existingCartItem = currentItems.find(
      it => it.billetwebBarcode && it.billetwebBarcode.toLowerCase() === trimmed.toLowerCase()
    );
    if (existingCartItem && !existingCartItem.billetwebValidated) {
      playScannerBeep(false);
      const dupFeedback: ScanFeedbackState = {
        status: 'already_used',
        message: `Le billet #${trimmed} est déjà dans votre panier en cours (en attente d'encaissement).`,
        scannedAt: nowTime,
      };
      setRecentBilletwebScans(prev => [dupFeedback, ...prev].slice(0, 15));
      if (!isBilletwebScannerOpen) {
        showToastNotice('Billet déjà dans le panier', dupFeedback.message, '', {
          variant: 'warning',
        });
      }
      return dupFeedback;
    }

    try {
      const validateOnScan =
        !isTestModeRef.current &&
        !existingCartItem &&
        (ticketConfig.billetwebValidationTiming || 'on_scan') === 'on_scan';
      const activeTodayRule = resolveBilletwebRuleForDate(ticketConfig);
      const resp = await fetch('/api/billetweb/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          barcode: trimmed,
          autoValidate: validateOnScan,
          restrictionMode: activeTodayRule.restrictionMode,
          acceptedEventIds: activeTodayRule.acceptedEventIds,
          acceptedTicketKeys: activeTodayRule.acceptedTicketKeys,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        found?: boolean;
        rejectedByRule?: boolean;
        alreadyUsed?: boolean;
        validatedNow?: boolean;
        ticket?: BilletwebScannedTicket;
        error?: string;
      };

      if (!resp.ok || !data.found || !data.ticket) {
        playScannerBeep(false);
        const statusType = resp.status === 404 ? 'not_found' : 'error';
        const errFeedback: ScanFeedbackState = {
          status: statusType,
          message: data.error || `Aucun billet trouvé pour « ${trimmed} ».`,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans(prev => [errFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice('Scan Billetweb refusé', errFeedback.message, '', {
            variant: 'warning',
          });
        }
        return errFeedback;
      }

      const ticket = data.ticket;

      if (data.rejectedByRule) {
        playScannerBeep(false);
        const rejectedFeedback: ScanFeedbackState = {
          status: 'rejected_rule',
          message:
            data.error ||
            `Billet refusé aujourd'hui : « ${ticket.ticketName} » (${ticket.eventName}) n'est pas autorisé dans les paramètres Billetterie du jour.`,
          ticket,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans(prev => [rejectedFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice(
            'Billet non accepté aujourd’hui (Hors saison / Événement)',
            `${ticket.ticketName} (${ticket.eventName || 'Billetweb'}) — non composté.`,
            '',
            { variant: 'warning', durationMs: 9000 }
          );
        }
        return rejectedFeedback;
      }

      if (data.alreadyUsed || existingCartItem) {
        playScannerBeep(false);
        const formattedCheckin = formatBilletwebCheckinDate(ticket.usedDate);
        const usedFeedback: ScanFeedbackState = {
          status: 'already_used',
          message: formattedCheckin
            ? `Ce billet (${ticket.ticketName}) a DÉJÀ été contrôlé le ${formattedCheckin} !`
            : `Ce billet (${ticket.ticketName}) a DÉJÀ été scanné / validé sur Billetweb !`,
          ticket,
          scannedAt: nowTime,
        };
        setRecentBilletwebScans(prev => [usedFeedback, ...prev].slice(0, 15));
        if (!isBilletwebScannerOpen) {
          showToastNotice(
            '⚠️ Billet déjà contrôlé !',
            `${ticket.ticketName} — ${ticket.buyerName} · Contrôlé le ${
              formattedCheckin || 'date non transmise'
            }`,
            '',
            {
              variant: 'warning',
              durationMs: 12000,
              unvalidateTicket: ticket,
            }
          );
        }
        return usedFeedback;
      }

      // Valid Billetweb ticket! Match with catalog Billetterie product or build dedicated product
      playScannerBeep(true);
      const normalizedTitle = ticket.ticketName.toLowerCase();
      const matchedCatalogProduct = products.find(
        p =>
          p.module === 'billetterie' &&
          p.name.toLowerCase() === normalizedTitle
      );

      const defaultVisitors = ticketConfig.billetwebDefaultVisitorsPerTicket ?? 1;
      const inferredVisitors =
        matchedCatalogProduct?.visitorsPerUnit ??
        (normalizedTitle.includes('famille') ? 4 : defaultVisitors);

      const resolvedBilletwebTariff =
        ticket.price > 0
          ? ticket.price
          : !/gratuit|invit/i.test(ticket.ticketName)
          ? (matchedCatalogProduct?.price ?? 0)
          : 0;

      // Price in POS cart is strictly 0 € so scanned Billetweb tickets never display a price
      // or get re-charged in the cart; facial tariff is stored in `billetwebPrice` for receipts & analytics.
      const ticketProduct: Product = matchedCatalogProduct
        ? {
            ...matchedCatalogProduct,
            price: 0,
            optionGroupIds: [],
            visitorsPerUnit: inferredVisitors,
          }
        : {
            id: `bw-${ticket.eventId}-${ticket.ticketName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: `${ticket.ticketName} (Billetweb)`,
            categoryId: 'billets-entree',
            module: 'billetterie',
            price: 0,
            vatRate: 5.5,
            isAvailable: true,
            trackStock: false,
            optionGroupIds: [],
            visitorsPerUnit: inferredVisitors,
          };

      const orderItem: OrderItem = {
        product: ticketProduct,
        quantity: 1,
        notes: ticket.buyerName ? `Client : ${ticket.buyerName}` : undefined,
        billetwebAttendeeId: ticket.id,
        billetwebEventId: ticket.eventId,
        billetwebBarcode: ticket.barcode || trimmed,
        billetwebBuyerName: ticket.buyerName,
        billetwebValidated: Boolean(data.validatedNow),
        billetwebPrice: resolvedBilletwebTariff,
      };

      setActiveModule('billetterie');
      setCurrentItems(prev => [...prev, orderItem]);

      const okFeedback: ScanFeedbackState = {
        status: 'valid',
        message: data.validatedNow
          ? `Billet ajouté au panier et marqué VALIDÉ dans Billetweb (${inferredVisitors} pers.)`
          : `Billet ajouté au panier — sera validé dans Billetweb à l'encaissement (${inferredVisitors} pers.)`,
        ticket,
        scannedAt: nowTime,
      };
      setRecentBilletwebScans(prev => [okFeedback, ...prev].slice(0, 15));

      if (!isBilletwebScannerOpen) {
        showToastNotice(
          data.validatedNow
            ? `✅ Billet composté sur Billetweb : ${ticket.ticketName}`
            : `🎟️ Billet ajouté au panier : ${ticket.ticketName}`,
          data.validatedNow
            ? `${ticket.buyerName} (#${ticket.barcode}) ajouté au panier et validé sur Billetweb.`
            : `${ticket.buyerName} (#${ticket.barcode}) sera validé sur Billetweb à l'encaissement.`,
          '',
          {
            variant: 'success',
            durationMs: 8000,
            unvalidateTicket: data.validatedNow ? ticket : undefined,
          }
        );
      }
      return okFeedback;
    } catch {
      playScannerBeep(false);
      const netErr: ScanFeedbackState = {
        status: 'error',
        message: 'Impossible de contacter le serveur Billetweb.',
        scannedAt: nowTime,
      };
      setRecentBilletwebScans(prev => [netErr, ...prev].slice(0, 15));
      return netErr;
    }
  };

  // Global USB / Bluetooth Handheld Barcode Scanner ("Scanette") Listener on POS
  const scanHandlerRef = useRef(handleScanBilletwebBarcode);
  scanHandlerRef.current = handleScanBilletwebBarcode;

  useEffect(() => {
    const globalEnabled = ticketConfig.billetwebGlobalScannerListener ?? true;
    if (
      currentMode !== 'pos' ||
      isBilletwebScannerOpen ||
      isAdminPinModalOpen ||
      !globalEnabled
    ) {
      return;
    }

    let buffer = '';
    let lastKeyTime = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const now = Date.now();
      if (e.key === 'Enter') {
        if (buffer.length >= 4 && now - lastKeyTime < 150) {
          e.preventDefault();
          const scannedCode = buffer;
          buffer = '';
          scanHandlerRef.current(scannedCode);
        } else {
          buffer = '';
        }
        return;
      }

      if (e.key.length === 1) {
        if (now - lastKeyTime > 85) {
          buffer = e.key;
        } else {
          buffer += e.key;
        }
        lastKeyTime = now;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentMode,
    isBilletwebScannerOpen,
    isAdminPinModalOpen,
    ticketConfig.billetwebGlobalScannerListener,
  ]);

  const handleEditCartItem = (index: number, item: OrderItem) => {
    setEditingCartItemIndex(index);
    if (
      item.product.isFormula &&
      item.product.formulaSteps &&
      item.product.formulaSteps.length > 0
    ) {
      setSelectedProductForFormula(item.product);
    } else {
      setSelectedProductForOptions(item.product);
    }
  };

  // Step-by-step guided formula addition or edition
  const handleConfirmProductWithFormula = (
    product: Product,
    formulaSelections: SelectedFormulaChoice[],
    selectedOptions: SelectedOption[],
    notes: string
  ) => {
    const cleanedOptions = getVisibleSelectedOptions(selectedOptions);
    const cleanedNotes = notes && notes.trim() ? notes.trim() : undefined;

    if (
      editingCartItemIndex !== null &&
      editingCartItemIndex >= 0 &&
      editingCartItemIndex < currentItems.length
    ) {
      setCurrentItems((prev) => {
        const next = [...prev];
        next[editingCartItemIndex] = {
          ...next[editingCartItemIndex],
          product,
          formulaSelections: formulaSelections.length > 0 ? formulaSelections : undefined,
          selectedOptions: cleanedOptions.length > 0 ? cleanedOptions : undefined,
          notes: cleanedNotes,
        };
        return next;
      });
      setEditingCartItemIndex(null);
      setSelectedProductForFormula(null);
      return;
    }

    // Check candidate stock availability considering items already in the active cart
    for (const choice of formulaSelections) {
      const chosenProd = products.find((p) => p.id === choice.productId);
      if (chosenProd && chosenProd.trackStock && chosenProd.stock !== undefined) {
        const alreadyInCart = currentItems.reduce((sum, line) => {
          let count = line.product.id === chosenProd.id ? line.quantity : 0;
          if (line.formulaSelections) {
            count +=
              line.formulaSelections.filter((c) => c.productId === chosenProd.id).length *
              line.quantity;
          }
          return sum + count;
        }, 0);
        const countInThisFormula = formulaSelections.filter(
          (c) => c.productId === chosenProd.id
        ).length;
        if (alreadyInCart + countInThisFormula > chosenProd.stock) {
          showToastNotice(
            'Stock insuffisant dans la formule',
            `Maximum disponible pour « ${chosenProd.name} » : ${chosenProd.stock} unité(s).`,
            '',
            { variant: 'warning' }
          );
          return;
        }
      }
    }

    setCurrentItems((prev) => [
      ...prev,
      {
        product,
        quantity: 1,
        formulaSelections: formulaSelections.length > 0 ? formulaSelections : undefined,
        selectedOptions: cleanedOptions.length > 0 ? cleanedOptions : undefined,
        notes: cleanedNotes,
      },
    ]);
    setSelectedProductForFormula(null);
    setEditingCartItemIndex(null);
  };

  // Product addition without options
  const handleAddDirectProduct = (product: Product) => {
    // If tracking stock and out of stock, block
    if (product.trackStock && (product.stock === undefined || product.stock <= 0)) {
      return;
    }

    setCurrentItems(prev => {
      const existingIdx = prev.findIndex(
        i =>
          i.product.id === product.id &&
          !i.billetwebBarcode &&
          !i.notes &&
          (!i.formulaSelections || i.formulaSelections.length === 0) &&
          getVisibleSelectedOptions(i.selectedOptions).length === 0
      );
      if (existingIdx >= 0) {
        // Check if stock is sufficient
        if (product.trackStock && product.stock !== undefined) {
          const currentInTicket = prev[existingIdx].quantity;
          if (currentInTicket + 1 > product.stock) {
            showToastNotice(
              'Stock insuffisant',
              `Maximum disponible pour "${product.name}" : ${product.stock} unité(s).`
            );
            return prev;
          }
        }
        const next = [...prev];
        next[existingIdx] = { ...next[existingIdx], quantity: next[existingIdx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  // Product addition or edition with selected options and notes
  const handleConfirmProductWithOptions = (product: Product, selectedOptions: SelectedOption[], notes?: string) => {
    const cleanedOptions = getVisibleSelectedOptions(selectedOptions);
    const cleanedNotes = notes && notes.trim() ? notes.trim() : undefined;

    // If we are modifying an existing item in the ticket
    if (editingCartItemIndex !== null && editingCartItemIndex >= 0 && editingCartItemIndex < currentItems.length) {
      setCurrentItems(prev => {
        const next = [...prev];
        next[editingCartItemIndex] = {
          ...next[editingCartItemIndex],
          product,
          selectedOptions: cleanedOptions.length > 0 ? cleanedOptions : undefined,
          notes: cleanedNotes
        };
        return next;
      });
      setEditingCartItemIndex(null);
      setSelectedProductForOptions(null);
      return;
    }

    // New item addition
    if (product.trackStock && product.stock !== undefined && product.stock <= 0) {
      showToastNotice('Rupture de stock', `L'article "${product.name}" est en rupture de stock.`);
      return;
    }

    // If no option and no note was selected, merge with existing plain line if present
    if (cleanedOptions.length === 0 && !cleanedNotes) {
      setCurrentItems(prev => {
        const existingIdx = prev.findIndex(
          i =>
            i.product.id === product.id &&
            !i.billetwebBarcode &&
            !i.notes &&
            (!i.formulaSelections || i.formulaSelections.length === 0) &&
            getVisibleSelectedOptions(i.selectedOptions).length === 0
        );
        if (existingIdx >= 0) {
          if (product.trackStock && product.stock !== undefined && prev[existingIdx].quantity + 1 > product.stock) {
            showToastNotice(
              'Stock insuffisant',
              `Maximum disponible pour "${product.name}" : ${product.stock} unité(s).`
            );
            return prev;
          }
          const next = [...prev];
          next[existingIdx] = { ...next[existingIdx], quantity: next[existingIdx].quantity + 1 };
          return next;
        }
        return [...prev, { product, quantity: 1 }];
      });
      setSelectedProductForOptions(null);
      setEditingCartItemIndex(null);
      return;
    }

    setCurrentItems(prev => [
      ...prev,
      {
        product,
        quantity: 1,
        selectedOptions: cleanedOptions.length > 0 ? cleanedOptions : undefined,
        notes: cleanedNotes
      }
    ]);
    setSelectedProductForOptions(null);
    setEditingCartItemIndex(null);
  };

  const handleUpdateQuantity = (index: number, delta: number) => {
    setCurrentItems(prev => {
      const next = [...prev];
      const target = next[index];
      if (!target) return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) {
        return next.filter((_, i) => i !== index);
      }
      if (delta > 0) {
        if (target.product.trackStock && target.product.stock !== undefined && nextQty > target.product.stock) {
          showToastNotice(
            'Stock insuffisant',
            `Disponible pour "${target.product.name}" : ${target.product.stock} unité(s).`
          );
          return prev;
        }
        if (target.formulaSelections && target.formulaSelections.length > 0) {
          for (const choice of target.formulaSelections) {
            const chosenProd = products.find((p) => p.id === choice.productId);
            if (chosenProd && chosenProd.trackStock && chosenProd.stock !== undefined) {
              const totalNeeded = prev.reduce((sum, line, lineIdx) => {
                const qty = lineIdx === index ? nextQty : line.quantity;
                let count = line.product.id === chosenProd.id ? qty : 0;
                if (line.formulaSelections) {
                  count +=
                    line.formulaSelections.filter((c) => c.productId === chosenProd.id).length * qty;
                }
                return sum + count;
              }, 0);
              if (totalNeeded > chosenProd.stock) {
                showToastNotice(
                  'Stock insuffisant dans la formule',
                  `Disponible pour « ${chosenProd.name} » : ${chosenProd.stock} unité(s).`,
                  '',
                  { variant: 'warning' }
                );
                return prev;
              }
            }
          }
        }
      }
      next[index] = { ...target, quantity: nextQty };
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setCurrentItems(prev => prev.filter((_, i) => i !== index));
  };

  // Decrement or remove 1 unit of a product directly from the POS product card (-) button
  const handleDecrementProductFromGrid = (product: Product) => {
    setCurrentItems(prev => {
      // Find the last non-Billetweb line matching this product (prefer plain lines last added)
      let targetIdx = -1;
      for (let idx = prev.length - 1; idx >= 0; idx--) {
        const line = prev[idx];
        if (
          line.product.id === product.id &&
          !line.billetwebBarcode &&
          !line.billetwebAttendeeId
        ) {
          targetIdx = idx;
          break;
        }
      }
      if (targetIdx < 0) return prev;

      const targetLine = prev[targetIdx];
      if (targetLine.quantity <= 1) {
        return prev.filter((_, i) => i !== targetIdx);
      }
      const next = [...prev];
      next[targetIdx] = { ...targetLine, quantity: targetLine.quantity - 1 };
      return next;
    });
  };

  const handleClearOrder = () => {
    if (currentItems.length === 0) return;
    if (window.confirm('Voulez-vous réinitialiser le ticket en cours ?')) {
      setCurrentItems([]);
      setDiscountPercent(0);
    }
  };

  // Hold current order
  const handleHoldOrder = () => {
    if (currentItems.length === 0) return;

    const newHeld: HeldOrder = {
      id: `held-${Date.now()}`,
      orderNumber: currentOrderNumber,
      items: [...currentItems],
      discountPercent,
      discountAmount: discountAmount || undefined,
      discountName: appliedDiscount?.name || undefined,
      sellerName: activeSeller.trim() || undefined,
      timestamp: new Date().toISOString()
    };

    setHeldOrders(prev => [newHeld, ...prev]);
    setCurrentItems([]);
    setDiscountPercent(0);
    setAppliedDiscount(null);
  };

  // Resume a held order
  const handleResumeOrder = (held: HeldOrder) => {
    if (currentItems.length > 0) {
      setHeldOrders(prev => [
        {
          id: `held-${Date.now()}`,
          orderNumber: currentOrderNumber,
          items: [...currentItems],
          discountPercent,
          discountAmount: discountAmount || undefined,
          discountName: appliedDiscount?.name || undefined,
          sellerName: activeSeller.trim() || undefined,
          timestamp: new Date().toISOString()
        },
        ...prev.filter(h => h.id !== held.id)
      ]);
    } else {
      setHeldOrders(prev => prev.filter(h => h.id !== held.id));
    }

    setCurrentOrderNumber(held.orderNumber);
    setCurrentItems(held.items);
    setDiscountPercent(held.discountPercent);
    if (held.discountName) {
      setAppliedDiscount({
        name: held.discountName,
        type: held.discountAmount ? 'fixed' : 'percent',
        value: held.discountAmount || held.discountPercent
      });
    } else {
      setAppliedDiscount(null);
    }
    setIsHeldOrdersOpen(false);
  };

  const handleDeleteHeldOrder = (id: string) => {
    setHeldOrders(prev => prev.filter(h => h.id !== id));
  };

  // Payment Confirmation with Automatic Stock Decrement, Billetweb Validation & Firestore Sync
  const handleConfirmPayment = async (rawCompleted: CompletedOrder) => {
    setSyncStatus('syncing');

    const allBilletterie =
      rawCompleted.items.length > 0 &&
      rawCompleted.items.every(it => it.product.module === 'billetterie');
    const completed: CompletedOrder = {
      ...rawCompleted,
      module: allBilletterie ? 'billetterie' : rawCompleted.module,
      sellerName: rawCompleted.sellerName || activeSeller.trim() || undefined,
    };

    // If any scanned Billetweb tickets were deferred until checkout, validate them in Billetweb now
    const pendingBilletwebTickets = completed.items
      .filter(it => it.billetwebAttendeeId && it.billetwebEventId && !it.billetwebValidated)
      .map(it => ({
        eventId: it.billetwebEventId!,
        attendeeId: it.billetwebAttendeeId!,
      }));

    if (pendingBilletwebTickets.length > 0 && !isTestModeRef.current) {
      try {
        const valResp = await fetch('/api/billetweb/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tickets: pendingBilletwebTickets }),
        });
        if (!valResp.ok) {
          const valErr = (await valResp.json().catch(() => ({}))) as { error?: string };
          showToastNotice(
            '⚠️ Validation Billetweb refusée',
            valErr.error || 'Le billet n’a pas pu être composté sur Billetweb.'
          );
        } else {
          completed.items = completed.items.map(it =>
            it.billetwebAttendeeId ? { ...it, billetwebValidated: true } : it
          );
        }
      } catch (err) {
        console.warn('Billetweb checkout validation warning:', err);
        showToastNotice(
          '⚠️ Erreur réseau Billetweb',
          'Impossible de contacter Billetweb pour marquer le billet comme validé.'
        );
      }
    } else if (pendingBilletwebTickets.length > 0 && isTestModeRef.current) {
      completed.items = completed.items.map(it =>
        it.billetwebAttendeeId ? { ...it, billetwebValidated: true } : it
      );
    }

    // 1. Calculate deductions for tracked products (direct sales + step-by-step formulas + composite bundles)
    const qtyDeductions: { [productId: string]: number } = {};
    for (const item of completed.items) {
      qtyDeductions[item.product.id] = (qtyDeductions[item.product.id] || 0) + item.quantity;
      if (item.formulaSelections && item.formulaSelections.length > 0) {
        for (const choice of item.formulaSelections) {
          qtyDeductions[choice.productId] =
            (qtyDeductions[choice.productId] || 0) + item.quantity;
        }
      } else if (item.product.isBundle && item.product.bundleComponents) {
        for (const comp of item.product.bundleComponents) {
          const compTotal = comp.quantity * item.quantity;
          qtyDeductions[comp.productId] = (qtyDeductions[comp.productId] || 0) + compTotal;
        }
      }
    }

    // Decrement stock locally and in Firestore
    setProducts(prevProducts =>
      prevProducts.map(p => {
        const toDeduct = qtyDeductions[p.id];
        if (toDeduct && p.trackStock && p.stock !== undefined) {
          const updatedStock = Math.max(0, p.stock - toDeduct);
          const updatedProduct = { ...p, stock: updatedStock };
          saveProductToFirestore(updatedProduct).catch(err => {
            console.error('Failed to sync stock decrement to Firestore:', err);
          });
          return updatedProduct;
        }
        return p;
      })
    );

    // 2. Add completed order locally immediately for fluid UI
    setCompletedOrders(prev => [completed, ...prev.filter(o => o.id !== completed.id)]);

    // 3. Persist order to Firestore in cloud
    try {
      await saveOrderToFirestore(completed);
      setSyncStatus('connected');
      setLastSyncTime(new Date());
    } catch (err) {
      console.error('Error saving order to Firestore:', err);
      setSyncStatus('offline');
    }

    // 4. Auto-print on sale (silent Wi-Fi ESC/POS via Passerelle when network IP is set, else browser)
    try {
      const snackPrinter = printers.find(p => p.id === 'snack');
      const billetteriePrinter = printers.find(p => p.id === 'billetterie');
      const kitchenPrinter = printers.find(p => p.id === 'kitchen');

      if (completed.module === 'snack' && snackPrinter?.isEnabled && snackPrinter.autoPrintOnSale) {
        dispatchPrintForTarget({
          target: 'snack',
          printers,
          ticketConfig,
          order: completed,
          htmlContent: generateSnackTicketHtml(completed, ticketConfig),
          title: `Ticket_Snack_${completed.orderNumber}`,
        }).catch((err) => console.warn('Auto-print snack error:', err));
      } else if (completed.module === 'billetterie' && billetteriePrinter?.isEnabled && billetteriePrinter.autoPrintOnSale) {
        dispatchPrintForTarget({
          target: 'billetterie',
          printers,
          ticketConfig,
          order: completed,
          htmlContent: generateBilletterieTicketHtml(completed, ticketConfig),
          title: `Billet_${completed.orderNumber}`,
        }).catch((err) => console.warn('Auto-print billetterie error:', err));
      }

      // If order contains savory items and kitchen printer auto-print is active
      if (completed.hasSavory && kitchenPrinter?.isEnabled && kitchenPrinter.autoPrintOnSale) {
        setTimeout(() => {
          dispatchPrintForTarget({
            target: 'kitchen',
            printers,
            ticketConfig,
            order: completed,
            htmlContent: generateKitchenTicketHtml(completed, ticketConfig),
            title: `Bon_Cuisine_${completed.orderNumber}`,
          }).catch((err) => console.warn('Auto-print kitchen error:', err));
        }, 400);
      }
    } catch (printErr) {
      console.warn('Auto-print notification:', printErr);
    }

    setPaymentMethod(null);
    setCurrentItems([]);
    setDiscountPercent(0);
    setAppliedDiscount(null);
  };

  // Helper: compute tracked product stock usage for a non-refunded order
  const computeOrderStockUsage = (order?: CompletedOrder): { [productId: string]: number } => {
    const usage: { [productId: string]: number } = {};
    if (!order || order.isRefunded) return usage;

    for (const item of order.items) {
      usage[item.product.id] = (usage[item.product.id] || 0) + item.quantity;
      if (item.formulaSelections && item.formulaSelections.length > 0) {
        for (const choice of item.formulaSelections) {
          usage[choice.productId] = (usage[choice.productId] || 0) + item.quantity;
        }
      } else if (item.product.isBundle && item.product.bundleComponents) {
        for (const comp of item.product.bundleComponents) {
          usage[comp.productId] = (usage[comp.productId] || 0) + comp.quantity * item.quantity;
        }
      }
    }
    return usage;
  };

  // Cancel / Refund an order (with optional stock replenishment)
  const handleCancelOrder = (orderId: string, replenishStock: boolean = true) => {
    const existingOrder = completedOrders.find(o => o.id === orderId);
    if (!existingOrder || existingOrder.isRefunded) return;

    if (replenishStock) {
      const qtyToRestore = computeOrderStockUsage(existingOrder);
      setProducts(prevProducts =>
        prevProducts.map(p => {
          const restoreAmount = qtyToRestore[p.id];
          if (restoreAmount && p.trackStock && p.stock !== undefined) {
            const restored = { ...p, stock: p.stock + restoreAmount };
            saveProductToFirestore(restored).catch(console.error);
            return restored;
          }
          return p;
        })
      );
    }

    const billetwebTicketsToUnvalidate = existingOrder.items
      .filter(it => it.billetwebEventId && it.billetwebAttendeeId)
      .map(it => ({
        eventId: it.billetwebEventId!,
        attendeeId: it.billetwebAttendeeId!,
        barcode: it.billetwebBarcode,
      }));

    if (billetwebTicketsToUnvalidate.length > 0 && !isTestModeRef.current) {
      fetch('/api/billetweb/unvalidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tickets: billetwebTicketsToUnvalidate }),
      }).catch(console.error);
    }

    const updatedOrder: CompletedOrder = {
      ...existingOrder,
      isRefunded: true,
    };

    setCompletedOrders(prev => prev.map(o => (o.id === orderId ? updatedOrder : o)));
    saveOrderToFirestore(updatedOrder).catch(console.error);
  };

  // Refund an order from Admin Sales
  const handleRefundOrder = (orderId: string) => {
    handleCancelOrder(orderId, true);
  };

  // Delete previous order with optional stock replenishment
  const handleDeleteOrder = (orderId: string, replenishStock: boolean = false) => {
    const orderToDelete = completedOrders.find(o => o.id === orderId);
    
    if (orderToDelete && replenishStock && !orderToDelete.isRefunded) {
      const qtyToRestore = computeOrderStockUsage(orderToDelete);

      setProducts(prevProducts =>
        prevProducts.map(p => {
          const restoreAmount = qtyToRestore[p.id];
          if (restoreAmount && p.trackStock && p.stock !== undefined) {
            const restored = { ...p, stock: p.stock + restoreAmount };
            saveProductToFirestore(restored).catch(console.error);
            return restored;
          }
          return p;
        })
      );
    }

    setCompletedOrders(prev => prev.filter(o => o.id !== orderId));
    deleteOrderFromFirestore(orderId).catch(console.error);
  };

  // Update previous order (amount, payment method, items, notes) & reconcile stock deltas
  const handleUpdateOrder = (updatedOrder: CompletedOrder) => {
    const previousOrder = completedOrders.find(o => o.id === updatedOrder.id);
    if (previousOrder) {
      const oldUsage = computeOrderStockUsage(previousOrder);
      const newUsage = computeOrderStockUsage(updatedOrder);
      const affectedIds = new Set([...Object.keys(oldUsage), ...Object.keys(newUsage)]);

      if (affectedIds.size > 0) {
        setProducts(prevProducts =>
          prevProducts.map(p => {
            if (!affectedIds.has(p.id) || !p.trackStock || p.stock === undefined) return p;
            const delta = (newUsage[p.id] || 0) - (oldUsage[p.id] || 0);
            if (delta === 0) return p;
            const reconciled = { ...p, stock: Math.max(0, p.stock - delta) };
            saveProductToFirestore(reconciled).catch(console.error);
            return reconciled;
          })
        );
      }
    }

    setCompletedOrders(prev => 
      prev.map(o => o.id === updatedOrder.id ? updatedOrder : o)
    );
    saveOrderToFirestore(updatedOrder).catch(console.error);
  };

  // Admin Stock Update Handler
  const handleUpdateStock = (productId: string, newStock: number) => {
    setProducts(prev => 
      prev.map(p => {
        if (p.id === productId) {
          const updated = { ...p, stock: Math.max(0, newStock) };
          saveProductToFirestore(updated).catch(console.error);
          return updated;
        }
        return p;
      })
    );
  };

  // Admin CRUD Handlers with Firebase Sync
  const handleSaveProduct = (product: Product) => {
    setProducts(prev => {
      const exists = prev.some(p => p.id === product.id);
      if (exists) {
        return prev.map(p => p.id === product.id ? product : p);
      }
      return [...prev, product];
    });
    saveProductToFirestore(product).catch(console.error);
  };

  const handleDeleteProduct = (id: string) => {
    setProducts(prev => prev.filter(p => p.id !== id));
    deleteProductFromFirestore(id).catch(console.error);
  };

  const handleToggleProductAvailability = (id: string) => {
    setProducts(prev => 
      prev.map(p => {
        if (p.id === id) {
          const updated = { ...p, isAvailable: !p.isAvailable };
          saveProductToFirestore(updated).catch(console.error);
          return updated;
        }
        return p;
      })
    );
  };

  const handleSaveCategory = (category: Category) => {
    setCategories(prev => {
      const exists = prev.some(c => c.id === category.id);
      if (exists) {
        return prev.map(c => c.id === category.id ? category : c);
      }
      return [...prev, category];
    });
    saveCategoryToFirestore(category).catch(console.error);
  };

  const handleDeleteCategory = (id: string) => {
    setCategories(prev => prev.filter(c => c.id !== id));
    deleteCategoryFromFirestore(id).catch(console.error);
  };

  const handleSaveOptionGroup = (group: ProductOptionGroup) => {
    setOptionGroups(prev => {
      const exists = prev.some(g => g.id === group.id);
      if (exists) {
        return prev.map(g => g.id === group.id ? group : g);
      }
      return [...prev, group];
    });
    saveOptionGroupToFirestore(group).catch(console.error);
  };

  const handleDeleteOptionGroup = (id: string) => {
    setOptionGroups(prev => prev.filter(g => g.id !== id));
    deleteOptionGroupFromFirestore(id).catch(console.error);
  };

  const handleTogglePaymentMethod = (id: string) => {
    setPaymentMethods(prev => {
      const next = prev.map(m => m.id === id ? { ...m, isEnabled: !m.isEnabled } : m);
      persistPosConfigToCloud({ paymentMethods: next });
      return next;
    });
  };

  const handleAddPaymentMethod = (method: PaymentMethodConfig) => {
    setPaymentMethods(prev => {
      const next = [...prev, method];
      persistPosConfigToCloud({ paymentMethods: next });
      return next;
    });
  };

  const handleUpdatePaymentMethod = (updated: PaymentMethodConfig) => {
    setPaymentMethods(prev => {
      const next = prev.map(m => m.id === updated.id ? updated : m);
      persistPosConfigToCloud({ paymentMethods: next });
      return next;
    });
  };

  const handleDeletePaymentMethod = (id: string) => {
    setPaymentMethods(prev => {
      const next = prev.filter(m => m.id !== id);
      persistPosConfigToCloud({ paymentMethods: next });
      return next;
    });
  };

  // Suppliers handlers
  const handleSaveSupplier = (supplier: Supplier) => {
    setSuppliers(prev => {
      const exists = prev.some(s => s.id === supplier.id);
      return exists ? prev.map(s => s.id === supplier.id ? supplier : s) : [...prev, supplier];
    });
    saveSupplierToFirestore(supplier).catch(console.error);
  };

  const handleDeleteSupplier = (id: string) => {
    setSuppliers(prev => prev.filter(s => s.id !== id));
    deleteSupplierFromFirestore(id).catch(console.error);
  };

  // Deliveries handlers (with automatic stock increment)
  const handleSaveDelivery = (delivery: Delivery, incrementStock: boolean) => {
    setDeliveries(prev => {
      const exists = prev.some(d => d.id === delivery.id);
      return exists ? prev.map(d => d.id === delivery.id ? delivery : d) : [delivery, ...prev];
    });
    saveDeliveryToFirestore(delivery).catch(console.error);

    if (incrementStock) {
      setProducts(prevProducts =>
        prevProducts.map(p => {
          if (p.module === 'billetterie') return p;
          const itemReceived = delivery.items.find(it => it.productId === p.id);
          if (!itemReceived) return p;
          if (getSnackStockMode(p) === 'manual_supply') {
            const updated = {
              ...p,
              manualCount: (p.manualCount ?? 0) + itemReceived.quantityReceived,
            };
            saveProductToFirestore(updated).catch(console.error);
            return updated;
          }
          if (p.trackStock && p.stock !== undefined) {
            const updated = { ...p, stock: p.stock + itemReceived.quantityReceived };
            saveProductToFirestore(updated).catch(console.error);
            return updated;
          }
          return p;
        })
      );
    }
  };

  const handleDeleteDelivery = (deliveryId: string) => {
    setDeliveries(prev => prev.filter(d => d.id !== deliveryId));
    deleteDeliveryFromFirestore(deliveryId).catch(console.error);
  };

  // Shopping list handlers
  const handleSaveShoppingItem = (item: ShoppingListItem) => {
    setShoppingList(prev => {
      const exists = prev.some(i => i.id === item.id);
      return exists ? prev.map(i => i.id === item.id ? item : i) : [item, ...prev];
    });
    saveShoppingItemToFirestore(item).catch(console.error);
  };

  const handleDeleteShoppingItem = (id: string) => {
    setShoppingList(prev => prev.filter(i => i.id !== id));
    deleteShoppingItemFromFirestore(id).catch(console.error);
  };

  const handleToggleShoppingItemPurchased = (id: string) => {
    setShoppingList(prev => {
      const next = prev.map(i => i.id === id ? { ...i, isPurchased: !i.isPurchased } : i);
      const target = next.find(i => i.id === id);
      if (target) saveShoppingItemToFirestore(target).catch(console.error);
      return next;
    });
  };

  const handleAddLowStockToShoppingList = () => {
    const lowStockProducts = products.filter(
      p =>
        p.module !== 'billetterie' &&
        getSnackStockMode(p) === 'auto' &&
        p.trackStock &&
        !p.isBundle &&
        !p.isFormula &&
        (p.stock === undefined || p.stock <= 5)
    );
    if (lowStockProducts.length === 0) {
      showToastNotice(
        'Stocks confortables',
        "Aucun article n'est sous le seuil d'alerte (5 unités)."
      );
      return;
    }

    let addedCount = 0;
    setShoppingList(prev => {
      const newItems = [...prev];
      for (const prod of lowStockProducts) {
        const alreadyInList = newItems.some(it => it.productId === prod.id && !it.isPurchased);
        if (!alreadyInList) {
          const defaultSup = suppliers[0];
          const item: ShoppingListItem = {
            id: `shop-${Date.now()}-${prod.id}`,
            productId: prod.id,
            productName: prod.name,
            supplierId: defaultSup?.id,
            supplierName: defaultSup?.name || 'Général',
            quantityNeeded: 24,
            unit: 'unités',
            isPurchased: false,
            notes: `Stock restant : ${prod.stock ?? 0}`
          };
          newItems.unshift(item);
          saveShoppingItemToFirestore(item).catch(console.error);
          addedCount++;
        }
      }
      return newItems;
    });

    showToastNotice(
      'Liste de courses mise à jour',
      `${addedCount} article(s) sous le seuil ont été ajoutés à votre liste de courses.`
    );
  };

  const handleConvertShoppingToDelivery = (items: ShoppingListItem[], supplierName: string, orderDate?: string) => {
    const chosenDate = orderDate || new Date().toISOString().split('T')[0];
    const billetterieIds = new Set(
      products.filter(p => p.module === 'billetterie').map(p => p.id)
    );
    const physicalItems = items.filter(
      it => !it.productId || !billetterieIds.has(it.productId)
    );
    if (physicalItems.length === 0) return;
    const deliveryItems = physicalItems.map(it => ({
      productId: it.productId || `prod-shop-${it.id}`,
      productName: it.productName,
      quantityReceived: it.quantityNeeded,
      unitCost: 0
    }));

    const newDelivery: Delivery = {
      id: `del-from-shop-${Date.now()}`,
      date: chosenDate,
      supplierName,
      invoiceOrNoteNumber: `REC-${chosenDate.replace(/-/g, '')}`,
      items: deliveryItems,
      notes: `Généré depuis la commande ${supplierName} (${chosenDate})`,
      createdAt: new Date().toISOString(),
    };

    handleSaveDelivery(newDelivery, true);

    const itemIds = new Set(items.map(i => i.id));
    setShoppingList(prev => {
      const next = prev.map(i => {
        if (itemIds.has(i.id)) {
          const updated = { ...i, isPurchased: true, orderedAt: chosenDate };
          saveShoppingItemToFirestore(updated).catch(console.error);
          return updated;
        }
        return i;
      });
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_shopping_list', JSON.stringify(next));
      }
      return next;
    });

    showToastNotice(
      `Commande « ${supplierName} » validée`,
      'Transmise dans « Livraisons & Arrivages » et stocks mis à jour.'
    );
  };

  // Toggle a product in shopping list from catalog checkbox (stays checked while !isPurchased)
  const handleToggleShoppingProduct = (product: Product, shouldAdd: boolean) => {
    if (product.module === 'billetterie') return;
    if (shouldAdd) {
      const isManualSupply = getSnackStockMode(product) === 'manual_supply';
      const unit = isManualSupply ? getManualSupplyUnit(product) : 'unités';
      const existing = shoppingList.find(s => s.productId === product.id);
      if (existing) {
        const updated: ShoppingListItem = {
          ...existing,
          isPurchased: false,
          unit: existing.unit || unit,
          quantityNeeded: existing.quantityNeeded || (isManualSupply ? 5 : 10),
        };
        handleSaveShoppingItem(updated);
      } else {
        const defaultSup = suppliers[0];
        const newItem: ShoppingListItem = {
          id: `shop-${product.id}`,
          productId: product.id,
          productName: product.name,
          supplierId: defaultSup?.id,
          supplierName: defaultSup?.name || 'Général',
          quantityNeeded: isManualSupply ? 5 : 10,
          unit,
          isPurchased: false,
          notes: isManualSupply
            ? `Compté main : ${product.manualCount ?? 0} ${unit}`
            : `Stock actuel : ${product.stock ?? 0}`
        };
        handleSaveShoppingItem(newItem);
      }
    } else {
      const existing = shoppingList.find(s => s.productId === product.id && !s.isPurchased);
      if (existing) {
        handleDeleteShoppingItem(existing.id);
      }
    }
  };

  // Predefined and Manual Discounts handlers
  const handleSaveDiscount = (discount: PredefinedDiscount) => {
    setDiscounts(prev => {
      const exists = prev.some(d => d.id === discount.id);
      const next = exists ? prev.map(d => d.id === discount.id ? discount : d) : [...prev, discount];
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_discounts', JSON.stringify(next));
      }
      persistPosConfigToCloud({ discounts: next });
      return next;
    });
  };

  const handleDeleteDiscount = (id: string) => {
    setDiscounts(prev => {
      const next = prev.filter(d => d.id !== id);
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_discounts', JSON.stringify(next));
      }
      persistPosConfigToCloud({ discounts: next });
      return next;
    });
  };

  const handleSetDiscount = (percent: number, discountObj?: { name: string; type: 'percent' | 'fixed'; value: number } | null) => {
    setDiscountPercent(percent);
    setAppliedDiscount(discountObj || null);
  };

  const handleBatchUpdateStock = (updates: { id: string; stock: number }[]) => {
    const updateMap = new Map(updates.map(u => [u.id, u.stock]));
    setProducts(prev => {
      const next = prev.map(p => {
        if (updateMap.has(p.id)) {
          const updated = { ...p, stock: updateMap.get(p.id)! };
          saveProductToFirestore(updated).catch(console.error);
          return updated;
        }
        return p;
      });
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_products', JSON.stringify(next));
      }
      return next;
    });
  };

  const handleBatchUpdateManualCount = (updates: { id: string; manualCount: number }[]) => {
    const updateMap = new Map(updates.map(u => [u.id, u.manualCount]));
    setProducts(prev => {
      const next = prev.map(p => {
        if (updateMap.has(p.id)) {
          const updated = { ...p, manualCount: updateMap.get(p.id)! };
          saveProductToFirestore(updated).catch(console.error);
          return updated;
        }
        return p;
      });
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_products', JSON.stringify(next));
      }
      return next;
    });
  };

  const handleSaveVatRate = (rate: VatRateConfig) => {
    setVatRates(prev => {
      let next: VatRateConfig[];
      const exists = prev.find(v => v.id === rate.id);
      if (rate.isDefault) {
        next = prev.map(v => ({ ...v, isDefault: v.id === rate.id }));
        if (!exists) next.push(rate);
        else next = next.map(v => v.id === rate.id ? rate : v);
      } else {
        next = exists ? prev.map(v => v.id === rate.id ? rate : v) : [...prev, rate];
      }
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_vat_rates', JSON.stringify(next));
      }
      return next;
    });
    saveVatRateToFirestore(rate).catch(console.error);
  };

  const handleDeleteVatRate = (id: string) => {
    setVatRates(prev => {
      const next = prev.filter(v => v.id !== id);
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_vat_rates', JSON.stringify(next));
      }
      return next;
    });
    deleteVatRateFromFirestore(id).catch(console.error);
  };

  const handleSetDefaultVatRate = (id: string) => {
    setVatRates(prev => {
      const next = prev.map(v => {
        const isTarget = v.id === id;
        const updated = { ...v, isDefault: isTarget };
        saveVatRateToFirestore(updated).catch(console.error);
        return updated;
      });
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_vat_rates', JSON.stringify(next));
      }
      return next;
    });
  };

  const handleSaveInventorySession = (session: InventorySession) => {
    setInventories(prev => {
      const next = [session, ...prev];
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_inventories', JSON.stringify(next));
      }
      return next;
    });
    saveInventoryToFirestore(session).catch(console.error);
  };

  const handleSaveStockOutflow = (outflow: StockOutflowRecord) => {
    setStockOutflows(prev => {
      const next = [outflow, ...prev];
      if (!isTestModeRef.current) {
        localStorage.setItem('pos_stock_outflows', JSON.stringify(next));
      }
      return next;
    });
    saveStockOutflowToFirestore(outflow).catch(console.error);
  };

  const handleUpdateSecurityCode = (newCode: string) => {
    setSecurityCode(newCode);
    if (!isTestModeRef.current) {
      localStorage.setItem('pos_security_code', newCode);
    }
    persistPosConfigToCloud({ securityCode: newCode });
  };

  const handlePushLocalToCloud = async () => {
    if (isTestModeRef.current) {
      showToastNotice(
        'Action désactivée en Mode Test',
        'Quittez d’abord le Mode Test avant d’envoyer vos données vers Firebase Cloud.',
        '',
        { variant: 'warning' }
      );
      return;
    }

    setSyncStatus('syncing');
    try {
      const count = await forcePushAllLocalDataToCloud(buildLocalSnapshot());
      setSyncStatus('connected');
      setSyncError(null);
      setLastSyncTime(new Date());
      showToastNotice(
        'Données locales synchronisées vers Firebase Cloud !',
        `${count} éléments (catalogue, suppléments, ventes, Pass Saison, factures & réglages) ont été sauvegardés dans le Cloud.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncStatus('offline');
      setSyncError(getHumanReadableFirestoreError(msg));
      showToastNotice(
        'Échec de synchronisation Firebase Cloud',
        getHumanReadableFirestoreError(msg),
        '',
        { variant: 'warning', durationMs: 8000 }
      );
    }
  };

  const handleResetToDefaults = () => {
    setCategories(DEFAULT_CATEGORIES);
    setOptionGroups(DEFAULT_OPTION_GROUPS);
    setProducts(DEFAULT_PRODUCTS);
    setPaymentMethods(DEFAULT_PAYMENT_METHODS);
    setSuppliers(DEFAULT_SUPPLIERS);
    setDeliveries(DEFAULT_DELIVERIES);
    setShoppingList(DEFAULT_SHOPPING_LIST);
    setVatRates(DEFAULT_VAT_RATES);
    setInventories([]);
    setStockOutflows([]);
    setSecurityCode(DEFAULT_SECURITY_CODE);
    setSellers(DEFAULT_SELLERS);
    setActiveSeller(DEFAULT_SELLERS[0] || '');

    if (!isTestModeRef.current) {
      localStorage.removeItem('pos_categories');
      localStorage.removeItem('pos_option_groups');
      localStorage.removeItem('pos_products');
      localStorage.removeItem('pos_payment_methods');
      localStorage.removeItem('pos_suppliers');
      localStorage.removeItem('pos_deliveries');
      localStorage.removeItem('pos_shopping_list');
      localStorage.removeItem('pos_vat_rates');
      localStorage.removeItem('pos_inventories');
      localStorage.removeItem('pos_stock_outflows');
      localStorage.removeItem('pos_security_code');
      localStorage.removeItem('pos_sellers');
      localStorage.removeItem('pos_active_seller');
    }

    forcePushAllLocalDataToCloud({
      categories: DEFAULT_CATEGORIES,
      optionGroups: DEFAULT_OPTION_GROUPS,
      products: DEFAULT_PRODUCTS,
      orders: completedOrders,
      suppliers: DEFAULT_SUPPLIERS,
      deliveries: DEFAULT_DELIVERIES,
      shoppingList: DEFAULT_SHOPPING_LIST,
      vatRates: DEFAULT_VAT_RATES,
      inventories: [],
      stockOutflows: [],
      parkAttendance,
      ticketConfig,
      seasonPasses,
      posConfig: {
        paymentMethods: DEFAULT_PAYMENT_METHODS,
        discounts,
        printers,
        securityCode: DEFAULT_SECURITY_CODE,
        sellers: DEFAULT_SELLERS,
        updatedAt: new Date().toISOString(),
      },
    }).catch(console.error);
  };

  const handleResetAllSales = async () => {
    const existingIds = completedOrders.map(o => o.id);
    if (!isTestModeRef.current) {
      lastOrdersCountRef.current = 0;
    }

    // Reset local sales, held carts, ticket numbering, and today's park attendance delta
    setCompletedOrders([]);
    if (!isTestModeRef.current) {
      localStorage.setItem('pos_completed_orders', '[]');
    }
    setHeldOrders([]);
    setRecentBilletwebScans([]);
    setCurrentOrderNumber(1);

    const resetAttendance: ParkAttendanceState = {
      date: getLocalTodayKey(),
      manualDelta: 0,
      updatedAt: new Date().toISOString(),
    };
    setParkAttendance(resetAttendance);
    saveParkAttendanceToFirestore(resetAttendance).catch(console.error);

    if (isTestModeRef.current) {
      showToastNotice(
        '[Mode Test] Ventes de démonstration remises à zéro',
        'Vos vraies ventes en production restent intactes et seront restaurées à la sortie du Mode Test.'
      );
      return;
    }

    try {
      await deleteAllOrdersFromFirestore(existingIds);
      setSyncStatus('connected');
      setSyncError(null);
      setLastSyncTime(new Date());
      showToastNotice(
        'Toutes les ventes ont été réinitialisées',
        'L’historique des tickets et le chiffre d’affaires ont été remis à zéro (appareil + Cloud Firebase).'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncStatus('offline');
      setSyncError(getHumanReadableFirestoreError(msg));
      showToastNotice(
        'Erreur lors de la suppression Cloud des ventes',
        getHumanReadableFirestoreError(msg),
        '',
        { variant: 'warning', durationMs: 8000 }
      );
    }
  };

  // Calculations for current ticket & header
  const subtotal = currentItems.reduce((acc, current) => {
    const unitPrice = current.product.price + getOrderItemUnitExtras(current);
    return acc + unitPrice * current.quantity;
  }, 0);

  let discountAmount = 0;
  if (appliedDiscount) {
    if (appliedDiscount.type === 'percent') {
      discountAmount = (subtotal * appliedDiscount.value) / 100;
    } else {
      discountAmount = Math.min(subtotal, appliedDiscount.value);
    }
  } else {
    discountAmount = (subtotal * discountPercent) / 100;
  }
  const currentTotal = Math.max(0, subtotal - discountAmount);
  const currentItemsCount = currentItems.reduce((acc, it) => acc + it.quantity, 0);

  // Today's validated orders & Live Park Attendance computation
  const todayDateKey = getLocalTodayKey();
  const todayValidatedOrders = completedOrders.filter(o => {
    if (o.isRefunded) return false;
    const d = new Date(o.timestamp);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return key === todayDateKey;
  });

  const autoParkEntriesCount = todayValidatedOrders.reduce((sum, order) => {
    const orderEntries = order.items.reduce((itemSum, item) => {
      // Look up latest product config if updated in admin, fallback to item snapshot
      const liveProd = products.find(p => p.id === item.product.id) || item.product;
      if (liveProd.module !== 'billetterie') return itemSum;

      let visitorsPerUnit = liveProd.visitorsPerUnit;
      if (visitorsPerUnit === undefined) {
        if (liveProd.id === 'pass-famille') visitorsPerUnit = 4;
        else if (liveProd.categoryId === 'billets-entree' || liveProd.categoryId === 'abonnements') visitorsPerUnit = 1;
        else visitorsPerUnit = 0;
      }
      return itemSum + visitorsPerUnit * item.quantity;
    }, 0);
    return sum + orderEntries;
  }, 0);

  const effectiveParkManualDelta =
    parkAttendance.date === todayDateKey ? parkAttendance.manualDelta : 0;
  const parkVisitorsCount = Math.max(0, autoParkEntriesCount + effectiveParkManualDelta);

  const persistParkAttendance = (nextManualDelta: number) => {
    const nextState: ParkAttendanceState = {
      date: todayDateKey,
      manualDelta: nextManualDelta,
      updatedAt: new Date().toISOString(),
    };
    setParkAttendance(nextState);
    saveParkAttendanceToFirestore(nextState).catch(console.error);
  };

  const handleAdjustParkVisitors = (deltaChange: number) => {
    const nextCount = Math.max(0, parkVisitorsCount + deltaChange);
    persistParkAttendance(nextCount - autoParkEntriesCount);
  };

  const handleSetExactParkVisitors = (exactCount: number) => {
    const sanitized = Math.max(0, Math.floor(exactCount));
    persistParkAttendance(sanitized - autoParkEntriesCount);
  };

  const handleResetParkDelta = () => {
    persistParkAttendance(0);
  };

  // Handle Kitchen Status Updates (syncs with Firestore)
  const handleUpdateKitchenStatus = (orderId: string, status: KitchenStatus) => {
    setCompletedOrders(prev =>
      prev.map(o => {
        if (o.id === orderId) {
          const updated: CompletedOrder = {
            ...o,
            kitchenStatus: status,
            kitchenReadyAt: status === 'ready' ? new Date().toISOString() : o.kitchenReadyAt,
          };
          saveOrderToFirestore(updated).catch(console.error);
          return updated;
        }
        return o;
      })
    );
  };

  // Kitchen Pending Orders Count (only savory items that are pending or preparing)
  const kitchenOrdersCount = completedOrders.filter(o => {
    if (o.isRefunded) return false;
    const hasSavory =
      o.hasSavory ||
      o.items.some(
        it => it.product.isSavory || it.formulaSelections?.some(c => c.isSavory)
      );
    return hasSavory && (!o.kitchenStatus || o.kitchenStatus === 'pending' || o.kitchenStatus === 'preparing');
  }).length;

  const handleInvoiceSentForOrder = (targetOrder: CompletedOrder, inv: InvoiceDetails) => {
    handleUpdateOrder({
      ...targetOrder,
      invoiceNumber: inv.invoiceNumber,
      invoiceCustomerFirstName: inv.customerFirstName,
      invoiceCustomerLastName: inv.customerLastName,
      invoiceCustomerName: inv.customerName,
      invoiceCustomerEmail: inv.customerEmail,
      invoiceCustomerAddress: inv.customerAddress,
      invoiceSentAt: inv.sentAt || new Date().toISOString(),
    });
  };

  // RENDER KITCHEN DISPLAY SCREEN (KDS)
  if (currentMode === 'kitchen') {
    return (
      <div className="min-h-[100dvh] flex flex-col">
        <TestModeBanner
          isActive={isTestMode}
          onResetSandbox={resetTestSandbox}
          onExitTestMode={exitTestMode}
        />
        <div className="flex-1 flex flex-col">
          <KitchenDisplay
            orders={completedOrders}
            onUpdateKitchenStatus={handleUpdateKitchenStatus}
            onBackToPos={() => setCurrentMode('pos')}
            ticketConfig={ticketConfig}
            printers={printers}
          />
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  // RENDER ADMIN BACK-OFFICE
  if (currentMode === 'admin') {
    return (
      <div className="h-[100dvh] w-full max-w-full overflow-hidden flex flex-col">
        <TestModeBanner
          isActive={isTestMode}
          onResetSandbox={resetTestSandbox}
          onExitTestMode={exitTestMode}
        />
        <AdminLayout
          products={products}
          categories={categories}
          optionGroups={optionGroups}
          paymentMethods={paymentMethods}
          orders={completedOrders}
          suppliers={suppliers}
          deliveries={deliveries}
          shoppingList={shoppingList}
          vatRates={vatRates}
          inventories={inventories}
          stockOutflows={stockOutflows}
          discounts={discounts}
          securityCode={securityCode}
          sellers={sellers}
          activeSeller={activeSeller}
          onUpdateSellers={handleUpdateSellers}
          onChangeActiveSeller={setActiveSeller}
          seasonPasses={seasonPasses}
          onSaveSeasonPass={handleSaveSeasonPass}
          onDeleteSeasonPass={handleDeleteSeasonPass}
          onRecordSeasonPassEntry={handleRecordSeasonPassEntryManual}
          onRemoveSeasonPassVisit={handleRemoveSeasonPassVisit}
          onSendPassTariffToPos={handleSendPassTariffToPosFromAdmin}
          onOpenScanner={() => setIsBilletwebScannerOpen(true)}
          isTestMode={isTestMode}
          onToggleTestMode={handleToggleTestModeFromAdmin}
          onResetTestSandbox={resetTestSandbox}
          ticketConfig={ticketConfig}
          onSaveTicketConfig={handleSaveTicketConfig}
          printers={printers}
          onSavePrinters={handleSavePrinters}
          onUpdatePrinter={handleUpdatePrinter}
          onPrintOrder={(order) => setPrintModalOrder(order)}
          onSendInvoice={(order) => setInvoiceModalOrder(order)}
          syncStatus={syncStatus}
          syncError={syncError}
          lastSyncTime={lastSyncTime}
          onRefreshSync={() => setSyncRefreshKey((k) => k + 1)}
          onPushLocalToCloud={handlePushLocalToCloud}
          onBackToPos={() => setCurrentMode('pos')}
          onSaveProduct={handleSaveProduct}
          onDeleteProduct={handleDeleteProduct}
          onToggleProductAvailability={handleToggleProductAvailability}
          onUpdateStock={handleUpdateStock}
          onBatchUpdateStock={handleBatchUpdateStock}
          onBatchUpdateManualCount={handleBatchUpdateManualCount}
          onSaveCategory={handleSaveCategory}
          onDeleteCategory={handleDeleteCategory}
          onSaveOptionGroup={handleSaveOptionGroup}
          onDeleteOptionGroup={handleDeleteOptionGroup}
          onTogglePaymentMethod={handleTogglePaymentMethod}
          onAddPaymentMethod={handleAddPaymentMethod}
          onUpdatePaymentMethod={handleUpdatePaymentMethod}
          onDeletePaymentMethod={handleDeletePaymentMethod}
          onRefundOrder={handleRefundOrder}
          onDeleteOrder={handleDeleteOrder}
          onUpdateOrder={handleUpdateOrder}
          onSaveSupplier={handleSaveSupplier}
          onDeleteSupplier={handleDeleteSupplier}
          onSaveDelivery={handleSaveDelivery}
          onDeleteDelivery={handleDeleteDelivery}
          onSaveShoppingItem={handleSaveShoppingItem}
          onDeleteShoppingItem={handleDeleteShoppingItem}
          onToggleShoppingItemPurchased={handleToggleShoppingItemPurchased}
          onAddLowStockToShoppingList={handleAddLowStockToShoppingList}
          onConvertShoppingToDelivery={handleConvertShoppingToDelivery}
          onToggleShoppingItem={handleToggleShoppingProduct}
          onSaveVatRate={handleSaveVatRate}
          onDeleteVatRate={handleDeleteVatRate}
          onSetDefaultVatRate={handleSetDefaultVatRate}
          onSaveInventorySession={handleSaveInventorySession}
          onSaveStockOutflow={handleSaveStockOutflow}
          onSaveDiscount={handleSaveDiscount}
          onDeleteDiscount={handleDeleteDiscount}
          onUpdateSecurityCode={handleUpdateSecurityCode}
          onResetToDefaults={handleResetToDefaults}
          onResetAllSales={handleResetAllSales}
        />
        <BilletwebScannerModal
          isOpen={isBilletwebScannerOpen}
          onClose={() => setIsBilletwebScannerOpen(false)}
          onScanCode={handleScanBilletwebBarcode}
          onUnvalidateTicket={handleUnvalidateBilletwebTicket}
          onForceSeasonPassEntry={handleForceSeasonPassEntry}
          recentScans={recentBilletwebScans}
          ticketConfig={ticketConfig}
        />
        {printModalOrder && (
          <PrintTicketModal
            order={printModalOrder}
            isOpen={true}
            onClose={() => setPrintModalOrder(null)}
            ticketConfig={ticketConfig}
            printers={printers}
            onOpenInvoice={(order: CompletedOrder) => {
              setPrintModalOrder(null);
              setInvoiceModalOrder(order);
            }}
          />
        )}
        <OfflineIndicator />
        {invoiceModalOrder && (
          <SendInvoiceModal
            order={invoiceModalOrder}
            isOpen={true}
            onClose={() => setInvoiceModalOrder(null)}
            ticketConfig={ticketConfig}
            onInvoiceSent={(inv) => handleInvoiceSentForOrder(invoiceModalOrder, inv)}
          />
        )}
        {liveAlert && (
          <div
            className={`fixed left-3 right-3 bottom-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:max-w-md sm:w-full bg-slate-950 text-white rounded-2xl p-3.5 sm:p-4 shadow-2xl border flex items-start gap-3 ${
              liveAlert.variant === 'warning'
                ? 'border-rose-500/60'
                : 'border-emerald-500/40'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                liveAlert.variant === 'warning'
                  ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
              }`}
            >
              {liveAlert.variant === 'warning' ? (
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold text-white">{liveAlert.title}</h4>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{liveAlert.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              className="text-slate-400 hover:text-white p-1 rounded-md cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleSendTestOrder = async () => {
    const testNum = Math.max(...completedOrders.map(o => o.orderNumber || 0), 100) + 1;
    const testProduct = products[0] || DEFAULT_PRODUCTS[0];
    const testOrder: CompletedOrder = {
      id: `ord-test-${Date.now()}`,
      orderNumber: testNum,
      timestamp: new Date().toISOString(),
      items: [
        {
          product: testProduct,
          quantity: 1
        }
      ],
      total: testProduct.price || 2.50,
      paymentMethod: 'cb',
      notes: 'Vente test pour vérifier la synchronisation multi-appareils',
      isRefunded: false
    };

    if (isTestModeRef.current) {
      setCompletedOrders((prev) => [testOrder, ...prev]);
      showToastNotice(
        '[Mode Test] Ticket de démonstration ajouté',
        `Ticket #${testNum} ajouté uniquement en mémoire de formation (aucun envoi Cloud).`,
        testOrder.id
      );
      return;
    }

    try {
      await saveOrderToFirestore(testOrder);
      setSyncStatus('connected');
      setSyncError(null);
      setLastSyncTime(new Date());
      showToastNotice(
        `Test de synchronisation réussi !`,
        `Ticket #${testNum} (${testOrder.total.toFixed(2).replace('.', ',')} €) synchronisé dans le Cloud Firebase.`,
        testOrder.id
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncStatus('offline');
      setSyncError(getHumanReadableFirestoreError(msg));
      showToastNotice(
        'Échec du test de synchronisation Firebase',
        getHumanReadableFirestoreError(msg),
        '',
        { variant: 'warning', durationMs: 8000 }
      );
    }
  };

  const triggerInstantOrModalCheckout = (method: PaymentMethodType) => {
    if (
      method === 'billetweb' &&
      currentTotal === 0 &&
      currentItems.length > 0 &&
      !currentItems.some(
        (it) => it.product.isSavory || it.formulaSelections?.some((c) => c.isSavory)
      )
    ) {
      const instantOrder: CompletedOrder = {
        id: `ord-${Date.now()}`,
        orderNumber: currentOrderNumber,
        timestamp: new Date().toISOString(),
        items: [...currentItems],
        total: 0,
        module: 'billetterie',
        paymentMethod: 'billetweb',
        splitPayments: [{ method: 'billetweb', amount: 0 }],
        amountTendered: 0,
        changeGiven: 0,
        discountPercent,
        discountAmount,
        discountName: appliedDiscount?.name,
        sellerName: activeSeller.trim() || undefined,
        hasSavory: false,
        isRefunded: false,
        notes: 'Entrée prépayée en ligne via Billetweb',
      };
      handleConfirmPayment(instantOrder);
      showToastNotice(
        `Entrée Billetweb enregistrée (Ticket #${currentOrderNumber})`,
        'Les visiteurs ont été ajoutés aux présents dans le parc.'
      );
      return;
    }
    setPaymentMethod(method);
  };

  // RENDER POS CASH REGISTER TERMINAL (LIGHT THEME)
  return (
    <div className="h-[100dvh] w-full max-w-full bg-slate-100 text-slate-900 flex flex-col font-sans select-none overflow-hidden">
      <OfflineIndicator />
      <TestModeBanner
        isActive={isTestMode}
        onResetSandbox={resetTestSandbox}
        onExitTestMode={exitTestMode}
      />

      {/* POS Top Bar with Live Cloud Sync, Park Attendance & Today's Validated Sales */}
      <PosHeader
        activeModule={activeModule}
        onChangeModule={setActiveModule}
        onOpenKitchen={() => setCurrentMode('kitchen')}
        kitchenOrdersCount={kitchenOrdersCount}
        heldOrdersCount={heldOrders.length}
        todaySalesCount={todayValidatedOrders.length}
        parkVisitorsCount={parkVisitorsCount}
        autoParkEntriesCount={autoParkEntriesCount}
        parkManualDelta={effectiveParkManualDelta}
        onAdjustParkVisitors={handleAdjustParkVisitors}
        onSetExactParkVisitors={handleSetExactParkVisitors}
        onResetParkDelta={handleResetParkDelta}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncTime={lastSyncTime}
        onRefreshSync={() => setSyncRefreshKey((k) => k + 1)}
        onPushLocalToCloud={handlePushLocalToCloud}
        onSendTestOrder={handleSendTestOrder}
        onOpenTodaySales={() => setIsTodaySalesOpen(true)}
        onOpenHeldOrders={() => setIsHeldOrdersOpen(true)}
        onOpenAdmin={() => setPinModalPurpose('admin')}
        onOpenBilletwebScanner={() => setIsBilletwebScannerOpen(true)}
        sellers={sellers}
        activeSeller={activeSeller}
        onChangeActiveSeller={setActiveSeller}
        onAddSeller={handleAddSellerQuick}
        isTestMode={isTestMode}
        onRequestToggleTestMode={handleRequestToggleTestModeFromPos}
      />

      {/* Main Touch Workspace */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Area: Product Grid with 2 distinct parts (Snack vs Billetterie) */}
        <div
          className={`flex-1 flex flex-col h-full overflow-hidden ${
            mobileTab === 'ticket' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <ProductGrid
            products={products}
            categories={categories}
            optionGroups={optionGroups}
            activeModule={activeModule}
            onChangeModule={setActiveModule}
            onAddProduct={handleAddDirectProduct}
            onDecrementProduct={handleDecrementProductFromGrid}
            onRequestOptions={(p) => {
              setEditingCartItemIndex(null);
              setSelectedProductForOptions(p);
            }}
            onRequestFormula={(p) => {
              setEditingCartItemIndex(null);
              setSelectedProductForFormula(p);
            }}
            onOpenCreateSeasonPass={() => setIsCreateSeasonPassPosOpen(true)}
            cartItems={currentItems}
          />
        </div>

        {/* Right Area: Order Ticket */}
        <div
          className={`h-full ${
            mobileTab === 'products' ? 'hidden lg:flex' : 'flex w-full lg:w-auto'
          }`}
        >
          <OrderTicket
            orderNumber={currentOrderNumber}
            items={currentItems}
            discountPercent={discountPercent}
            appliedDiscount={appliedDiscount}
            discounts={discounts}
            paymentMethods={paymentMethods}
            activeModule={activeModule}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onClearOrder={handleClearOrder}
            onSetDiscount={handleSetDiscount}
            onHoldOrder={handleHoldOrder}
            onInitiatePayment={triggerInstantOrModalCheckout}
            onEditItem={handleEditCartItem}
            onUnvalidateBilletwebItem={(_index, item) => {
              if (!item.billetwebBarcode && !item.billetwebAttendeeId) return;
              handleUnvalidateBilletwebTicket({
                id: item.billetwebAttendeeId || '',
                eventId: item.billetwebEventId || '',
                eventName: '',
                barcode: item.billetwebBarcode || '',
                extId: '',
                orderExtId: '',
                ticketName: item.product.name,
                buyerName: item.billetwebBuyerName || 'Visiteur Billetweb',
                buyerEmail: '',
                price: item.billetwebPrice ?? item.product.price,
                used: true,
              });
            }}
          />
        </div>

        {/* Mobile Floating Cart Summary Bar (visible on Carte tab when items are in active ticket) */}
        {mobileTab === 'products' && currentItemsCount > 0 && (
          <div className="lg:hidden absolute left-2.5 right-2.5 bottom-2.5 z-20 bg-slate-950/95 backdrop-blur-md text-white rounded-2xl p-2 pl-3.5 shadow-xl border border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileTab('ticket')}
              className="flex items-center gap-2.5 min-w-0 text-left py-1 cursor-pointer flex-1"
            >
              <span className="min-w-[26px] h-6 px-1.5 rounded-lg bg-amber-400 text-slate-950 font-mono text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                {currentItemsCount}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate tabular-nums">
                  {currentTotal === 0 &&
                  currentItems.every((i) => Boolean(i.billetwebBarcode || i.billetwebAttendeeId))
                    ? `Billetweb (${currentItemsCount} billet${currentItemsCount > 1 ? 's' : ''})`
                    : `${currentTotal.toFixed(2).replace('.', ',')} €`}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Voir / modifier le panier
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (
                  currentTotal === 0 &&
                  currentItems.some((i) => Boolean(i.billetwebBarcode))
                ) {
                  triggerInstantOrModalCheckout('billetweb');
                } else {
                  triggerInstantOrModalCheckout('cb');
                }
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <span>
                {currentTotal === 0 &&
                currentItems.some((i) => Boolean(i.billetwebBarcode))
                  ? 'Valider entrée'
                  : 'Encaisser'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation Bar (4 clean tabs, zero truncation) */}
      <nav
        aria-label="Navigation mobile caisse"
        className="lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center px-1.5 pt-1 pb-1 pb-safe shrink-0 z-30"
      >
        <button
          type="button"
          onClick={() => setMobileTab('products')}
          className={`min-h-[50px] py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'products'
              ? activeModule === 'billetterie'
                ? 'text-indigo-600 font-extrabold bg-indigo-50/70'
                : 'text-amber-700 font-extrabold bg-amber-50/80'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <Grid className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-tight whitespace-nowrap">Carte</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('ticket')}
          className={`relative min-h-[50px] py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            mobileTab === 'ticket'
              ? 'text-amber-700 font-extrabold bg-amber-50/80'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5 shrink-0" />
            {currentItemsCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-mono font-black flex items-center justify-center tabular-nums">
                {currentItemsCount}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-tight whitespace-nowrap tabular-nums">
            {currentItemsCount > 0
              ? currentTotal === 0 &&
                currentItems.every((i) => Boolean(i.billetwebBarcode || i.billetwebAttendeeId))
                ? 'Billetweb'
                : `${currentTotal.toFixed(2).replace('.', ',')} €`
              : 'Panier'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsBilletwebScannerOpen(true)}
          className="min-h-[50px] py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-indigo-600 hover:bg-indigo-50/70 font-bold transition-colors cursor-pointer"
        >
          <QrCode className="w-5 h-5 shrink-0" />
          <span className="text-[10px] leading-tight whitespace-nowrap">Scanette</span>
        </button>

        <button
          type="button"
          onClick={() => setIsTodaySalesOpen(true)}
          className="relative min-h-[50px] py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 font-medium transition-colors cursor-pointer"
        >
          <div className="relative">
            <Receipt className="w-5 h-5 shrink-0 text-emerald-600" />
            {todayValidatedOrders.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-slate-200 text-slate-800 text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                {todayValidatedOrders.length}
              </span>
            )}
          </div>
          <span className="text-[10px] leading-tight whitespace-nowrap">Ventes</span>
        </button>
      </nav>

      {/* Step-by-Step Guided Formula Modal */}
      {selectedProductForFormula && (
        <FormulaWizardModal
          product={selectedProductForFormula}
          allProducts={products}
          optionGroups={optionGroups}
          onClose={() => {
            setSelectedProductForFormula(null);
            setEditingCartItemIndex(null);
          }}
          onConfirm={handleConfirmProductWithFormula}
          initialSelections={
            editingCartItemIndex !== null
              ? currentItems[editingCartItemIndex]?.formulaSelections
              : undefined
          }
          initialOptions={
            editingCartItemIndex !== null
              ? currentItems[editingCartItemIndex]?.selectedOptions
              : undefined
          }
          initialNotes={
            editingCartItemIndex !== null ? currentItems[editingCartItemIndex]?.notes : undefined
          }
          submitLabel={editingCartItemIndex !== null ? 'Enregistrer la formule' : undefined}
        />
      )}

      {/* Modifiers & Options Selection / Edition Modal */}
      {selectedProductForOptions && (
        <ProductOptionsModal
          product={selectedProductForOptions}
          optionGroups={optionGroups}
          isOpen={true}
          onClose={() => {
            setSelectedProductForOptions(null);
            setEditingCartItemIndex(null);
          }}
          onConfirm={handleConfirmProductWithOptions}
          initialSelectedOptions={editingCartItemIndex !== null ? currentItems[editingCartItemIndex]?.selectedOptions : undefined}
          initialNotes={editingCartItemIndex !== null ? currentItems[editingCartItemIndex]?.notes : undefined}
          isEditing={editingCartItemIndex !== null}
        />
      )}

      {/* Payment Processing Modal with Split Payment, ANCV Complement & Mandatory Bipper for Savory */}
      {paymentMethod && (
        <PaymentModal
          isOpen={true}
          onClose={() => setPaymentMethod(null)}
          initialMethod={paymentMethod}
          paymentMethods={paymentMethods}
          total={currentTotal}
          items={currentItems}
          orderNumber={currentOrderNumber}
          discountPercent={discountPercent}
          discountAmount={discountAmount}
          discountName={appliedDiscount?.name}
          module={activeModule}
          ticketConfig={ticketConfig}
          activeSeller={activeSeller}
          onConfirmPayment={handleConfirmPayment}
          onUpdateOrder={handleUpdateOrder}
          onPrintTicket={(order) => setPrintModalOrder(order)}
          onSendInvoice={(order) => setInvoiceModalOrder(order)}
        />
      )}

      {/* Billetweb & Pass Saison Barcode / QR Scanner ("Scanette") Modal */}
      <BilletwebScannerModal
        isOpen={isBilletwebScannerOpen}
        onClose={() => setIsBilletwebScannerOpen(false)}
        onScanCode={handleScanBilletwebBarcode}
        onUnvalidateTicket={handleUnvalidateBilletwebTicket}
        onForceSeasonPassEntry={handleForceSeasonPassEntry}
        recentScans={recentBilletwebScans}
        ticketConfig={ticketConfig}
      />

      {/* POS Billetterie Season Pass Creation Modal (1-year validity + Recto-Verso square card) */}
      <CreateSeasonPassPosModal
        isOpen={isCreateSeasonPassPosOpen}
        onClose={() => setIsCreateSeasonPassPosOpen(false)}
        existingPasses={seasonPasses}
        billetterieProducts={products.filter((p) => p.module === 'billetterie')}
        ticketConfig={ticketConfig}
        onCreatePass={handleCreateSeasonPassFromPos}
      />

      {/* 3 Printers Unified Receipt Modal (Snack, Billetterie, Cuisine) */}
      {printModalOrder && (
        <PrintTicketModal
          order={printModalOrder}
          isOpen={true}
          onClose={() => setPrintModalOrder(null)}
          ticketConfig={ticketConfig}
          printers={printers}
          onOpenInvoice={(order: CompletedOrder) => {
            setPrintModalOrder(null);
            setInvoiceModalOrder(order);
          }}
        />
      )}

      {/* Validated Sales of the Day Modal (Send PDF Invoice, Reprint, Change Payment, Edit Content, Cancel) */}
      <TodaySalesModal
        isOpen={isTodaySalesOpen}
        onClose={() => setIsTodaySalesOpen(false)}
        orders={completedOrders}
        products={products}
        optionGroups={optionGroups}
        paymentMethods={paymentMethods}
        onPrintOrder={(order) => setPrintModalOrder(order)}
        onSendInvoice={(order) => setInvoiceModalOrder(order)}
        onUpdateOrder={handleUpdateOrder}
        onCancelOrder={handleCancelOrder}
      />

      {/* Customer Invoice Email Modal (Official A4 PDF attachment & short email body) */}
      {invoiceModalOrder && (
        <SendInvoiceModal
          order={invoiceModalOrder}
          isOpen={true}
          onClose={() => setInvoiceModalOrder(null)}
          ticketConfig={ticketConfig}
          onInvoiceSent={(inv) => handleInvoiceSentForOrder(invoiceModalOrder, inv)}
        />
      )}

      {/* Parked / Held Tickets Modal */}
      <HeldOrdersModal
        isOpen={isHeldOrdersOpen}
        onClose={() => setIsHeldOrdersOpen(false)}
        heldOrders={heldOrders}
        onResumeOrder={handleResumeOrder}
        onDeleteHeldOrder={handleDeleteHeldOrder}
      />

      {/* Manager PIN Gate Modal for Administration Access & Test Mode Activation */}
      <AdminPinModal
        isOpen={pinModalPurpose !== null}
        securityCode={securityCode}
        title={
          pinModalPurpose === 'test_mode'
            ? 'Activer le Mode Test / Formation'
            : 'Accès Administration'
        }
        subtitle={
          pinModalPurpose === 'test_mode'
            ? 'Saisissez le code PIN responsable pour passer la caisse en mode démonstration'
            : 'Saisissez le code PIN responsable'
        }
        submitLabel={
          pinModalPurpose === 'test_mode' ? 'Activer le Mode Test' : 'Déverrouiller'
        }
        onClose={() => setPinModalPurpose(null)}
        onSuccess={() => {
          const purpose = pinModalPurpose;
          setPinModalPurpose(null);
          if (purpose === 'test_mode') {
            enterTestMode();
          } else {
            setCurrentMode('admin');
          }
        }}
      />

      {/* Floating Live Sync & Scanner Toast Notification */}
      {liveAlert && (
        <div
          className={`fixed left-3 right-3 bottom-20 lg:left-auto lg:right-5 lg:bottom-5 z-50 lg:max-w-md lg:w-full bg-slate-950 text-white rounded-2xl p-3.5 sm:p-4 shadow-2xl border flex items-start gap-3 animate-bounce-subtle ${
            liveAlert.variant === 'warning'
              ? 'border-rose-500/60'
              : 'border-emerald-500/40'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              liveAlert.variant === 'warning'
                ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
            }`}
          >
            {liveAlert.variant === 'warning' ? (
              <AlertTriangle className="w-5 h-5 text-rose-400" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>{liveAlert.title}</span>
            </h4>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
              {liveAlert.message}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              {liveAlert.unvalidateTicket ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = liveAlert.unvalidateTicket!;
                      setLiveAlert(null);
                      await handleUnvalidateBilletwebTicket(target);
                    }}
                    className="px-2.5 py-1 text-[10px] font-black bg-rose-500 hover:bg-rose-400 text-white rounded-md transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Dévalider ce billet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsBilletwebScannerOpen(true);
                      setLiveAlert(null);
                    }}
                    className="px-2.5 py-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors cursor-pointer"
                  >
                    Ouvrir Scanette
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsTodaySalesOpen(true);
                    setLiveAlert(null);
                  }}
                  className="px-2.5 py-1 text-[10px] font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-md transition-colors cursor-pointer"
                >
                  Voir les ventes du jour
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
