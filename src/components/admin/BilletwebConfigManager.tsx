import React, { useState, useEffect } from 'react';
import { Category, Product, TicketCustomizationConfig } from '../../types';
import { BilletwebDailyRulesPanel } from './BilletwebDailyRulesPanel';
import {
  QrCode,
  RefreshCw,
  Check,
  AlertCircle,
  ShieldCheck,
  Save,
  HelpCircle,
  Loader2,
  ScanLine,
  CalendarCheck,
} from 'lucide-react';

interface BilletwebConfigManagerProps {
  config: TicketCustomizationConfig;
  onSaveConfig: (config: TicketCustomizationConfig) => void;
  products?: Product[];
  categories?: Category[];
  onImportTariffToPos?: (product: Product) => void;
}

interface BilletwebServerStatus {
  configured: boolean;
  events: Array<{ id: string; name: string }>;
  cachedTicketsCount: number;
  lastSyncAt: string | null;
}

export const BilletwebConfigManager: React.FC<BilletwebConfigManagerProps> = ({
  config,
  onSaveConfig,
  products = [],
  categories = [],
  onImportTariffToPos,
}) => {
  const [formData, setFormData] = useState<TicketCustomizationConfig>(config);
  const [activeTab, setActiveTab] = useState<'settings' | 'daily_rules' | 'guide'>('settings');
  const [status, setStatus] = useState<BilletwebServerStatus | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setFormData(config);
  }, [config]);

  const fetchStatus = () => {
    fetch('/api/integrations/status')
      .then(r => r.json())
      .then(data => {
        if (data?.billetweb) {
          setStatus(data.billetweb);
        }
      })
      .catch(() => {
        setStatus({
          configured: false,
          events: [],
          cachedTicketsCount: 0,
          lastSyncAt: null,
        });
      });
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const resp = await fetch('/api/billetweb/sync', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        setSyncMessage({
          type: 'error',
          text:
            data.error ||
            'Impossible de synchroniser Billetweb. Vérifiez BILLETWEB_USER_ID et BILLETWEB_API_KEY.',
        });
      } else {
        setStatus(prev => ({
          configured: true,
          events: data.events || prev?.events || [],
          cachedTicketsCount: data.cachedTicketsCount ?? 0,
          lastSyncAt: data.lastSyncAt || new Date().toISOString(),
        }));
        setSyncMessage({
          type: 'ok',
          text: `Synchronisation réussie : ${(data.events || []).length} événement(s) et ${data.cachedTicketsCount ?? 0} billet(s) Billetweb chargés.`,
        });
      }
    } catch {
      setSyncMessage({
        type: 'error',
        text: 'Erreur réseau lors de la synchronisation avec Billetweb.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <QrCode className="w-5 h-5 text-indigo-600" />
            <span>Liaison Billetweb &amp; Scanette Code-Barres / QR</span>
          </h2>
          <p className="text-xs text-slate-500">
            Scannez les billets vendus en ligne sur Billetweb pour les ajouter au panier caisse, compter les visiteurs et les marquer validés dans Billetweb
          </p>
        </div>

        <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'settings'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>Paramètres Scanette &amp; Panier</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('daily_rules')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'daily_rules'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Calendrier &amp; Billets du jour</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'guide'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guide API Billetweb</span>
          </button>
        </div>
      </div>

      {/* Live API Connection Banner */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          {status?.configured ? (
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
          )}

          <div>
            <div className="text-xs font-bold text-slate-900">
              Connexion API Billetweb :{' '}
              {status?.configured ? (
                <span className="text-emerald-700">Connectée</span>
              ) : (
                <span className="text-amber-700">
                  En attente des clés API (BILLETWEB_USER_ID &amp; BILLETWEB_API_KEY)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 font-mono">
              {status?.configured
                ? `${status.events.length} événement(s) connecté(s) · ${status.cachedTicketsCount} billet(s) en cache${
                    status.lastSyncAt
                      ? ` · Synchro : ${new Date(status.lastSyncAt).toLocaleTimeString('fr-FR')}`
                      : ''
                  }`
                : 'Sur Render : ouvrez votre service sur dashboard.render.com > menu « Environment » à gauche > « Add Environment Variable » pour enregistrer BILLETWEB_USER_ID et BILLETWEB_API_KEY.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualSync}
          disabled={isSyncing}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer self-start md:self-auto shadow-2xs"
        >
          {isSyncing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Synchroniser les billets Billetweb</span>
        </button>
      </div>

      {syncMessage && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            syncMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {syncMessage.type === 'ok' ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{syncMessage.text}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>Réglages Billetweb &amp; Scanette enregistrés !</span>
        </div>
      )}

      {activeTab === 'settings' ? (
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Card 1: Comportement de la Scanette */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Détection de la Scanette &amp; Validation dans Billetweb
            </h3>

            <label className="flex items-start gap-3 p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={formData.billetwebGlobalScannerListener !== false}
                onChange={e =>
                  setFormData({
                    ...formData,
                    billetwebGlobalScannerListener: e.target.checked,
                  })
                }
                className="mt-0.5 rounded text-indigo-600 focus:ring-0 cursor-pointer"
              />
              <div>
                <span className="font-bold text-slate-900 block">
                  Écoute directe de la scanette USB / Bluetooth sur l’écran Caisse
                </span>
                <span className="text-[11px] text-slate-600">
                  Bipez simplement le QR Code du client avec votre douchette sans même cliquer dans un champ : la caisse détecte le scan, vérifie le billet sur Billetweb et l’ajoute au panier.
                </span>
              </div>
            </label>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 block">
                Quand marquer le billet comme « Validé / Contrôlé » dans Billetweb ?
              </label>
              <select
                value={formData.billetwebValidationTiming || 'on_scan'}
                onChange={e =>
                  setFormData({
                    ...formData,
                    billetwebValidationTiming: e.target.value as 'on_scan' | 'on_checkout',
                  })
                }
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
              >
                <option value="on_scan">
                  Dès le coup de scanette (Recommandé — bloque immédiatement toute fraude / double scan)
                </option>
                <option value="on_checkout">
                  Uniquement lorsque le panier caisse est validé / encaissé
                </option>
              </select>
            </div>
          </div>

          {/* Card 2: Tarif dans le panier & Jauge Parc */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Ajout au Panier Caisse &amp; Compteur « Présents Parc »
            </h3>

            <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-1.5 text-xs text-slate-700">
              <div className="font-bold text-indigo-950">
                Gestion automatique du tarif des billets scannés :
              </div>
              <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed text-slate-700">
                <li>
                  <strong>Panier Caisse :</strong> le tarif ne s’affiche pas dans le panier (0,00 € à encaisser sur place, possibilité d’ajouter du Snack sur la même commande sans refacturer le billet).
                </li>
                <li>
                  <strong>Ticket de caisse &amp; Facture :</strong> le tarif réel payé sur Billetweb s’affiche automatiquement sur le ticket imprimé et sur les factures PDF.
                </li>
                <li>
                  <strong>Statistiques &amp; Analyse :</strong> le chiffre d’affaires des billets scannés est comptabilisé et différencié des billets vendus sur place.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 block">
                Nombre de personnes ajoutées à « Présents Parc » par billet scanné :
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={formData.billetwebDefaultVisitorsPerTicket ?? 1}
                onChange={e =>
                  setFormData({
                    ...formData,
                    billetwebDefaultVisitorsPerTicket: Math.max(
                      0,
                      parseInt(e.target.value || '1', 10)
                    ),
                  })
                }
                className="w-32 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-indigo-500 tabular-nums"
              />
              <p className="text-[11px] text-slate-500">
                Astuce : si le nom du tarif sur Billetweb correspond exactement au nom d’un produit de votre Billetterie (ex: « Pass Famille » configuré à 4 personnes), la caisse reprendra automatiquement ce nombre de visiteurs.
              </p>
            </div>
          </div>

          {/* Card 3: Date de fin de saison — Arrêt automatique du scan des Pass Saison */}
          <div className="lg:col-span-2 p-5 bg-white rounded-2xl border border-indigo-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  3. Date de fin de saison — Pass Saison (Arrêt automatique du scan)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Les Pass Saison sont valables uniquement pour la saison en cours : dès que la date ci-dessous est dépassée, la Scanette bloque automatiquement les Pass Saison.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">
                  Date de fin de saison (dernier jour de scan autorisé) *
                </label>
                <input
                  type="date"
                  value={
                    formData.seasonPassEndDate ||
                    `${new Date().getFullYear()}-12-31`
                  }
                  onChange={e => {
                    const nextDate = e.target.value;
                    const yr = nextDate ? nextDate.slice(0, 4) : String(new Date().getFullYear());
                    setFormData({
                      ...formData,
                      seasonPassEndDate: nextDate,
                      seasonPassEndDatesByYear: {
                        ...(formData.seasonPassEndDatesByYear || {}),
                        ...(nextDate ? { [yr]: nextDate } : {}),
                      },
                    });
                  }}
                  className="w-full sm:w-64 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-indigo-500 tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 block">
                  Libellé de la saison affiché sur les cartes
                </label>
                <input
                  type="text"
                  value={
                    formData.seasonPassSeasonLabel ??
                    `SAISON ${new Date().getFullYear()}`
                  }
                  onChange={e =>
                    setFormData({
                      ...formData,
                      seasonPassSeasonLabel: e.target.value,
                    })
                  }
                  placeholder={`Ex: SAISON ${new Date().getFullYear()}`}
                  className="w-full sm:w-72 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer la configuration Billetweb &amp; Scanette</span>
            </button>
          </div>
        </form>
      ) : activeTab === 'daily_rules' ? (
        <BilletwebDailyRulesPanel
          config={config}
          onSaveConfig={onSaveConfig}
          products={products}
          categories={categories}
          onImportTariffToPos={onImportTariffToPos}
        />
      ) : (
        /* GUIDE PAS-À-PAS BILLETWEB + SCANETTE */
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Comment relier Billetweb et votre Scanette à la Caisse ?
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Oui, Billetweb possède une API officielle complète qui permet de lire vos billets vendus et de les cocher comme « Validés » à distance !
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 font-bold text-[11px]">
                Étape 1 : Récupérer vos clés Billetweb
              </div>
              <ol className="space-y-2 list-decimal pl-4 text-slate-600">
                <li>Connectez-vous à votre espace organisateur <strong>Billetweb.fr</strong>.</li>
                <li>
                  Cliquez en haut à droite sur <strong>Mon Compte &gt; API</strong> (ou <em>Paramètres &gt; Clés API</em>).
                </li>
                <li>
                  Notez votre <strong>Identifiant utilisateur (User ID)</strong> et votre <strong>Clé API</strong> (assurez-vous que les droits d’écriture / contrôle d’accès sont activés sur la clé).
                </li>
                <li>
                  Ajoutez uniquement ces 2 variables serveur (elles donnent accès automatiquement à <strong>tous vos événements</strong>) :
                  <div className="mt-2 p-2.5 bg-white rounded-xl border border-slate-200 font-mono text-[11px] text-slate-800 space-y-0.5">
                    <div>BILLETWEB_USER_ID = votre_id_utilisateur</div>
                    <div>BILLETWEB_API_KEY = votre_cle_api</div>
                  </div>
                </li>
              </ol>
            </div>

            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold text-[11px]">
                Étape 2 : Brancher votre Scanette 2D (QR Code)
              </div>
              <ul className="space-y-2 list-disc pl-4 text-slate-600">
                <li>
                  Choisissez une <strong>scanette / douchette 2D</strong> (capable de lire les QR Codes sur écran de téléphone comme sur papier), en USB sur PC ou Bluetooth sur tablette.
                </li>
                <li>
                  Aucune application ni pilote à installer : la scanette fonctionne en mode clavier automatique (elle envoie le code suivi de la touche <em>Entrée</em>).
                </li>
                <li>
                  <strong>Compatibilité clavier AZERTY intégrée</strong> : même si votre scanette est réglée en clavier QWERTY américain, la caisse convertit automatiquement les caractères en chiffres pour retrouver le billet Billetweb !
                </li>
              </ul>
            </div>
          </div>

          <div className="p-5 bg-indigo-50/70 rounded-2xl border border-indigo-200 space-y-3">
            <h4 className="text-sm font-bold text-indigo-950">
              Où enregistrer vos clés API sur votre site relié à Render ? (Pas à pas)
            </h4>
            <p className="text-xs text-slate-700">
              Pour des raisons de sécurité, vos clés secrètes ne sont jamais stockées dans GitHub : elles se placent directement dans le coffre-fort <strong>Environment</strong> de Render :
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
              <li>
                Connectez-vous sur <strong>dashboard.render.com</strong> et cliquez sur le nom de votre site (Web Service).
              </li>
              <li>
                Dans la colonne de gauche, cliquez sur <strong>Environment</strong>.
              </li>
              <li>
                Dans la section <strong>Environment Variables</strong>, cliquez sur <strong>Add Environment Variable</strong> et ajoutez ces 2 lignes (sans guillemets ni espaces) :
                <div className="mt-2 p-3 bg-white rounded-xl border border-indigo-200 font-mono text-[11px] text-slate-900 space-y-1">
                  <div>Key : <strong>BILLETWEB_USER_ID</strong> &nbsp;|&nbsp; Value : <em>votre User ID Billetweb</em></div>
                  <div>Key : <strong>BILLETWEB_API_KEY</strong> &nbsp;|&nbsp; Value : <em>votre Clé API Billetweb</em></div>
                </div>
              </li>
              <li>
                Cliquez sur <strong>Save, rebuild, and deploy</strong> (ou <strong>Save Changes</strong>). Patientez 1 à 2 minutes que Render redémarre : le bandeau ci-dessus passera automatiquement au vert <strong>« Connectée »</strong> !
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
