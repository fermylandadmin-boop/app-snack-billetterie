import React, { useState, useEffect } from 'react';
import {
  TicketCustomizationConfig,
  PrinterDeviceConfig,
  PrinterTarget,
  CompletedOrder,
  PrintBridgeStatus,
  PrintJob,
} from '../../types';
import {
  Printer,
  Sliders,
  Check,
  Save,
  HelpCircle,
  Tablet,
  Monitor,
  Wifi,
  Eye,
  Flame,
  Ticket,
  Utensils,
  Sparkles,
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Radio,
  Network,
  Clock,
  Smartphone,
} from 'lucide-react';
import {
  generateSnackTicketHtml,
  generateBilletterieTicketHtml,
  generateKitchenTicketHtml,
} from '../../utils/printUtils';
import {
  clearFinishedPrintJobs,
  dispatchPrintForTarget,
  isBridgeOnline,
  isValidPrivateLanIp,
  subscribeToPrintBridges,
  subscribeToPrintJobs,
} from '../../services/printBridgeService';
import { FIREBASE_CONFIG_SUMMARY } from '../../firebase';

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

  const [formData, setFormData] = useState<TicketCustomizationConfig>(config);
  const [localPrinters, setLocalPrinters] = useState<PrinterDeviceConfig[]>(printers);
  const [previewTarget, setPreviewTarget] = useState<PrinterTarget>('snack');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [printersDirty, setPrintersDirty] = useState(false);

  // Silent Wi-Fi Bridge live state
  const [bridges, setBridges] = useState<PrintBridgeStatus[]>([]);
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [testingTarget, setTestingTarget] = useState<PrinterTarget | null>(null);
  const [testFeedback, setTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    setFormData(config);
  }, [config]);

  useEffect(() => {
    setLocalPrinters(printers);
    setPrintersDirty(false);
  }, [printers]);

  useEffect(() => {
    const unsubBridges = subscribeToPrintBridges(setBridges);
    const unsubJobs = subscribeToPrintJobs(setPrintJobs);
    return () => {
      unsubBridges();
      unsubJobs();
    };
  }, []);

  const createMockOrderForTarget = (target: PrinterTarget): CompletedOrder =>
    sampleOrder || {
      id: 'demo-print-order',
      orderNumber: 108,
      timestamp: new Date().toISOString(),
      module: target === 'billetterie' ? 'billetterie' : 'snack',
      paymentMethod: 'cb',
      total: target === 'billetterie' ? 32.5 : 16.5,
      pagerNumber: '14',
      hasSavory: true,
      discountAmount: 2.0,
      discountName: 'Remise Partenaire',
      items:
        target === 'billetterie'
          ? [
              {
                product: {
                  id: 'billet-adulte',
                  name: 'Billet Entrée Adulte (Journée)',
                  price: 15.0,
                  module: 'billetterie',
                  categoryId: 'entrees',
                  isAvailable: true,
                  trackStock: false,
                },
                quantity: 2,
              },
              {
                product: {
                  id: 'billet-enfant',
                  name: 'Billet Enfant (-12 ans)',
                  price: 9.5,
                  module: 'billetterie',
                  categoryId: 'entrees',
                  isAvailable: true,
                  trackStock: false,
                },
                quantity: 1,
              },
            ]
          : [
              {
                product: {
                  id: 'f-dej',
                  name: 'Burger Gourmand du Parc',
                  price: 10.5,
                  module: 'snack',
                  categoryId: 'chaud',
                  isAvailable: true,
                  isSavory: true,
                  trackStock: true,
                  stock: 18,
                },
                quantity: 1,
                selectedOptions: [
                  {
                    groupId: 'opt-cuisson',
                    groupName: 'Cuisson',
                    optionId: 'c-apoint',
                    optionName: 'À point',
                    extraPrice: 0,
                  },
                  {
                    groupId: 'opt-sauces',
                    groupName: 'Sauce',
                    optionId: 's-burger',
                    optionName: 'Sauce Burger maison',
                    extraPrice: 0.5,
                  },
                ],
                notes: "Sans oignons s'il vous plaît",
              },
              {
                product: {
                  id: 'coca-33',
                  name: 'Coca-Cola Frais 33cl',
                  price: 3.5,
                  module: 'snack',
                  categoryId: 'boissons',
                  isAvailable: true,
                  trackStock: true,
                  stock: 45,
                },
                quantity: 2,
              },
            ],
    };

  const mockOrder = createMockOrderForTarget(previewTarget);

  const persistPrintersList = (list: PrinterDeviceConfig[]) => {
    if (onSavePrinters) {
      onSavePrinters(list);
    } else if (onUpdatePrinter) {
      list.forEach((p) => onUpdatePrinter(p.id, p));
    }
    setPrintersDirty(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    persistPrintersList(localPrinters);
  };

  const handleTestPrint = async (target: PrinterTarget) => {
    const orderForTest = createMockOrderForTarget(target);
    let html = '';
    if (target === 'billetterie') {
      html = generateBilletterieTicketHtml(orderForTest, formData);
    } else if (target === 'kitchen') {
      html = generateKitchenTicketHtml(orderForTest, formData);
    } else {
      html = generateSnackTicketHtml(orderForTest, formData);
    }

    setTestingTarget(target);
    setTestFeedback(null);
    try {
      const res = await dispatchPrintForTarget({
        target,
        printers: localPrinters,
        ticketConfig: formData,
        order: orderForTest,
        htmlContent: html,
        title: `Test_Print_${target.toUpperCase()}`,
        isTestPrint: true,
      });
      setTestFeedback({ ok: res.ok, message: res.message });
    } catch (err: unknown) {
      setTestFeedback({
        ok: false,
        message: err instanceof Error ? err.message : "Erreur lors du test d'impression.",
      });
    } finally {
      setTestingTarget(null);
    }
  };

  const handlePrinterChange = (index: number, updates: Partial<PrinterDeviceConfig>) => {
    setLocalPrinters((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
    setPrintersDirty(true);
  };

  const getPreviewHtml = () => {
    if (previewTarget === 'billetterie') return generateBilletterieTicketHtml(mockOrder, formData);
    if (previewTarget === 'kitchen') return generateKitchenTicketHtml(mockOrder, formData);
    return generateSnackTicketHtml(mockOrder, formData);
  };

  const buildBridgeDownloadUrl = (kind: 'mjs' | 'bat' | 'command') => {
    const params = new URLSearchParams();
    if (
      FIREBASE_CONFIG_SUMMARY.projectId &&
      FIREBASE_CONFIG_SUMMARY.projectId !== 'caisse-non-configuree'
    ) {
      params.set('projectId', FIREBASE_CONFIG_SUMMARY.projectId);
    }
    if (
      FIREBASE_CONFIG_SUMMARY.firestoreDatabaseId &&
      FIREBASE_CONFIG_SUMMARY.firestoreDatabaseId !== '(default)'
    ) {
      params.set('databaseId', FIREBASE_CONFIG_SUMMARY.firestoreDatabaseId);
    }
    if (
      FIREBASE_CONFIG_SUMMARY.apiKey &&
      !FIREBASE_CONFIG_SUMMARY.apiKey.includes('Placeholder')
    ) {
      params.set('apiKey', FIREBASE_CONFIG_SUMMARY.apiKey);
    }
    const qs = params.toString();
    return `/api/bridge/download/${kind}${qs ? `?${qs}` : ''}`;
  };

  const bridgeOnline = isBridgeOnline(bridges);
  const activeBridge = bridges[0];
  const hasNetworkPrinter = localPrinters.some((p) => p.type === 'network');

  return (
    <div className="space-y-6">
      {/* Top Header & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Printer className="w-5 h-5 text-amber-500" />
            <span>Gestion des 3 Imprimantes Wi-Fi &amp; Tickets</span>
          </h2>
          <p className="text-xs text-slate-500">
            Configurez vos imprimantes en Wi-Fi direct (sans boîte de dialogue), la passerelle tablette et le design des tickets
          </p>
        </div>

        {/* Sub-tab navigation */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={() => setActiveSubTab('printers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'printers'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>Imprimantes &amp; Passerelle Wi-Fi</span>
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
            <span>Guide Tablettes &amp; Wi-Fi</span>
          </button>
        </div>
      </div>

      {/* Save Success Alert */}
      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>Configuration enregistrée et synchronisée en temps réel sur toutes les tablettes et PC !</span>
        </div>
      )}

      {/* Test print feedback banner */}
      {testFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2 border ${
            testFeedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {testFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{testFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setTestFeedback(null)}
            className="text-[11px] underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* ===================== VIEW 1: LES 3 IMPRIMANTES + PASSERELLE WI-FI ===================== */}
      {activeSubTab === 'printers' && (
        <div className="space-y-6">
          {/* Save printers bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-2.5 text-xs">
              <Network className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-slate-700">
                Passez une imprimante sur <strong>« Imprimante Réseau (Wi-Fi Direct sans boîte de dialogue) »</strong> et saisissez son adresse IP locale pour imprimer en 1 clic depuis vos tablettes.
              </span>
            </div>
            <button
              type="button"
              onClick={() => persistPrintersList(localPrinters)}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                printersDirty
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {printersDirty ? 'Enregistrer les modifications' : 'Enregistrer les 3 imprimantes'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {localPrinters.map((p, idx) => {
              const isBilletterie = p.id === 'billetterie';
              const isKitchen = p.id === 'kitchen';
              const isNetwork = p.type === 'network';
              const ipValid = isValidPrivateLanIp(p.ipAddress);

              return (
                <div
                  key={p.id}
                  className={`bg-white p-5 rounded-2xl border shadow-xs flex flex-col justify-between space-y-4 ${
                    isNetwork ? 'border-emerald-300 ring-1 ring-emerald-100' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                            isKitchen
                              ? 'bg-rose-50 text-rose-600'
                              : isBilletterie
                              ? 'bg-indigo-50 text-indigo-600'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {isKitchen ? (
                            <Flame className="w-5 h-5" />
                          ) : isBilletterie ? (
                            <Ticket className="w-5 h-5" />
                          ) : (
                            <Utensils className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] font-mono font-bold text-slate-400 uppercase block">
                            Imprimante {idx + 1}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900">{p.name}</h4>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handlePrinterChange(idx, { isEnabled: !p.isEnabled })}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          p.isEnabled
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                        }`}
                        title="Cliquer pour activer ou désactiver cette imprimante"
                      >
                        {p.isEnabled ? 'Active' : 'Désactivée'}
                      </button>
                    </div>

                    <p className="text-xs text-slate-500 leading-snug">{p.role}</p>

                    <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <label className="text-slate-500 block text-[11px] font-medium">
                          Mode d'impression :
                        </label>
                        <select
                          value={p.type}
                          onChange={(e) =>
                            handlePrinterChange(idx, {
                              type: e.target.value as PrinterDeviceConfig['type'],
                              port: p.port ?? 9100,
                              cutPaper: p.cutPaper ?? true,
                            })
                          }
                          className="w-full mt-1 bg-slate-50 border border-slate-200 rounded-lg p-1.5 text-xs text-slate-800 font-medium"
                        >
                          <option value="network">
                            Wi-Fi / Ethernet Direct (Sans boîte de dialogue)
                          </option>
                          <option value="browser">
                            Navigateur Web / Boîte de dialogue / AirPrint
                          </option>
                          <option value="bluetooth">Bluetooth ESC/POS direct</option>
                        </select>
                      </div>

                      {isNetwork && (
                        <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Paramètres Réseau Wi-Fi</span>
                            </span>
                            {ipValid ? (
                              <span className="text-[10px] font-bold text-emerald-700">
                                IP valide
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-amber-700">
                                IP requise
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-2">
                              <label className="text-[10px] font-semibold text-slate-600 block">
                                Adresse IP locale :
                              </label>
                              <input
                                type="text"
                                placeholder="192.168.1.50"
                                value={p.ipAddress || ''}
                                onChange={(e) =>
                                  handlePrinterChange(idx, { ipAddress: e.target.value })
                                }
                                className="w-full mt-0.5 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-semibold text-slate-600 block">
                                Port TCP :
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={65535}
                                value={p.port ?? 9100}
                                onChange={(e) =>
                                  handlePrinterChange(idx, {
                                    port: Number(e.target.value) || 9100,
                                  })
                                }
                                className="w-full mt-0.5 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                              />
                            </div>
                          </div>

                          <div className="space-y-1 pt-1">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={p.cutPaper ?? true}
                                onChange={(e) =>
                                  handlePrinterChange(idx, { cutPaper: e.target.checked })
                                }
                                className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
                              />
                              <span className="text-[11px] font-medium text-slate-700">
                                Coupe papier automatique (massicot)
                              </span>
                            </label>

                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={p.openCashDrawer ?? false}
                                onChange={(e) =>
                                  handlePrinterChange(idx, { openCashDrawer: e.target.checked })
                                }
                                className="rounded text-emerald-600 focus:ring-0 cursor-pointer"
                              />
                              <span className="text-[11px] font-medium text-slate-700">
                                Ouvrir le tiroir-caisse (RJ11)
                              </span>
                            </label>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="text-slate-500 block text-[11px] font-medium">
                          Largeur bobine papier :
                        </label>
                        <select
                          value={p.paperWidth}
                          onChange={(e) =>
                            handlePrinterChange(idx, {
                              paperWidth: e.target.value as PrinterDeviceConfig['paperWidth'],
                            })
                          }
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
                          onChange={(e) =>
                            handlePrinterChange(idx, { autoPrintOnSale: e.target.checked })
                          }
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
                      disabled={testingTarget === p.id}
                      onClick={() => handleTestPrint(p.id)}
                      className="w-full py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      {isNetwork ? (
                        <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Printer className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>
                        {testingTarget === p.id
                          ? 'Envoi en cours...'
                          : isNetwork
                          ? "Tester l'impression Wi-Fi"
                          : "Tester l'impression"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ===================== PASSERELLE WI-FI CARD ===================== */}
          <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-sm space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950">
                    <Radio className="w-3.5 h-3.5" />
                    <span>Passerelle Wi-Fi Directe</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      bridgeOnline
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        bridgeOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                      }`}
                    />
                    <span>
                      {bridgeOnline
                        ? `Passerelle en ligne (${activeBridge?.hostInfo || activeBridge?.bridgeName || 'PC du parc'})`
                        : 'Passerelle hors-ligne sur le réseau local'}
                    </span>
                  </span>
                </div>
                <h3 className="text-base font-bold text-white pt-1">
                  Connectez vos tablettes à vos imprimantes Wi-Fi sans aucune boîte de dialogue
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                  Les tablettes iPad et Android ne peuvent pas ouvrir de connexion brute vers le port 9100 d'une imprimante thermique depuis un navigateur. Installez et lancez cette petite passerelle gratuite sur <strong>un seul PC Windows ou Mac</strong> relié au Wi-Fi / réseau du parc : toutes vos tablettes enverront leurs tickets instantanément en arrière-plan !
                </p>
              </div>
            </div>

            {!hasNetworkPrinter && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/30 text-amber-200 text-xs">
                Astuce : sélectionnez <strong>« Wi-Fi / Ethernet Direct »</strong> sur au moins une imprimante ci-dessus et entrez son adresse IP locale (ex: <code className="font-mono">192.168.1.50</code>) puis cliquez sur <strong>Enregistrer</strong>.
              </div>
            )}

            {/* Download Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <a
                href={buildBridgeDownloadUrl('bat')}
                download="Lancer-Passerelle-FERMYLAND.bat"
                className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">Lanceur Windows (.bat)</div>
                    <div className="text-[10px] text-slate-400">Double-clic pour démarrer</div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-amber-400 shrink-0" />
              </a>

              <a
                href={buildBridgeDownloadUrl('command')}
                download="Lancer-Passerelle-FERMYLAND.command"
                className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">Lanceur Mac / Linux</div>
                    <div className="text-[10px] text-slate-400">Fichier .command</div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-amber-400 shrink-0" />
              </a>

              <a
                href={buildBridgeDownloadUrl('mjs')}
                download="passerelle-wifi-fermyland.mjs"
                className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-950/10 text-slate-950 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate">Script Passerelle (.mjs)</div>
                    <div className="text-[10px] font-semibold text-slate-800">
                      Pré-configuré (Node.js)
                    </div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-slate-950 shrink-0" />
              </a>
            </div>

            <div className="text-[11px] text-slate-400 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <strong className="text-slate-200">Installation en 20 secondes sur le PC d'accueil :</strong>{' '}
              Téléchargez le script <code className="text-amber-300">passerelle-wifi-fermyland.mjs</code> et le lanceur de votre système dans un même dossier, puis lancez-le (nécessite uniquement Node.js 18+ installé sur le PC).
            </div>

            {/* Live print queue */}
            <div className="bg-slate-950/70 rounded-xl border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>File d'impression Wi-Fi récente ({printJobs.length})</span>
                </h4>
                {printJobs.some((j) => j.status === 'printed' || j.status === 'error') && (
                  <button
                    type="button"
                    onClick={() => clearFinishedPrintJobs(printJobs)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Vider l'historique</span>
                  </button>
                )}
              </div>

              {printJobs.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Aucun ticket envoyé via la passerelle pour le moment. Cliquez sur « Tester l'impression Wi-Fi » sur une imprimante réseau pour vérifier la liaison.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {printJobs.slice(0, 10).map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                            job.status === 'printed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : job.status === 'error'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {job.status === 'printed'
                            ? 'Imprimé'
                            : job.status === 'error'
                            ? 'Erreur'
                            : 'En attente'}
                        </span>
                        <span className="font-semibold text-white truncate">
                          {job.printerName}
                          {job.orderNumber ? ` · #${job.orderNumber}` : ''}
                        </span>
                        <span className="font-mono text-slate-400">
                          {job.printerIp}:{job.printerPort}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-400">
                        {job.errorMessage && (
                          <span className="text-rose-300 truncate max-w-[220px]">
                            {job.errorMessage}
                          </span>
                        )}
                        <span>
                          {new Date(job.createdAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">Routage automatique par poste de travail :</strong>
              Lors d'une commande au <strong>Snack</strong>, le ticket client est envoyé à l'Imprimante 1. Si la commande comporte des plats salés (burgers, crêpes...), le bon de préparation est automatiquement envoyé à l'<strong>Imprimante Cuisine (KDS)</strong> avec le numéro de bipper. Lors d'une vente en <strong>Billetterie</strong>, le billet d'entrée avec QR code est envoyé à l'Imprimante 2.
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
                  disabled={testingTarget === previewTarget}
                  onClick={() => handleTestPrint(previewTarget)}
                  className="w-full py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Imprimer cet aperçu ({previewTarget.toUpperCase()})</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ===================== VIEW 3: GUIDE D'INSTALLATION TABLETTES & WI-FI ===================== */}
      {activeSubTab === 'guide' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Guide Complet : Installer l'application sur Tablette &amp; Imprimer en Wi-Fi Direct
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                L'application FERMYLAND s'installe comme une vraie application sur iPad et tablettes Android tout en restant instantanément synchronisée avec le PC et le Cloud.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-700 leading-relaxed">
              {/* Method 1: Installation Tablettes */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">1. Installer l'application sur Tablette (iPad &amp; Android)</h4>
                </div>

                <ul className="space-y-2 list-disc pl-4 text-slate-600">
                  <li>
                    <strong>Sur Tablette Android (Chrome)</strong> : Ouvrez l'adresse du site puis cliquez sur le bouton <strong>« Installer l'app »</strong> en haut de l'écran. L'icône FERMYLAND apparaît sur l'écran d'accueil en plein écran sans barre d'adresse.
                  </li>
                  <li>
                    <strong>Sur iPad (Safari)</strong> : Ouvrez l'adresse du site dans Safari, touchez <strong>« Installer l'app »</strong> (ou le bouton Partager <code className="bg-white px-1 rounded border">↑</code>) puis choisissez <strong>« Sur l'écran d'accueil »</strong>.
                  </li>
                  <li>
                    <strong>Synchronisation automatique des 2 supports</strong> : Toute modification (produits, prix, stocks, factures, paramètres ou mise à jour du site) est immédiatement partagée entre votre PC et toutes les tablettes.
                  </li>
                </ul>
              </div>

              {/* Method 2: Passerelle Wi-Fi sans boîte de dialogue */}
              <div className="p-5 bg-emerald-50/70 rounded-2xl border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                    <Wifi className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">2. Impression Wi-Fi Directe (Zéro boîte de dialogue)</h4>
                </div>

                <ul className="space-y-2 list-disc pl-4 text-slate-700">
                  <li>
                    Dans l'onglet <strong>Imprimantes &amp; Passerelle Wi-Fi</strong>, choisissez le mode <strong>« Wi-Fi / Ethernet Direct »</strong> sur vos imprimantes (Snack, Billetterie, Cuisine) et entrez leur adresse IP locale (ex: <code className="bg-white px-1 rounded border">192.168.1.50</code>, port <code className="bg-white px-1 rounded border">9100</code>).
                  </li>
                  <li>
                    Téléchargez le script <strong>Passerelle Wi-Fi FERMYLAND</strong> et son lanceur sur <strong>un ordinateur allumé sur le réseau Wi-Fi du parc</strong>.
                  </li>
                  <li>
                    Dès qu'une tablette valide une vente, le ticket s'imprime instantanément en Wi-Fi (avec découpe papier et ouverture tiroir-caisse si cochée), <strong>sans aucune fenêtre de confirmation</strong>.
                  </li>
                </ul>
              </div>

              {/* Method 3: PC / Mac */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">3. Mode Navigateur / AirPrint de secours</h4>
                </div>

                <ul className="space-y-2 list-disc pl-4 text-slate-600">
                  <li>
                    Si une imprimante reste sur <strong>« Navigateur Web / AirPrint »</strong>, la boîte de dialogue système s'ouvrira normalement lors de l'impression.
                  </li>
                  <li>
                    Sur PC avec Chrome, vous pouvez aussi activer <code className="bg-white px-1.5 py-0.5 rounded border font-mono text-[11px]">--kiosk-printing</code> pour une imprimante USB locale.
                  </li>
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
                  <li>Le logiciel prépare l'email avec le logo FERMYLAND et toutes les mentions légales obligatoires (SIRET, TVA, N° de facture).</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
