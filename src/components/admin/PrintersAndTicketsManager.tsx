import React, { useState } from 'react';
import { TicketCustomizationConfig, PrinterDeviceConfig, PrinterTarget, CompletedOrder } from '../../types';
import { 
  Printer, 
  Settings2, 
  Sliders, 
  Check, 
  Save, 
  HelpCircle, 
  Tablet, 
  Monitor, 
  Wifi, 
  Bluetooth, 
  Eye, 
  Flame, 
  Ticket, 
  Utensils, 
  Sparkles,
  RefreshCw,
  FileText
} from 'lucide-react';
import { 
  generateSnackTicketHtml, 
  generateBilletterieTicketHtml, 
  generateKitchenTicketHtml, 
  triggerPrintContent 
} from '../../utils/printUtils';

interface PrintersAndTicketsManagerProps {
  config: TicketCustomizationConfig;
  printers: PrinterDeviceConfig[];
  sampleOrder?: CompletedOrder;
  onSaveConfig: (config: TicketCustomizationConfig) => void;
  onSavePrinters?: (printers: PrinterDeviceConfig[]) => void;
  onUpdatePrinter?: (printerId: string, updates: Partial<PrinterDeviceConfig>) => void;
}

export const PrintersAndTicketsManager: React.FC<PrintersAndTicketsManagerProps> = ({
  config,
  printers,
  sampleOrder,
  onSaveConfig,
  onSavePrinters,
  onUpdatePrinter,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'printers' | 'customize' | 'guide'>('printers');

  // Form state for ticket customization
  const [formData, setFormData] = useState<TicketCustomizationConfig>(config);
  const [localPrinters, setLocalPrinters] = useState<PrinterDeviceConfig[]>(printers);
  const [previewTarget, setPreviewTarget] = useState<PrinterTarget>('snack');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Mock demo order for preview & test prints
  const mockOrder: CompletedOrder = sampleOrder || {
    id: 'demo-print-order',
    orderNumber: 108,
    timestamp: new Date().toISOString(),
    module: previewTarget === 'billetterie' ? 'billetterie' : 'snack',
    paymentMethod: 'cb',
    total: previewTarget === 'billetterie' ? 32.50 : 16.50,
    pagerNumber: '14',
    hasSavory: true,
    discountAmount: 2.00,
    discountName: 'Remise Partenaire',
    items: previewTarget === 'billetterie' ? [
      {
        product: {
          id: 'billet-adulte',
          name: 'Billet Entrée Adulte (Journée)',
          price: 15.00,
          module: 'billetterie',
          categoryId: 'entrees',
          isAvailable: true,
          trackStock: false
        },
        quantity: 2
      },
      {
        product: {
          id: 'billet-enfant',
          name: 'Billet Enfant (-12 ans)',
          price: 9.50,
          module: 'billetterie',
          categoryId: 'entrees',
          isAvailable: true,
          trackStock: false
        },
        quantity: 1
      }
    ] : [
      {
        product: {
          id: 'f-dej',
          name: 'Burger Gourmand du Parc',
          price: 10.50,
          module: 'snack',
          categoryId: 'chaud',
          isAvailable: true,
          isSavory: true,
          trackStock: true,
          stock: 18
        },
        quantity: 1,
        selectedOptions: [
          { groupId: 'opt-cuisson', groupName: 'Cuisson', optionId: 'c-apoint', optionName: 'À point', extraPrice: 0 },
          { groupId: 'opt-sauces', groupName: 'Sauce', optionId: 's-burger', optionName: 'Sauce Burger maison', extraPrice: 0.50 }
        ],
        notes: 'Sans oignons s\'il vous plaît'
      },
      {
        product: {
          id: 'coca-33',
          name: 'Coca-Cola Frais 33cl',
          price: 3.50,
          module: 'snack',
          categoryId: 'boissons',
          isAvailable: true,
          trackStock: true,
          stock: 45
        },
        quantity: 2
      }
    ]
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    if (onSavePrinters) {
      onSavePrinters(localPrinters);
    }
    if (onUpdatePrinter) {
      localPrinters.forEach(p => onUpdatePrinter(p.id, p));
    }
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleTestPrint = (target: PrinterTarget) => {
    let html = '';
    if (target === 'billetterie') {
      html = generateBilletterieTicketHtml(mockOrder, formData);
    } else if (target === 'kitchen') {
      html = generateKitchenTicketHtml(mockOrder, formData);
    } else {
      html = generateSnackTicketHtml(mockOrder, formData);
    }
    triggerPrintContent(html, `Test_Print_${target.toUpperCase()}`);
  };

  const handlePrinterChange = (index: number, updates: Partial<PrinterDeviceConfig>) => {
    setLocalPrinters(prev => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const getPreviewHtml = () => {
    if (previewTarget === 'billetterie') return generateBilletterieTicketHtml(mockOrder, formData);
    if (previewTarget === 'kitchen') return generateKitchenTicketHtml(mockOrder, formData);
    return generateSnackTicketHtml(mockOrder, formData);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Printer className="w-5 h-5 text-amber-500" />
            <span>Gestion des 3 Imprimantes &amp; Tickets</span>
          </h2>
          <p className="text-xs text-slate-500">
            Configurez vos 3 imprimantes (Snack, Billetterie, Cuisine), personnalisez vos tickets et suivez le guide d'impression
          </p>
        </div>

        {/* Sub-tab navigation */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('printers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'printers'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Les 3 Imprimantes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('customize')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'customize'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Personnaliser le Ticket</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('guide')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'guide'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guide d'impression</span>
          </button>
        </div>
      </div>

      {/* Save Success Alert */}
      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>Modifications des imprimantes et modèles de tickets enregistrées avec succès !</span>
        </div>
      )}

      {/* ===================== VIEW 1: LES 3 IMPRIMANTES ===================== */}
      {activeSubTab === 'printers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {localPrinters.map((p, idx) => {
              const isSnack = p.id === 'snack';
              const isBilletterie = p.id === 'billetterie';
              const isKitchen = p.id === 'kitchen';

              return (
                <div 
                  key={p.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          isKitchen ? 'bg-rose-50 text-rose-600' : isBilletterie ? 'bg-indigo-50 text-indigo-600' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {isKitchen ? <Flame className="w-5 h-5" /> : isBilletterie ? <Ticket className="w-5 h-5" /> : <Utensils className="w-5 h-5" />}
                        </div>
                        <div>
                          <span className="text-[10px] font-mono font-bold text-slate-400 uppercase block">
                            Imprimante {idx + 1}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">{p.name}</h4>
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {p.isEnabled ? 'Active' : 'Désactivée'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 leading-snug">
                      {p.role}
                    </p>

                    <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <label className="text-slate-500 block text-[11px] font-medium">Type de liaison :</label>
                        <select
                          value={p.type}
                          onChange={(e) => handlePrinterChange(idx, { type: e.target.value as any })}
                          className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800 font-medium"
                        >
                          <option value="browser">Navigateur Web / Boîte de dialogue / AirPrint</option>
                          <option value="network">Imprimante Réseau (Ethernet / Wi-Fi IP)</option>
                          <option value="bluetooth">Bluetooth ESC/POS direct</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-500 block text-[11px] font-medium">Largeur bobine papier :</label>
                        <select
                          value={p.paperWidth}
                          onChange={(e) => handlePrinterChange(idx, { paperWidth: e.target.value as any })}
                          className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800 font-medium"
                        >
                          <option value="80mm">80 mm (Standard Caisse &amp; KDS)</option>
                          <option value="58mm">58 mm (Bobine compacte)</option>
                        </select>
                      </div>

                      <label className="flex items-center gap-2 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.autoPrintOnSale}
                          onChange={(e) => handlePrinterChange(idx, { autoPrintOnSale: e.target.checked })}
                          className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                        />
                        <span className="text-[11px] font-medium text-slate-700">
                          Impression automatique dès validation de la vente
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleTestPrint(p.id)}
                      className="w-full py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Printer className="w-3.5 h-3.5 text-amber-400" />
                      <span>Tester l'impression</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Routage automatique par poste de travail :</strong>
              Lors d'une commande au <strong>Snack</strong>, le ticket client est généré pour l'Imprimante 1. Si la commande comporte des plats salés (burgers, crêpes...), le bon de préparation est automatiquement envoyé à l'<strong>Imprimante Cuisine (KDS)</strong> avec le numéro de bipper. Lors d'une vente en <strong>Billetterie</strong>, le billet d'entrée avec QR code est envoyé à l'Imprimante 2.
            </div>
          </div>
        </div>
      )}

      {/* ===================== VIEW 2: PERSONNALISATION DU TICKET ===================== */}
      {activeSubTab === 'customize' && (
        <form onSubmit={handleSaveAll} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Form Fields */}
            <div className="lg:col-span-7 space-y-5">
              {/* Card 1: Coordonnées & En-tête */}
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  1. En-tête &amp; Coordonnées de l'établissement
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Nom de l'établissement / Parc :</label>
                    <input
                      type="text"
                      value={formData.storeName}
                      onChange={(e) => setFormData({ ...formData, storeName: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Sous-titre d'en-tête :</label>
                    <input
                      type="text"
                      value={formData.headerSubtitle}
                      onChange={(e) => setFormData({ ...formData, headerSubtitle: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Adresse physique :</label>
                    <input
                      type="text"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Téléphone contact :</label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Email contact :</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Numéro SIRET légal :</label>
                    <input
                      type="text"
                      value={formData.siret}
                      onChange={(e) => setFormData({ ...formData, siret: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">N° TVA intracommunautaire :</label>
                    <input
                      type="text"
                      value={formData.tvaNumber}
                      onChange={(e) => setFormData({ ...formData, tvaNumber: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Pied de page & Options */}
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Bas de ticket &amp; Options d'affichage
                </h3>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Message de courtoisie (Pied de ticket) :</label>
                    <input
                      type="text"
                      value={formData.footerMessage}
                      onChange={(e) => setFormData({ ...formData, footerMessage: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Site internet affiché :</label>
                    <input
                      type="text"
                      value={formData.website}
                      onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer p-2 bg-slate-50 rounded-xl hover:bg-slate-100">
                      <input
                        type="checkbox"
                        checked={formData.showVatDetails}
                        onChange={(e) => setFormData({ ...formData, showVatDetails: e.target.checked })}
                        className="rounded text-amber-500 focus:ring-0"
                      />
                      <span className="font-medium text-slate-800">Afficher ventilation TVA (HT/TTC)</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer p-2 bg-slate-50 rounded-xl hover:bg-slate-100">
                      <input
                        type="checkbox"
                        checked={formData.showBarcode}
                        onChange={(e) => setFormData({ ...formData, showBarcode: e.target.checked })}
                        className="rounded text-amber-500 focus:ring-0"
                      />
                      <span className="font-medium text-slate-800">Afficher code-barres ticket</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Card 3: Réglages Cuisine & Billetterie */}
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  3. Spécificités Cuisine (Bon KDS) &amp; Billetterie
                </h3>

                <div className="space-y-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer p-2 bg-slate-50 rounded-xl">
                    <input
                      type="checkbox"
                      checked={formData.kitchenShowBipperBig}
                      onChange={(e) => setFormData({ ...formData, kitchenShowBipperBig: e.target.checked })}
                      className="rounded text-amber-500 focus:ring-0"
                    />
                    <span className="font-bold text-slate-800">Afficher le N° de bipper en caractères géants sur le bon cuisine</span>
                  </label>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">Mentions légales imprimées sur les billets d'entrée :</label>
                    <textarea
                      rows={2}
                      value={formData.ticketLegalMention}
                      onChange={(e) => setFormData({ ...formData, ticketLegalMention: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 resize-none focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <button
                type="submit"
                className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Enregistrer la configuration des tickets</span>
              </button>
            </div>

            {/* Right Column: Live Interactive Receipt Preview */}
            <div className="lg:col-span-5 space-y-3">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 sticky top-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-amber-600" />
                    <span>Aperçu interactif en direct</span>
                  </span>

                  {/* Switch preview target */}
                  <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPreviewTarget('snack')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        previewTarget === 'snack' ? 'bg-amber-400 text-slate-950' : 'text-slate-500'
                      }`}
                    >
                      Snack
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTarget('billetterie')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        previewTarget === 'billetterie' ? 'bg-amber-400 text-slate-950' : 'text-slate-500'
                      }`}
                    >
                      Billet
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTarget('kitchen')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        previewTarget === 'kitchen' ? 'bg-amber-400 text-slate-950' : 'text-slate-500'
                      }`}
                    >
                      Cuisine
                    </button>
                  </div>
                </div>

                {/* Embedded preview frame */}
                <div className="bg-white p-3 rounded-xl border border-slate-300 shadow-inner flex justify-center">
                  <iframe
                    srcDoc={getPreviewHtml()}
                    title="Live Preview"
                    className="w-full h-[520px] bg-white border-0 overflow-y-auto"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleTestPrint(previewTarget)}
                  className="w-full py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Imprimer cet aperçu ({previewTarget.toUpperCase()})</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ===================== VIEW 3: GUIDE D'INSTALLATION & EXPLICATIONS ===================== */}
      {activeSubTab === 'guide' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Guide Complet : Comment imprimer depuis le site web ou depuis une tablette
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Voici les différentes méthodes simples et fiables pour connecter vos 3 imprimantes de caisse thermique (Epson, Star Micronics, Munbyn, Xprinter...)
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-700 leading-relaxed">
              {/* Method 1: PC / Mac */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">1. Depuis un ordinateur (PC Windows / Mac / Linux)</h4>
                </div>

                <ul className="space-y-2 list-disc pl-4 text-slate-600">
                  <li>
                    <strong>Impression standard du navigateur</strong> : Lorsque vous cliquez sur « Imprimer », la boîte de dialogue d'impression de votre navigateur s'ouvre automatiquement. Sélectionnez votre imprimante thermique (ex: <em>Epson TM-T20</em>).
                  </li>
                  <li>
                    <strong>Impression 1-Clic Silencieuse (Mode Kiosk)</strong> : Pour imprimer instantanément sans fenêtre de confirmation à chaque ticket, lancez Google Chrome avec le paramètre :<br />
                    <code className="bg-white px-2 py-1 rounded border border-slate-300 font-mono text-[11px] block mt-1 text-slate-900">--kiosk --kiosk-printing</code>
                  </li>
                  <li>
                    <strong>Format de papier</strong> : Réglez la taille de papier sur <strong>80 mm x 297 mm</strong> (ou 58 mm) et désactivez les « Marges » dans les options de la boîte de dialogue.
                  </li>
                </ul>
              </div>

              {/* Method 2: Tablette iPad & Android */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold">
                    <Tablet className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">2. Depuis une tablette (iPad ou Android)</h4>
                </div>

                <ul className="space-y-2 list-disc pl-4 text-slate-600">
                  <li>
                    <strong>iPad (Apple iOS / Safari)</strong> : Utilisez des imprimantes compatibles <strong>AirPrint</strong> (ex: Star mC-Print3, Epson TM-m30II). Cliquez sur « Imprimer » et l'iPad envoie le ticket sans aucun pilote nécessaire.
                  </li>
                  <li>
                    <strong>Tablette Android (Chrome)</strong> : Deux options très simples :
                    <ul className="list-circle pl-4 mt-1 space-y-1">
                      <li>Soit via le service d'impression Android natif en Wi-Fi / Réseau local.</li>
                      <li>Soit via une application passerelle ESC/POS comme <strong>RawBT</strong> ou <strong>PrintHand</strong>, qui capte l'impression web et l'envoie en Bluetooth ou USB OTG direct.</li>
                    </ul>
                  </li>
                </ul>
              </div>

              {/* Method 3: Multi-printer setup */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                    <Wifi className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">3. Comment gérer vos 3 imprimantes séparées ?</h4>
                </div>

                <p className="text-slate-600">
                  Chaque imprimante est reliée au réseau local ou au terminal dédié :
                </p>
                <ul className="space-y-1.5 list-disc pl-4 text-slate-600">
                  <li><strong>Imprimante 1 (Snack)</strong> : branchée sur le poste d'encaissement Snack.</li>
                  <li><strong>Imprimante 2 (Billetterie)</strong> : branchée sur le poste d'accueil Billetterie.</li>
                  <li><strong>Imprimante 3 (Cuisine)</strong> : imprimante réseau (Ethernet RJ45 ou Wi-Fi) placée sur le passe-plat en cuisine. Elle peut imprimer les bons depuis la tablette de caisse ou directement depuis l'écran KDS Cuisine.</li>
                </ul>
              </div>

              {/* Method 4: Factures par email */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">4. Factures légales dématérialisées (Zéro papier)</h4>
                </div>

                <p className="text-slate-600">
                  Pour les clients qui demandent une facture officielle pour leur entreprise ou association :
                </p>
                <ul className="space-y-1.5 list-disc pl-4 text-slate-600">
                  <li>Cliquez sur <strong>« Envoyer facture par mail »</strong> lors du paiement ou dans l'historique des ventes.</li>
                  <li>Saisissez l'adresse email et le nom de l'entreprise.</li>
                  <li>Le logiciel prépare l'email prêt à partir avec toutes les mentions légales obligatoires (SIRET, ventilation TVA, N° de facture).</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
