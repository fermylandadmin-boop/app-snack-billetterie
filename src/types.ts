export type ProductModule = 'snack' | 'billetterie';

export interface Category {
  id: string;
  name: string;
  module: ProductModule;
  color: string;
  order: number;
  isHidden?: boolean;
}

export interface ProductOption {
  id: string;
  name: string;
  extraPrice: number;
}

export interface ProductOptionGroup {
  id: string;
  name: string;
  module?: ProductModule;
  type: 'single' | 'multiple';
  options: ProductOption[];
}

export interface BundleComponent {
  productId: string;
  productName?: string;
  quantity: number;
}

export interface FormulaStep {
  id: string;
  title: string;
  productIds: string[];
  productSupplements?: Record<string, number>; // Supplément TTC optionnel par ID de produit sur cette étape (ex: { burger: 1.5 })
}

export interface SelectedFormulaChoice {
  stepId: string;
  stepTitle: string;
  productId: string;
  productName: string;
  isSavory?: boolean;
  extraPrice?: number; // Supplément TTC appliqué lors du choix de ce produit dans l'étape
}

export type SnackStockMode = 'auto' | 'no_stock' | 'manual_supply';

export interface Product {
  id: string;
  name: string;
  module: ProductModule;
  categoryId: string;
  price: number;
  vatRate?: number;
  color?: string;
  isAvailable: boolean;
  stock?: number;
  trackStock?: boolean;
  snackStockMode?: SnackStockMode; // 'auto' (suivi caisse) | 'no_stock' (vendu sans décompte, ex: barquette de frites) | 'manual_supply' (paquet/matière compté main hors caisse)
  manualUnit?: string; // ex: 'paquets', 'sacs', 'cartons', 'poches', 'bacs', 'unités'
  linkedSupplyProductId?: string; // ID informatif du paquet/matière en réserve associé (sans décompte auto)
  optionGroupIds?: string[];
  imageUrl?: string;
  isSavory?: boolean; // Plats chauds/salés (déclenche envoi cuisine + bipper)
  isBundle?: boolean; // Formule / Menu composé (composants fixes)
  bundleComponents?: BundleComponent[]; // Ingrédients / articles sous-jacents décomptés du stock
  isFormula?: boolean; // Formule pas à pas avec choix guidé étape par étape
  formulaSteps?: FormulaStep[]; // Étapes de sélection de la formule
  autoAddToShoppingList?: boolean; // Case à cocher pour ajout automatique à la liste de courses
  manualCount?: number; // Comptage à la main pour les paquets / matières non suivis en caisse
  visitorsPerUnit?: number; // Nombre de personnes comptées dans le parc par billet vendu (Billetterie)
}

export interface ParkAttendanceState {
  date: string; // YYYY-MM-DD
  manualDelta: number; // Ajustement manuel (sorties, entrées hors billet, etc.)
  updatedAt: string;
}

export interface VatRateConfig {
  id: string;
  rate: number;
  label: string;
  isDefault?: boolean;
}

export interface InventoryAdjustmentItem {
  productId: string;
  productName: string;
  categoryName?: string;
  oldStock: number;
  newStock: number;
  difference: number;
  isManualCount?: boolean;
}

export interface InventorySession {
  id: string;
  date: string;
  notes?: string;
  items: InventoryAdjustmentItem[];
  totalAdjustedCount: number;
  createdAt: string;
}

export interface StockOutflowRecord {
  id: string;
  date: string;
  productId: string;
  productName: string;
  quantity: number;
  reason: 'casse' | 'perime' | 'consommation' | 'degustation' | 'perte' | 'autre' | string;
  reasonDetail?: string;
  authorizedByCode: boolean;
  createdAt: string;
}

export interface SelectedOption {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  extraPrice: number;
}

export interface OrderItem {
  product: Product;
  quantity: number;
  selectedOptions?: SelectedOption[];
  formulaSelections?: SelectedFormulaChoice[];
  notes?: string;
  // Billetweb scanned ticket metadata (when added via Scanette)
  billetwebAttendeeId?: string;
  billetwebEventId?: string;
  billetwebBarcode?: string;
  billetwebBuyerName?: string;
  billetwebValidated?: boolean;
  billetwebPrice?: number;
  // Pass Saison scanned entrance metadata
  seasonPassId?: string;
  seasonPassNumber?: string;
  seasonPassHolderName?: string;
}

export interface SeasonPassVisit {
  id: string;
  timestamp: string; // ISO string
  sellerName?: string;
  orderId?: string;
}

export interface SeasonPass {
  id: string;
  passNumber: string; // ex: PS-2026-0001
  qrPayload: string; // ex: PARC_PASS:PS-2026-0001
  firstName: string;
  lastName: string;
  photoUrl?: string; // Compressed square JPEG data URL
  seasonYear?: number; // ex: 2026, 2027 (Année / saison de validité du pass)
  seasonLabel?: string; // ex: SAISON 2026, SAISON 2027
  tariffId?: string; // ID du tarif Pass Saison associé
  tariffName?: string; // Libellé du tarif Pass Saison (ex: Pass Saison Adulte)
  tariffPrice?: number; // Tarif TTC associé
  validFrom?: string; // YYYY-MM-DD (Date de début de validité)
  validUntil?: string; // YYYY-MM-DD (Date de fin de saison)
  status: 'active' | 'suspended' | 'expired';
  visits: SeasonPassVisit[];
  createdAt: string;
  notes?: string;
}

export interface BilletwebScannedTicket {
  id: string;
  eventId: string;
  eventName: string;
  barcode: string;
  extId: string;
  orderExtId: string;
  ticketName: string;
  buyerName: string;
  buyerEmail: string;
  price: number;
  used: boolean;
  usedDate?: string;
  lane?: string;
}

export type PaymentMethodType = 'cb' | 'especes' | 'resto' | 'ancv' | 'billetweb' | 'pass_saison' | 'autre' | string;

export interface PaymentMethodConfig {
  id: string;
  name: string;
  isEnabled: boolean;
  requiresChangeCalc?: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  category?: string; // ex: Boissons, Boulangerie, Surgelés, etc.
  notes?: string;
  deliveryDays?: string; // ex: Mardi & Vendredi
  minOrderAmount?: number;
}

export interface DeliveryItem {
  productId: string;
  productName: string;
  quantityReceived: number;
  unitCost?: number;
}

export interface Delivery {
  id: string;
  date: string; // ISO or YYYY-MM-DD
  supplierId?: string;
  supplierName: string;
  invoiceOrNoteNumber?: string; // N° de bon de livraison / Facture
  items: DeliveryItem[];
  totalCost?: number;
  notes?: string;
  createdAt: string;
}

export interface ShoppingListItem {
  id: string;
  productId?: string;
  productName: string;
  supplierId?: string;
  supplierName?: string;
  quantityNeeded: number;
  unit?: string; // ex: "unités", "cartons", "packs"
  isPurchased?: boolean;
  notes?: string;
  orderedAt?: string; // Date à laquelle l'article a été commandé
}

export interface PredefinedDiscount {
  id: string;
  name: string;
  type: 'percent' | 'fixed'; // % ou €
  value: number; // valeur en % ou en €
  isEnabled?: boolean;
}

export interface PaymentSplit {
  method: PaymentMethodType;
  amount: number;
}

export type KitchenStatus = 'pending' | 'preparing' | 'ready' | 'delivered';

export interface CompletedOrder {
  id: string;
  orderNumber: number;
  timestamp: string; // ISO string
  items: OrderItem[];
  total: number;
  module?: ProductModule;
  paymentMethod: PaymentMethodType | 'mixte';
  splitPayments?: PaymentSplit[];
  amountTendered?: number;
  changeGiven?: number;
  discountPercent?: number;
  discountAmount?: number;
  discountName?: string;
  sellerName?: string; // Nom du vendeur / équipier ayant encaissé la vente
  pagerNumber?: string; // N° de bipper obligatoire pour le salé
  hasSavory?: boolean; // Contient au moins un plat salé
  kitchenStatus?: KitchenStatus;
  kitchenReadyAt?: string;
  isRefunded?: boolean;
  notes?: string;
  // Informations de facturation client (Facture PDF envoyée)
  invoiceNumber?: string;
  invoiceCustomerFirstName?: string;
  invoiceCustomerLastName?: string;
  invoiceCustomerName?: string;
  invoiceCustomerEmail?: string;
  invoiceCustomerAddress?: string;
  invoiceSentAt?: string;
}

export interface HeldOrder {
  id: string;
  orderNumber: number;
  items: OrderItem[];
  discountPercent: number;
  discountAmount?: number;
  discountName?: string;
  sellerName?: string;
  timestamp: string;
  module?: ProductModule;
  pagerNumber?: string;
}

export type AppViewMode = 'pos' | 'kitchen' | 'admin';

export type PrinterTarget = 'snack' | 'billetterie' | 'kitchen';

export interface PrinterDeviceConfig {
  id: PrinterTarget;
  name: string;
  role: string;
  type: 'browser' | 'network' | 'bluetooth';
  paperWidth: '80mm' | '58mm';
  ipAddress?: string;
  port?: number;
  cutPaper?: boolean;
  openCashDrawer?: boolean;
  isEnabled: boolean;
  autoPrintOnSale: boolean;
}

export interface TicketCustomizationConfig {
  storeName: string;
  headerSubtitle: string;
  address: string;
  phone: string;
  email: string;
  siret: string;
  tvaNumber: string;
  website: string;
  footerMessage: string;
  showVatDetails: boolean;
  showBarcode: boolean;
  showOrderNumberBig: boolean;
  paperWidth: '80mm' | '58mm';
  // Kitchen specific
  kitchenShowBipperBig: boolean;
  kitchenShowTime: boolean;
  kitchenShowNotes: boolean;
  kitchenTicketCopies: number;
  // Billetterie specific
  ticketValidityDays: number;
  ticketShowQrCode: boolean;
  ticketLegalMention: string;
  // Facture A4 & Envoi Email Automatique
  invoiceTitle?: string;
  invoicePrefix?: string;
  invoiceCompanyName?: string;
  invoiceIntroText?: string;
  invoicePaymentTerms?: string;
  invoiceLegalMentions?: string;
  invoiceBankDetails?: string;
  invoiceFooterText?: string;
  invoiceAccentColor?: string;
  invoiceLogoUrl?: string;
  invoiceShowVatBreakdown?: boolean;
  invoiceEmailSenderName?: string;
  invoiceEmailReplyTo?: string;
  invoiceEmailBcc?: string;
  invoiceEmailSubjectTemplate?: string;
  invoiceEmailBodyTemplate?: string;
  invoiceAutoSendOnCheckout?: boolean;
  invoiceEmailProvider?: 'auto' | 'brevo' | 'gmail_oauth';
  // Liaison Billetweb & Scanette
  billetwebEnabled?: boolean;
  billetwebGlobalScannerListener?: boolean;
  billetwebValidationTiming?: 'on_scan' | 'on_checkout';
  billetwebCartPriceMode?: 'zero_prepaid' | 'ticket_price';
  billetwebDefaultVisitorsPerTicket?: number;
  // Filtrage journalier & Calendrier programmé des événements / billets Billetweb acceptés
  billetwebRestrictionMode?: 'all' | 'custom';
  billetwebAcceptedEventIds?: string[];
  billetwebAcceptedTicketKeys?: string[];
  billetwebScheduleByDate?: Record<string, BilletwebDayRule>;
  // Paramètres Saison & Personnalisation Carte Pass Saison / Annuel (Fin de saison par année, Couleurs, Logo & Conditions au verso)
  seasonPassEndDate?: string; // YYYY-MM-DD — Date de fin de la saison courante
  seasonPassEndDatesByYear?: Record<string, string>; // Dates de fin de saison par année (ex: { "2026": "2026-11-15", "2027": "2027-11-15" })
  seasonPassSeasonLabel?: string; // ex: "SAISON 2026"
  seasonPassCardTitle?: string;
  seasonPassPrimaryColor?: string;
  seasonPassAccentColor?: string;
  seasonPassHeaderTextColor?: string;
  seasonPassBodyBgColor?: string;
  seasonPassLogoUrl?: string;
  seasonPassTermsTitle?: string;
  seasonPassTermsText?: string;
}

export interface BilletwebDayRule {
  mode: 'all' | 'custom';
  acceptedEventIds: string[];
  acceptedTicketKeys: string[];
  label?: string;
  updatedAt?: string;
}

export interface BilletwebCatalogTicketType {
  key: string; // `${eventId}::${name}`
  tariffId?: string;
  eventId: string;
  eventName: string;
  name: string;
  price: number;
  totalCount: number;
  validCount: number;
  usedCount: number;
}

export interface BilletwebCatalogEvent {
  id: string;
  name: string;
  totalTickets: number;
  validTickets: number;
  usedTickets: number;
  ticketTypes: BilletwebCatalogTicketType[];
}

export interface InvoiceDetails {
  invoiceNumber: string;
  orderId: string;
  customerFirstName?: string;
  customerLastName?: string;
  customerName: string;
  customerEmail: string;
  customerAddress?: string;
  notes?: string;
  customEmailBody?: string;
  sentAt?: string;
}

export type PrintJobStatus = 'pending' | 'printing' | 'printed' | 'error';

export interface PrintJob {
  id: string;
  target: PrinterTarget | 'test';
  printerName: string;
  printerIp: string;
  printerPort: number;
  paperWidth: '80mm' | '58mm';
  escposBase64: string;
  orderNumber?: number;
  orderId?: string;
  status: PrintJobStatus;
  errorMessage?: string;
  createdAt: string;
  printedAt?: string;
}

export interface PrintBridgeStatus {
  id: string;
  bridgeName: string;
  status: 'online' | 'offline';
  hostInfo?: string;
  lastSeenAt: string;
  jobsPrinted?: number;
}
