import { TicketCustomizationConfig, PrinterDeviceConfig } from '../types';

export const DEFAULT_TICKET_CONFIG: TicketCustomizationConfig = {
  storeName: "FERMYLAND",
  headerSubtitle: "Snack Gourmand & Billetterie Officielle",
  address: "123 Route des Grands Pins, 33000 Bordeaux",
  phone: "05 56 12 34 56",
  email: "fermyland.admin@gmail.com",
  siret: "839 201 445 00018",
  tvaNumber: "FR 48 839201445",
  website: "www.fermyland.fr",
  footerMessage: "Merci pour votre visite et à très bientôt à FERMYLAND !",
  showVatDetails: true,
  showBarcode: true,
  showOrderNumberBig: true,
  paperWidth: '80mm',
  // Configuration spécifique Cuisine
  kitchenShowBipperBig: true,
  kitchenShowTime: true,
  kitchenShowNotes: true,
  kitchenTicketCopies: 1,
  // Configuration spécifique Billetterie
  ticketValidityDays: 1,
  ticketShowQrCode: true,
  ticketLegalMention: "Billet valable pour la date d'émission. Non échangeable, non remboursable.",
  // Configuration spécifique Facture A4 & Email Automatique
  invoiceTitle: "FACTURE ACQUITTÉE",
  invoicePrefix: "FACT-",
  invoiceCompanyName: "FERMYLAND",
  invoiceLogoUrl: "",
  invoiceIntroText: "Nous vous remercions pour votre visite. Voici le détail officiel de vos prestations :",
  invoicePaymentTerms: "Facture acquittée comptant le jour de la prestation — Aucun escompte pour paiement anticipé.",
  invoiceLegalMentions:
    "En cas de retard de paiement par un professionnel, pénalité égale à 3 fois le taux d'intérêt légal et indemnité forfaitaire de recouvrement de 40 € (Art. L441-10 du Code de commerce).",
  invoiceBankDetails: "",
  invoiceFooterText: "Merci de votre confiance et à très bientôt à FERMYLAND !",
  invoiceAccentColor: "#d97706",
  invoiceShowVatBreakdown: true,
  invoiceEmailSenderName: "Facturation FERMYLAND",
  invoiceEmailReplyTo: "fermyland.admin@gmail.com",
  invoiceEmailBcc: "",
  invoiceEmailSubjectTemplate: "Votre facture {numero_facture} - {nom_parc}",
  invoiceEmailBodyTemplate:
    "Bonjour {client},\n\nVeuillez trouver ci-joint votre facture acquittée N° {numero_facture} d'un montant de {total} € TTC relative à votre passage du {date} à {nom_parc}.\n\nNous vous remercions chaleureusement pour votre venue !\n\nCordialement,\nL'équipe {nom_parc}",
  invoiceAutoSendOnCheckout: true,
  invoiceEmailProvider: 'auto',
  // Configuration Liaison Billetweb & Scanette
  billetwebEnabled: true,
  billetwebGlobalScannerListener: true,
  billetwebValidationTiming: 'on_scan',
  billetwebCartPriceMode: 'zero_prepaid',
  billetwebDefaultVisitorsPerTicket: 1,
  billetwebRestrictionMode: 'all',
  billetwebAcceptedEventIds: [],
  billetwebAcceptedTicketKeys: [],
  billetwebScheduleByDate: {},
  // Paramètres de fin de saison & Personnalisation Carte Pass Saison (Recto + Verso à plier et plastifier)
  seasonPassEndDate: `${new Date().getFullYear()}-12-31`,
  seasonPassSeasonLabel: `SAISON ${new Date().getFullYear()}`,
  seasonPassCardTitle: 'PASS SAISON NOMINATIF',
  seasonPassPrimaryColor: '#0f172a',
  seasonPassAccentColor: '#f59e0b',
  seasonPassHeaderTextColor: '#ffffff',
  seasonPassBodyBgColor: '#ffffff',
  seasonPassLogoUrl: '',
  seasonPassTermsTitle: 'CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON',
  seasonPassTermsText:
    "1. Pass strictement nominatif et personnel, muni d'une photographie d'identité obligatoire. Non cessible, non échangeable et non remboursable.\n2. Valable uniquement pour la saison en cours jusqu'à la date de fermeture de saison paramétrée par le parc (arrêt automatique du scan en fin de saison).\n3. Présentation obligatoire de la carte plastifiée à chaque entrée au parc pour contrôle par scan du QR Code.\n4. Toute fraude, prêt à un tiers ou non-respect du règlement intérieur entraîne la suspension immédiate du pass sans indemnité.\n5. En cas de perte ou de vol, merci de prévenir immédiatement l'accueil de la billetterie.",
};

/**
 * Replaces exact legacy factory placeholder strings ("PARC DE LOISIRS & D'ATTRACTIONS",
 * "contact@parcdeloisirs.fr", etc.) with FERMYLAND defaults without overwriting any
 * genuine user-entered values.
 */
export function normalizeLegacyParkDefaults(
  config: TicketCustomizationConfig
): { config: TicketCustomizationConfig; migrated: boolean } {
  let migrated = false;
  const next: TicketCustomizationConfig = { ...config };

  if (next.storeName === "PARC DE LOISIRS & D'ATTRACTIONS") {
    next.storeName = DEFAULT_TICKET_CONFIG.storeName;
    migrated = true;
  }
  if (next.invoiceCompanyName === "PARC DE LOISIRS & D'ATTRACTIONS SAS") {
    next.invoiceCompanyName = DEFAULT_TICKET_CONFIG.invoiceCompanyName;
    migrated = true;
  }
  if (next.invoiceEmailSenderName === "Facturation Parc de Loisirs") {
    next.invoiceEmailSenderName = DEFAULT_TICKET_CONFIG.invoiceEmailSenderName;
    migrated = true;
  }
  if (next.invoiceFooterText === "Merci de votre confiance et à très bientôt au Parc !") {
    next.invoiceFooterText = DEFAULT_TICKET_CONFIG.invoiceFooterText;
    migrated = true;
  }
  if (next.email === "contact@parcdeloisirs.fr") {
    next.email = DEFAULT_TICKET_CONFIG.email;
    migrated = true;
  }
  if (next.invoiceEmailReplyTo === "contact@parcdeloisirs.fr") {
    next.invoiceEmailReplyTo = DEFAULT_TICKET_CONFIG.invoiceEmailReplyTo;
    migrated = true;
  }
  if (next.website === "www.parcdeloisirs.fr") {
    next.website = DEFAULT_TICKET_CONFIG.website;
    migrated = true;
  }

  return { config: next, migrated };
}

export const DEFAULT_PRINTERS: PrinterDeviceConfig[] = [
  {
    id: 'snack',
    name: 'Imprimante Caisse Snack',
    role: 'Tickets clients et additions du Snack / Bar',
    type: 'browser',
    paperWidth: '80mm',
    port: 9100,
    cutPaper: true,
    openCashDrawer: false,
    isEnabled: true,
    autoPrintOnSale: false,
  },
  {
    id: 'billetterie',
    name: 'Imprimante Billetterie',
    role: "Billets d'entrée avec QR code et Pass Journée",
    type: 'browser',
    paperWidth: '80mm',
    port: 9100,
    cutPaper: true,
    openCashDrawer: false,
    isEnabled: true,
    autoPrintOnSale: false,
  },
  {
    id: 'kitchen',
    name: 'Imprimante Cuisine / KDS',
    role: 'Bons de commande salée, cuissons & n° de bipper',
    type: 'browser',
    paperWidth: '80mm',
    port: 9100,
    cutPaper: true,
    openCashDrawer: false,
    isEnabled: true,
    autoPrintOnSale: true,
  },
];
