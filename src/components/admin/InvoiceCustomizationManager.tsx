import React, { useState, useEffect, useRef } from 'react';
import { TicketCustomizationConfig, CompletedOrder, InvoiceDetails } from '../../types';
import {
  FileText,
  Mail,
  Save,
  Check,
  Eye,
  Printer,
  Send,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
  Loader2,
  Building2,
  ExternalLink,
  Copy,
  Download,
  RefreshCw,
  Zap,
  Upload,
  Trash2,
} from 'lucide-react';
import {
  buildInvoiceNumber,
  downloadInvoicePdf,
  formatInvoiceEmailContent,
  generateInvoiceHtml,
  sendInvoiceEmailAutomatically,
  triggerPrintContent,
} from '../../utils/printUtils';
import { compressPassLogoFromFile } from '../../utils/seasonPassUtils';
import { GmailAuthState, subscribeToGmailAuth } from '../../services/gmailAuth';
import { GoogleGmailConnectButton } from '../common/GoogleGmailConnectButton';
import firebaseConfig from '../../../firebase-applet-config.json';

interface InvoiceCustomizationManagerProps {
  config: TicketCustomizationConfig;
  onSaveConfig: (config: TicketCustomizationConfig) => void;
}

export const InvoiceCustomizationManager: React.FC<InvoiceCustomizationManagerProps> = ({
  config,
  onSaveConfig,
}) => {
  const [formData, setFormData] = useState<TicketCustomizationConfig>(config);
  const [activeSubTab, setActiveSubTab] = useState<'content' | 'email' | 'mailbox_guide'>('content');
  const [previewMode, setPreviewMode] = useState<'invoice_a4' | 'email_message'>('invoice_a4');
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Client Gmail OAuth state + Server SMTP fallback status
  const [gmailState, setGmailState] = useState<GmailAuthState>({
    user: null,
    hasToken: false,
    email: null,
  });
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    sender: string | null;
    brevoConfigured?: boolean;
    brevoSender?: string | null;
  } | null>(null);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [confirmTestModalOpen, setConfirmTestModalOpen] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [testFeedback, setTestFeedback] = useState('');
  const [showOAuth403Help, setShowOAuth403Help] = useState(false);
  const [showRenderMailHelp, setShowRenderMailHelp] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [invoiceLogoError, setInvoiceLogoError] = useState<string | null>(null);
  const invoiceLogoInputRef = useRef<HTMLInputElement | null>(null);

  const gcpProjectId = firebaseConfig.projectId || 'gen-lang-client-0525009431';
  const gcpAudienceUrl = `https://console.cloud.google.com/auth/audience?project=${gcpProjectId}`;
  const firebaseAuthDomainsUrl = `https://console.firebase.google.com/project/${gcpProjectId}/authentication/settings`;
  const googleAppPasswordsUrl = 'https://myaccount.google.com/apppasswords';
  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedLink(key);
    setTimeout(() => setCopiedLink(null), 2200);
  };

  useEffect(() => {
    setFormData(config);
  }, [config]);

  useEffect(() => {
    const unsubscribe = subscribeToGmailAuth(setGmailState);
    return unsubscribe;
  }, []);

  const fetchEmailStatus = async () => {
    setIsRefreshingStatus(true);
    try {
      const r = await fetch('/api/integrations/status');
      const data = await r.json();
      if (data?.email) {
        setEmailStatus(data.email);
      }
    } catch {
      setEmailStatus({
        configured: false,
        provider: 'none',
        sender: null,
        brevoConfigured: false,
        brevoSender: null,
      });
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  useEffect(() => {
    fetchEmailStatus();
  }, []);

  const demoOrder: CompletedOrder = {
    id: 'demo-invoice-order',
    orderNumber: 245,
    timestamp: new Date().toISOString(),
    module: 'snack',
    paymentMethod: 'cb',
    total: 42.5,
    items: [
      {
        product: {
          id: 'entree-adulte',
          name: 'Entrée Parc Adulte — Journée',
          module: 'billetterie',
          categoryId: 'billets-entree',
          price: 15.0,
          vatRate: 10,
          isAvailable: true,
        },
        quantity: 2,
      },
      {
        product: {
          id: 'hotdog',
          name: 'Hot-Dog Fermier',
          module: 'snack',
          categoryId: 'chaud',
          price: 6.25,
          vatRate: 10,
          isAvailable: true,
        },
        quantity: 2,
      },
    ],
  };

  const demoInvoice: InvoiceDetails = {
    invoiceNumber: buildInvoiceNumber(demoOrder.orderNumber, formData),
    orderId: demoOrder.id,
    customerName: 'Association Loisirs & Découverte',
    customerEmail: testRecipient.trim() || 'comptabilite@client-exemple.fr',
    customerAddress: '18 Avenue de la République\n33000 Bordeaux',
    notes: 'Sortie groupe du mercredi',
    sentAt: new Date().toISOString(),
  };

  const handleInvoiceLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setInvoiceLogoError(null);
    try {
      const compressed = await compressPassLogoFromFile(file);
      if (compressed.length > 490000) {
        setInvoiceLogoError('Logo trop volumineux. Choisissez une image plus légère (PNG ou JPG).');
        return;
      }
      setFormData((prev) => ({ ...prev, invoiceLogoUrl: compressed }));
    } catch {
      setInvoiceLogoError('Impossible de charger ce logo. Utilisez une image PNG, JPG ou WebP.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const selectedProvider = formData.invoiceEmailProvider || 'auto';
  const brevoReady = Boolean(emailStatus?.brevoConfigured);
  const effectiveBrevoSender =
    emailStatus?.brevoSender ||
    (formData.email && formData.email.includes('@') ? formData.email : null);

  const handleSelectEmailProvider = (provider: 'auto' | 'brevo' | 'gmail_oauth') => {
    const updated = { ...formData, invoiceEmailProvider: provider };
    setFormData(updated);
    onSaveConfig(updated);
    if (provider === 'brevo' && !brevoReady) {
      setShowRenderMailHelp(true);
    }
  };

  const isAnyEmailReady =
    selectedProvider === 'brevo'
      ? brevoReady
      : selectedProvider === 'gmail_oauth'
      ? gmailState.hasToken
      : gmailState.hasToken || Boolean(emailStatus?.configured);

  const handleRequestTestInvoice = () => {
    if (!testRecipient.trim() || !testRecipient.includes('@')) {
      setTestStatus('error');
      setTestFeedback('Veuillez saisir une adresse email destinataire valide pour le test.');
      return;
    }
    setConfirmTestModalOpen(true);
  };

  const handleConfirmSendTestInvoice = async () => {
    setConfirmTestModalOpen(false);
    setTestStatus('sending');
    setTestFeedback('');

    const result = await sendInvoiceEmailAutomatically(
      demoOrder,
      { ...demoInvoice, customerEmail: testRecipient.trim() },
      formData
    );

    if (result.ok) {
      setTestStatus('ok');
      const viaLabel =
        result.provider === 'brevo_api'
          ? 'Brevo'
          : result.provider === 'gmail_oauth'
          ? 'Gmail'
          : result.provider === 'resend_api'
          ? 'Resend'
          : 'SMTP';
      setTestFeedback(`Facture de test envoyée via ${viaLabel} à ${testRecipient.trim()} !`);
    } else {
      setTestStatus('error');
      setTestFeedback(
        result.error ||
          "Échec de l'envoi. Vérifiez la configuration Brevo sur Render ou connectez votre boîte Gmail."
      );
    }
  };

  const emailPreview = formatInvoiceEmailContent(demoOrder, demoInvoice, formData);

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-500" />
            <span>Personnalisation des Factures &amp; Envoi Mail Automatique</span>
          </h2>
          <p className="text-xs text-slate-500">
            Personnalisez l’intégralité de vos factures A4, votre modèle d’email et l’expédition directe sans boîte de dialogue
          </p>
        </div>

        <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setActiveSubTab('content')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'content'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Contenu de la Facture</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('email')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'email'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Modèle d’Email &amp; Automatisation</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('mailbox_guide')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'mailbox_guide'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Relier une Boîte Mail</span>
          </button>
        </div>
      </div>

      {/* Status Bar for Brevo API / Google Gmail OAuth */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            {isAnyEmailReady ? (
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
            )}

            <div>
              <div className="text-xs font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>
                  Envoi des factures par mail :{' '}
                  {selectedProvider === 'brevo' ? (
                    brevoReady ? (
                      <span className="text-emerald-700">
                        Brevo actif (API HTTPS{effectiveBrevoSender ? ` · ${effectiveBrevoSender}` : ''})
                      </span>
                    ) : (
                      <span className="text-amber-700">
                        Brevo sélectionné — ajoutez BREVO_API_KEY sur Render
                      </span>
                    )
                  ) : selectedProvider === 'gmail_oauth' ? (
                    gmailState.hasToken && gmailState.email ? (
                      <span className="text-emerald-700">Gmail connecté ({gmailState.email})</span>
                    ) : (
                      <span className="text-amber-700">
                        Gmail sélectionné — cliquez sur le bouton Google à droite
                      </span>
                    )
                  ) : gmailState.hasToken && gmailState.email ? (
                    <span className="text-emerald-700">Gmail connecté ({gmailState.email})</span>
                  ) : emailStatus?.provider === 'brevo_api' ? (
                    <span className="text-emerald-700">
                      Brevo actif (API HTTPS{effectiveBrevoSender ? ` · ${effectiveBrevoSender}` : ''})
                    </span>
                  ) : emailStatus?.configured ? (
                    <span className="text-emerald-700">
                      Serveur mail actif ({emailStatus.sender})
                    </span>
                  ) : (
                    <span className="text-amber-700">
                      Choisissez Brevo (recommandé sur Render) ou reliez votre boîte Gmail
                    </span>
                  )}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {selectedProvider === 'brevo' || (!gmailState.hasToken && emailStatus?.provider === 'brevo_api')
                  ? 'Brevo envoie vos factures PDF en HTTPS (port 443) : jamais bloqué par Render gratuit et sans reconnexion quotidienne.'
                  : gmailState.hasToken && gmailState.email
                  ? `Vos factures A4 partent directement depuis votre boîte Gmail (${gmailState.email}).`
                  : 'Sur Render gratuit, les ports SMTP classiques sont bloqués : passez par Brevo (API HTTPS gratuite) ou le bouton Google.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchEmailStatus}
              disabled={isRefreshingStatus}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              title="Vérifier si la clé Brevo est détectée sur le serveur"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingStatus ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={() => setShowRenderMailHelp((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Guide Brevo (Render)</span>
            </button>
            {selectedProvider !== 'brevo' && !gmailState.hasToken && (
              <button
                type="button"
                onClick={() => setShowOAuth403Help(prev => !prev)}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Erreur 403 ?</span>
              </button>
            )}
            {selectedProvider !== 'brevo' && (
              <GoogleGmailConnectButton
                gmailState={gmailState}
                onConnected={(connectedEmail) => {
                  setTestStatus('ok');
                  setShowOAuth403Help(false);
                  setShowRenderMailHelp(false);
                  setTestFeedback(`Compte Gmail ${connectedEmail} relié avec succès !`);
                }}
                onError={(errMsg) => {
                  setTestStatus('error');
                  setShowOAuth403Help(true);
                  setTestFeedback(errMsg);
                }}
              />
            )}
          </div>
        </div>

        {/* Provider Selection Pills */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-700">
            Service utilisé pour envoyer les factures :
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectEmailProvider('brevo')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedProvider === 'brevo'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>Brevo (Recommandé Render)</span>
              {brevoReady && (
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-black ${
                    selectedProvider === 'brevo'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  ACTIF
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectEmailProvider('gmail_oauth')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                selectedProvider === 'gmail_oauth'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Google Gmail (1 clic)
            </button>

            <button
              type="button"
              onClick={() => handleSelectEmailProvider('auto')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                selectedProvider === 'auto'
                  ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Automatique
            </button>
          </div>
        </div>

        {/* Inline Step-by-Step Resolution for Brevo on Render */}
        {showRenderMailHelp && (
          <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-3 text-xs text-slate-800">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-emerald-950 flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Configurer Brevo en 4 étapes simples (gratuit · non bloqué par Render)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowRenderMailHelp(false)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Step 1-2: Brevo Account + Sender + API Key */}
              <div className="p-3.5 bg-white rounded-xl border border-emerald-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Étape 1 &amp; 2 · Sur votre compte Brevo (gratuit, 300 mails/jour)
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-700">
                  <li>
                    Créez un compte gratuit sur <strong>brevo.com</strong>.
                  </li>
                  <li>
                    Allez dans votre nom en haut à droite &gt; <strong>Expéditeurs, domaines et IP</strong> &gt; <strong>Expéditeurs</strong> &gt; ajoutez et validez votre adresse mail d’envoi (ex: votre Gmail ou email du parc).
                  </li>
                  <li>
                    Allez dans votre nom en haut à droite &gt; <strong>SMTP &amp; API</strong> &gt; onglet <strong>Clés API</strong> &gt; cliquez sur <strong>Générer une nouvelle clé API</strong> et copiez la clé (elle commence par <code className="font-mono font-bold bg-slate-100 px-1 rounded">xkeysib-...</code>).
                  </li>
                </ol>
                <div className="pt-1">
                  <a
                    href="https://app.brevo.com/settings/keys/api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Ouvrir Brevo (Clés API)</span>
                  </a>
                </div>
              </div>

              {/* Step 3-4: Render Environment Variables */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Étape 3 &amp; 4 · Ajouter les 2 variables dans Render
                </div>
                <ol className="list-decimal pl-4 space-y-1.5 text-[11px] text-slate-700">
                  <li>
                    Sur <strong>dashboard.render.com</strong> &gt; ouvrez votre service &gt; menu <strong>Environment</strong> à gauche.
                  </li>
                  <li>
                    Ajoutez ces <strong>2 variables</strong> exactement :
                  </li>
                </ol>
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-lg border border-slate-200 text-[11px]">
                    <div className="truncate">
                      <code className="font-mono font-bold text-slate-900">BREVO_API_KEY</code>
                      <span className="text-slate-500 ml-1.5">= votre clé xkeysib-...</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText('BREVO_API_KEY', 'var-key')}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      {copiedLink === 'var-key' ? 'Copié !' : 'Copier'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2 bg-slate-50 rounded-lg border border-slate-200 text-[11px]">
                    <div className="truncate">
                      <code className="font-mono font-bold text-slate-900">BREVO_SENDER_EMAIL</code>
                      <span className="text-slate-500 ml-1.5">= votre email validé</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText('BREVO_SENDER_EMAIL', 'var-sender')}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      {copiedLink === 'var-sender' ? 'Copié !' : 'Copier'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600">
                  Cliquez sur <strong>Save Changes</strong> dans Render : votre site redémarre tout seul en 1 min, puis cliquez sur <strong>Actualiser</strong> ci-dessus et envoyez un test !
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Inline Step-by-Step Resolution for Google OAuth Error 403 : access_denied */}
        {showOAuth403Help && (
          <div className="p-4 bg-amber-50/80 border border-amber-300 rounded-2xl space-y-3 text-xs text-slate-800">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-amber-950 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Comment débloquer « Erreur 403 : access_denied — L’appli est en cours de test » ?
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowOAuth403Help(false)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <p className="text-[11px] text-slate-700 leading-relaxed">
              Votre projet Google Cloud (<code className="font-mono font-bold bg-white px-1 py-0.5 rounded border border-amber-200">{gcpProjectId}</code>) est par défaut en mode <strong>Test</strong> : seul votre compte Google principal est autorisé tant que vous n’avez pas ajouté votre seconde adresse Gmail (ex: <code className="font-mono bg-white px-1 py-0.5 rounded">evansoupepub@gmail.com</code>) dans les <strong>Utilisateurs de test</strong>. <strong>Aucune validation Google n’est nécessaire</strong>, vous avez 2 solutions immédiates :
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Solution 1 : Ajouter l'email en Test User (20 sec) */}
              <div className="p-3.5 bg-white rounded-xl border border-amber-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Solution 1 (20 sec) · Autoriser votre boîte sur le bouton Google
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                  <li>
                    Ouvrez la console Google Cloud de votre projet (connecté avec le compte créateur du projet) :
                  </li>
                  <li>
                    Dans <strong>« Test users » (Utilisateurs de test)</strong>, cliquez sur <strong>« + Add users »</strong>.
                  </li>
                  <li>
                    Ajoutez votre boîte dédiée (ex: <code className="font-mono font-semibold">evansoupepub@gmail.com</code>) et cliquez sur <strong>Save</strong>.
                  </li>
                  <li>
                    Revenez ici et recliquez sur <strong>« Sign in with Google »</strong> : l’erreur 403 disparaît aussitôt !
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={gcpAudienceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3 text-amber-400" />
                    <span>Ouvrir Google Cloud (Audience / Testeurs)</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopyText(gcpAudienceUrl, 'gcp')}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedLink === 'gcp' ? 'Lien copié !' : 'Copier le lien'}</span>
                  </button>
                </div>
              </div>

              {/* Solution 2 : SMTP Mot de passe d'application permanent */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Solution 2 (Permanente) · Relier en SMTP sans écran OAuth Google
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Pour que votre boîte Gmail dédiée reste connectée 24h/24 sur toutes vos caisses sans jamais ouvrir de fenêtre Google :
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                  <li>
                    Sur la boîte Gmail d’envoi, créez un <strong>Mot de passe d’application</strong> (16 lettres) sur Google.
                  </li>
                  <li>
                    Dans les <strong>Variables d’environnement</strong> d’AI Studio, ajoutez <code className="font-mono font-bold">SMTP_HOST=smtp.gmail.com</code>, <code className="font-mono font-bold">SMTP_PORT=465</code>, <code className="font-mono font-bold">SMTP_USER=votre-boite@gmail.com</code> et <code className="font-mono font-bold">SMTP_PASS=les16lettres</code>.
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={googleAppPasswordsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3 text-slate-600" />
                    <span>Créer un Mot de passe d’application Google</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Instant Test Sender Row */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-[11px] font-semibold text-slate-600">
            Envoyer une facture A4 de démonstration pour vérifier la réception :
          </span>
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={testRecipient}
              onChange={e => setTestRecipient(e.target.value)}
              placeholder="Email destinataire du test..."
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400 w-56"
            />
            <button
              type="button"
              onClick={handleRequestTestInvoice}
              disabled={testStatus === 'sending'}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {testStatus === 'sending' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
              ) : (
                <Send className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>Tester l’envoi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Explicit User Confirmation Modal before sending test email */}
      {confirmTestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-amber-600" />
              <span>Confirmer l’envoi de l’email de test ?</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vous êtes sur le point d’envoyer la facture de démonstration{' '}
              <strong>{demoInvoice.invoiceNumber}</strong> par email via{' '}
              <strong>
                {selectedProvider === 'brevo' || (!gmailState.hasToken && emailStatus?.provider === 'brevo_api')
                  ? `Brevo (${effectiveBrevoSender || 'expéditeur configuré'})`
                  : gmailState.email || emailStatus?.sender || 'Gmail'}
              </strong>{' '}
              à l’adresse <strong className="font-mono">{testRecipient.trim()}</strong>.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmTestModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmSendTestInvoice}
                className="px-4 py-2 rounded-xl text-xs font-black bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Confirmer et envoyer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {testFeedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            testStatus === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {testStatus === 'ok' ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{testFeedback}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>Personnalisation des factures et de l’email enregistrée et synchronisée !</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* GUIDE SUB-TAB : RELIER UNE BOÎTE GMAIL                                */}
      {/* ===================================================================== */}
      {activeSubTab === 'mailbox_guide' ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6 text-xs text-slate-700 leading-relaxed">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Relier votre boîte Gmail en 1 clic (ou changer de boîte à tout moment)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              L’intégration officielle Google Gmail est activée sur votre caisse : plus besoin de mot de passe d’application pour envoyer vos factures !
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Option A (Recommandé Render) : Brevo API HTTPS */}
            <div className="p-5 bg-emerald-50/70 rounded-2xl border border-emerald-300 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-600 text-white font-bold text-[11px]">
                Recommandé sur Render · API Brevo (HTTPS 24h/24)
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                Passer par Brevo (gratuit · 300 factures/jour · jamais bloqué)
              </h4>
              <p className="text-slate-600">
                Render bloque les ports SMTP (<code>465</code> / <code>587</code>), donc Gmail SMTP ne passe pas. Brevo passe par HTTPS (port <code>443</code>) et fonctionne automatiquement sur toutes vos caisses sans jamais avoir besoin de vous reconnecter :
              </p>
              <ol className="space-y-1.5 list-decimal pl-4 text-slate-700">
                <li>
                  Créez un compte gratuit sur <strong>brevo.com</strong>.
                </li>
                <li>
                  Dans Brevo &gt; <strong>Expéditeurs, domaines et IP &gt; Expéditeurs</strong>, ajoutez et validez votre adresse email d’envoi.
                </li>
                <li>
                  Dans Brevo &gt; <strong>SMTP &amp; API &gt; Clés API</strong>, créez une clé (commence par <code>xkeysib-...</code>).
                </li>
                <li>
                  Dans <strong>Render &gt; votre service &gt; Environment</strong>, ajoutez :
                </li>
              </ol>
              <div className="p-2.5 bg-white rounded-xl border border-emerald-200 font-mono text-[11px] space-y-0.5 text-slate-800">
                <div>BREVO_API_KEY=xkeysib-votre-cle-brevo</div>
                <div>BREVO_SENDER_EMAIL=votre-adresse-validee@domaine.fr</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href="https://app.brevo.com/settings/keys/api"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Ouvrir Brevo</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleSelectEmailProvider('brevo')}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold cursor-pointer"
                >
                  {selectedProvider === 'brevo' ? '✓ Brevo sélectionné' : 'Sélectionner Brevo'}
                </button>
              </div>
            </div>

            {/* Option B : Direct 1-click Google OAuth */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-slate-200 text-slate-800 font-bold text-[11px]">
                Alternative · Connexion directe Google Gmail
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                1 clic avec le bouton « Sign in with Google »
              </h4>
              <ol className="space-y-2 list-decimal pl-4 text-slate-700">
                <li>
                  Sur Render, ajoutez d’abord votre domaine <code>.onrender.com</code> dans{' '}
                  <a
                    href={firebaseAuthDomainsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline text-indigo-700"
                  >
                    Firebase &gt; Authentication &gt; Domaines autorisés
                  </a>
                  {currentHostname ? ` (${currentHostname})` : ''}.
                </li>
                <li>
                  Cliquez sur <strong>« Sign in with Google (Relier Gmail) »</strong> pour choisir la boîte Gmail d’expédition.
                </li>
                <li>
                  Vous devrez re-cliquer sur le bouton si votre session expire après quelques heures, contrairement à Brevo qui reste actif 24h/24.
                </li>
              </ol>
              <div className="pt-2">
                <GoogleGmailConnectButton gmailState={gmailState} />
              </div>
            </div>
          </div>

          {/* Dedicated Troubleshooting Box for Error 403: access_denied */}
          <div className="p-5 bg-amber-50/70 rounded-2xl border border-amber-300 space-y-2.5">
            <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Vous avez le message « Erreur 403 : access_denied — L’appli est en cours de test » ?
              </span>
            </h4>
            <p className="text-slate-700">
              C’est normal lorsque vous essayez de connecter une deuxième adresse Gmail (comme <code className="font-mono bg-white px-1 py-0.5 rounded">evansoupepub@gmail.com</code>) différente du compte propriétaire du projet (<code className="font-mono bg-white px-1 py-0.5 rounded">{gcpProjectId}</code>) :
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-slate-800">
              <li>
                Rendez-vous sur{' '}
                <a
                  href={gcpAudienceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline text-amber-900 hover:text-amber-700"
                >
                  Google Cloud Console &gt; Google Auth Platform &gt; Audience
                </a>{' '}
                avec le compte Google propriétaire du projet.
              </li>
              <li>
                Dans <strong>« Test users » (Utilisateurs de test)</strong>, cliquez sur <strong>« + Add users »</strong>, saisissez <code className="font-mono font-bold">evansoupepub@gmail.com</code> puis cliquez sur <strong>Save</strong>.
              </li>
              <li>
                Revenez ici et cliquez sur <strong>« Sign in with Google (Relier Gmail) »</strong> : l’accès est immédiatement débloqué sans aucune procédure de validation Google !
              </li>
            </ol>
          </div>
        </div>
      ) : (
        /* ===================================================================== */
        /* FORM + LIVE A4 / EMAIL PREVIEW                                        */
        /* ===================================================================== */
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column : Form Controls */}
          <div className="lg:col-span-7 space-y-5">
            {activeSubTab === 'content' ? (
              <>
                {/* Card 1: Numérotation & Identité Facture */}
                <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    1. En-tête, Numérotation &amp; Identité Juridique
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Titre du document :
                      </label>
                      <input
                        type="text"
                        value={formData.invoiceTitle ?? 'FACTURE ACQUITTÉE'}
                        onChange={e =>
                          setFormData({ ...formData, invoiceTitle: e.target.value })
                        }
                        placeholder="Ex: FACTURE ACQUITTÉE"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Préfixe N° :
                      </label>
                      <input
                        type="text"
                        value={formData.invoicePrefix ?? 'FACT-'}
                        onChange={e =>
                          setFormData({ ...formData, invoicePrefix: e.target.value })
                        }
                        placeholder="FACT-"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Raison sociale affichée sur la facture :
                      </label>
                      <input
                        type="text"
                        value={formData.invoiceCompanyName ?? formData.storeName}
                        onChange={e =>
                          setFormData({ ...formData, invoiceCompanyName: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Couleur d’accentuation :
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={formData.invoiceAccentColor || '#d97706'}
                          onChange={e =>
                            setFormData({ ...formData, invoiceAccentColor: e.target.value })
                          }
                          className="h-9 w-12 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                        />
                        <span className="font-mono text-[11px] text-slate-600">
                          {formData.invoiceAccentColor || '#d97706'}
                        </span>
                      </div>
                    </div>

                    <div className="sm:col-span-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <label className="font-bold text-slate-700 block">
                        Logo du parc sur la facture (PNG / JPG — en haut à gauche du document A4) :
                      </label>

                      <input
                        ref={invoiceLogoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleInvoiceLogoSelected}
                        className="hidden"
                      />

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="w-28 h-14 rounded-lg bg-white border border-slate-300 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                          {formData.invoiceLogoUrl ? (
                            <img
                              src={formData.invoiceLogoUrl}
                              alt="Logo facture"
                              className="max-w-full max-h-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] font-semibold text-slate-400">
                              Aucun logo
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => invoiceLogoInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              {formData.invoiceLogoUrl ? 'Changer le logo' : 'Ajouter un logo'}
                            </span>
                          </button>

                          {formData.seasonPassLogoUrl &&
                            formData.seasonPassLogoUrl !== formData.invoiceLogoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData({
                                    ...formData,
                                    invoiceLogoUrl: formData.seasonPassLogoUrl,
                                  })
                                }
                                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer"
                              >
                                Reprendre le logo Pass Saison
                              </button>
                            )}

                          {formData.invoiceLogoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setFormData({ ...formData, invoiceLogoUrl: '' })
                              }
                              className="px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Supprimer</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {invoiceLogoError && (
                        <p className="text-[11px] font-semibold text-rose-700">
                          {invoiceLogoError}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-3 space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Adresse du siège / établissement :
                      </label>
                      <input
                        type="text"
                        value={formData.address}
                        onChange={e => setFormData({ ...formData, address: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">SIRET :</label>
                      <input
                        type="text"
                        value={formData.siret}
                        onChange={e => setFormData({ ...formData, siret: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">N° TVA Intracom. :</label>
                      <input
                        type="text"
                        value={formData.tvaNumber}
                        onChange={e => setFormData({ ...formData, tvaNumber: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">Téléphone :</label>
                      <input
                        type="text"
                        value={formData.phone}
                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Email de contact (affiché sur la facture) :
                      </label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                        placeholder="contact@fermyland.fr"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">Site internet :</label>
                      <input
                        type="text"
                        value={formData.website}
                        onChange={e => setFormData({ ...formData, website: e.target.value })}
                        placeholder="www.fermyland.fr"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Card 2: Textes personnalisés, RIB & Mentions légales */}
                <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    2. Textes personnalisés, RIB / IBAN &amp; Mentions Légales
                  </h3>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Phrase d’introduction (au-dessus du tableau des articles) :
                      </label>
                      <input
                        type="text"
                        value={formData.invoiceIntroText ?? ''}
                        onChange={e =>
                          setFormData({ ...formData, invoiceIntroText: e.target.value })
                        }
                        placeholder="Ex: Voici le détail de votre prestation au sein de notre parc :"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Coordonnées bancaires RIB / IBAN (facultatif) :
                      </label>
                      <textarea
                        rows={2}
                        value={formData.invoiceBankDetails ?? ''}
                        onChange={e =>
                          setFormData({ ...formData, invoiceBankDetails: e.target.value })
                        }
                        placeholder="Ex: IBAN : FR76 3000 ... · BIC : AGRIFRPP"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 font-mono text-slate-900 resize-none focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Conditions de règlement :
                      </label>
                      <input
                        type="text"
                        value={formData.invoicePaymentTerms ?? ''}
                        onChange={e =>
                          setFormData({ ...formData, invoicePaymentTerms: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Mentions légales obligatoires (pied de facture) :
                      </label>
                      <textarea
                        rows={2}
                        value={formData.invoiceLegalMentions ?? ''}
                        onChange={e =>
                          setFormData({ ...formData, invoiceLegalMentions: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-slate-900 resize-none focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 block">
                        Mot de remerciement en bas de facture :
                      </label>
                      <input
                        type="text"
                        value={formData.invoiceFooterText ?? ''}
                        onChange={e =>
                          setFormData({ ...formData, invoiceFooterText: e.target.value })
                        }
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <label className="flex items-center gap-2 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.invoiceShowVatBreakdown !== false}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            invoiceShowVatBreakdown: e.target.checked,
                          })
                        }
                        className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-800">
                        Afficher le détail HT et le tableau récapitulatif de TVA sur la facture
                      </span>
                    </label>
                  </div>
                </div>
              </>
            ) : (
              /* EMAIL TEMPLATE & AUTOMATION SETTINGS */
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Configuration de l’Email d’Accompagnement &amp; Envoi Direct
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Nom d’expéditeur affiché au client :
                    </label>
                    <input
                      type="text"
                      value={formData.invoiceEmailSenderName ?? ''}
                      onChange={e =>
                        setFormData({ ...formData, invoiceEmailSenderName: e.target.value })
                      }
                      placeholder="Ex: Facturation FERMYLAND"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Adresse de réponse (Reply-To) :
                    </label>
                    <input
                      type="email"
                      value={formData.invoiceEmailReplyTo ?? formData.email}
                      onChange={e =>
                        setFormData({ ...formData, invoiceEmailReplyTo: e.target.value })
                      }
                      placeholder="contact@fermyland.fr"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Copie cachée automatique Comptabilité (BCC — optionnel) :
                    </label>
                    <input
                      type="email"
                      value={formData.invoiceEmailBcc ?? ''}
                      onChange={e =>
                        setFormData({ ...formData, invoiceEmailBcc: e.target.value })
                      }
                      placeholder="Ex: comptabilite@fermyland.fr (recevra une copie de chaque facture envoyée)"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1 pt-2 border-t border-slate-100">
                    <label className="font-bold text-slate-700 block">
                      Objet de l’email automatique :
                    </label>
                    <input
                      type="text"
                      value={formData.invoiceEmailSubjectTemplate ?? ''}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          invoiceEmailSubjectTemplate: e.target.value,
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label className="font-bold text-slate-700 block">
                      Petit texte contenu dans le mail (seul ce texte figure dans le mail, la facture est jointe en fichier PDF) :
                    </label>
                    <textarea
                      rows={6}
                      value={formData.invoiceEmailBodyTemplate ?? ''}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          invoiceEmailBodyTemplate: e.target.value,
                        })
                      }
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-slate-900 leading-relaxed focus:outline-none focus:border-amber-400"
                    />
                    <p className="text-[11px] text-slate-500">
                      Variables disponibles :{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{client}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{prenom}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{nom}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{numero_facture}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{total}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{date}'}</code>,{' '}
                      <code className="bg-slate-100 px-1 py-0.5 rounded">{'{nom_parc}'}</code>
                    </p>
                  </div>

                  <div className="sm:col-span-2 pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2.5 p-3 bg-amber-50/70 border border-amber-200 rounded-xl cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.invoiceAutoSendOnCheckout !== false}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            invoiceAutoSendOnCheckout: e.target.checked,
                          })
                        }
                        className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                      />
                      <div>
                        <span className="font-bold text-slate-900 block">
                          Afficher le champ « Email client » directement sur la fenêtre d’encaissement
                        </span>
                        <span className="text-[11px] text-slate-600">
                          Si vous saisissez l’email du client au moment d’encaisser, la facture part toute seule dès la validation du paiement.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer la personnalisation des factures</span>
            </button>
          </div>

          {/* Right Column : Live A4 Invoice & Email Preview */}
          <div className="lg:col-span-5">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3 sticky top-20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-amber-600" />
                  <span>Aperçu en direct</span>
                </span>

                <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('invoice_a4')}
                    className={`px-2.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      previewMode === 'invoice_a4'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-500'
                    }`}
                  >
                    Facture A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('email_message')}
                    className={`px-2.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      previewMode === 'email_message'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-500'
                    }`}
                  >
                    Email reçu
                  </button>
                </div>
              </div>

              {previewMode === 'invoice_a4' ? (
                <div className="bg-white p-2 rounded-xl border border-slate-300 shadow-inner">
                  <iframe
                    srcDoc={generateInvoiceHtml(demoOrder, demoInvoice, formData)}
                    title="Aperçu Facture A4"
                    className="w-full h-[540px] bg-white border-0"
                  />
                </div>
              ) : (
                <div className="bg-white p-4 rounded-xl border border-slate-300 space-y-3 text-xs text-slate-800 h-[540px] overflow-y-auto">
                  <div className="pb-2.5 border-b border-slate-200 space-y-1">
                    <div>
                      <span className="text-slate-400 font-semibold">De : </span>
                      <span className="font-bold">
                        {formData.invoiceEmailSenderName || formData.storeName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold">À : </span>
                      <span className="font-mono">{demoInvoice.customerEmail}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold">Objet : </span>
                      <span className="font-bold text-slate-950">{emailPreview.subject}</span>
                    </div>
                  </div>
                  <div className="whitespace-pre-line bg-slate-50 p-3 rounded-xl border border-slate-200 leading-relaxed">
                    {emailPreview.textBody}
                  </div>
                  <div className="text-[11px] text-indigo-800 font-semibold bg-indigo-50 border border-indigo-200 p-2.5 rounded-xl">
                    📎 Pièce jointe PDF incluse : <strong>{demoInvoice.invoiceNumber}.pdf</strong> (la facture n’est pas intégrée dans le corps du mail, seul le petit texte ci-dessus s’affiche).
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(demoOrder, demoInvoice, formData)}
                  className="w-full py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger le PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerPrintContent(
                      generateInvoiceHtml(demoOrder, demoInvoice, formData),
                      `Facture_Test_${demoInvoice.invoiceNumber}`
                    )
                  }
                  className="w-full py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-400" />
                  <span>Imprimer A4</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
