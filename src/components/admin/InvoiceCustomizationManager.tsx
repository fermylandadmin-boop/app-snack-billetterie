import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import {
  buildInvoiceNumber,
  downloadInvoicePdf,
  formatInvoiceEmailContent,
  generateInvoiceHtml,
  sendInvoiceEmailAutomatically,
  triggerPrintContent,
} from '../../utils/printUtils';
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
  } | null>(null);
  const [testRecipient, setTestRecipient] = useState('');
  const [confirmTestModalOpen, setConfirmTestModalOpen] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [testFeedback, setTestFeedback] = useState('');
  const [showOAuth403Help, setShowOAuth403Help] = useState(false);
  const [showRenderMailHelp, setShowRenderMailHelp] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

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

  useEffect(() => {
    fetch('/api/integrations/status')
      .then(r => r.json())
      .then(data => {
        if (data?.email) {
          setEmailStatus(data.email);
        }
      })
      .catch(() => {
        setEmailStatus({ configured: false, provider: 'none', sender: null });
      });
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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(formData);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const isAnyEmailReady = gmailState.hasToken || Boolean(emailStatus?.configured);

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
      setTestFeedback(`Facture de test envoyée via Gmail à ${testRecipient.trim()} !`);
    } else {
      setTestStatus('error');
      setTestFeedback(
        result.error ||
          "Échec de l'envoi. Cliquez sur « Sign in with Google (Relier Gmail) » ci-dessus pour connecter votre boîte Gmail."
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

      {/* Status Bar for Google Gmail OAuth & Automatic Mail Server */}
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
              <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <span>
                  Boîte Gmail d’expédition des factures :{' '}
                  {gmailState.hasToken && gmailState.email ? (
                    <span className="text-emerald-700">
                      Connectée ({gmailState.email})
                    </span>
                  ) : emailStatus?.configured ? (
                    <span className="text-emerald-700">
                      Serveur SMTP actif ({emailStatus.sender})
                    </span>
                  ) : (
                    <span className="text-amber-700">
                      Cliquez sur le bouton Google à droite pour relier votre boîte Gmail
                    </span>
                  )}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {gmailState.hasToken && gmailState.email
                  ? `Vos factures A4 partent directement depuis votre boîte Gmail (${gmailState.email}) et sont archivées dans vos « Messages envoyés ».`
                  : 'Connectez votre boîte Gmail en 1 clic sans aucun mot de passe d’application à copier. Vous pouvez changer de compte à tout moment.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowRenderMailHelp((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Site sur Render : mail bloqué ?</span>
            </button>
            {!gmailState.hasToken && (
              <button
                type="button"
                onClick={() => setShowOAuth403Help(prev => !prev)}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Erreur 403 (accès bloqué) ?</span>
              </button>
            )}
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
          </div>
        </div>

        {/* Inline Step-by-Step Resolution for Render Email (Firebase Authorized Domain + Brevo API) */}
        {showRenderMailHelp && (
          <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3 text-xs text-slate-800">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-indigo-950 flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>
                  Comment activer l’envoi de factures par mail sur votre site Render (.onrender.com) ?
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
              {/* Option A : Bouton Google Gmail (Firebase Authorized Domain) */}
              <div className="p-3.5 bg-white rounded-xl border border-indigo-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Méthode 1 (Gratuite · 1 min) · Utiliser le bouton « Sign in with Google »
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Par sécurité, Firebase bloque le bouton Google sur un nouveau domaine tant que vous ne l’avez pas autorisé :
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                  <li>
                    Ouvrez <strong>Firebase Console &gt; Authentication &gt; Settings (Paramètres) &gt; Authorized domains (Domaines autorisés)</strong>.
                  </li>
                  <li>
                    Cliquez sur <strong>« Ajouter un domaine »</strong> et collez le nom de votre site Render sans <code>https://</code>{' '}
                    {currentHostname ? (
                      <>
                        (ici : <code className="font-mono font-bold bg-indigo-50 px-1 py-0.5 rounded">{currentHostname}</code>)
                      </>
                    ) : (
                      <>(ex: <code className="font-mono font-bold">mon-site.onrender.com</code>)</>
                    )}
                    .
                  </li>
                  <li>
                    Revenez ici et cliquez sur <strong>« Sign in with Google (Relier Gmail) »</strong> : vos mails partent en HTTPS (port 443, jamais bloqué par Render) !
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={firebaseAuthDomainsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Ouvrir Firebase (Domaines autorisés)</span>
                  </a>
                  {currentHostname && (
                    <button
                      type="button"
                      onClick={() => handleCopyText(currentHostname, 'render-domain')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>
                        {copiedLink === 'render-domain'
                          ? 'Domaine copié !'
                          : `Copier ${currentHostname}`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Option B : Brevo HTTP API on Render Free (bypasses SMTP port 25/465/587 block) */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <div className="font-bold text-slate-900">
                  Méthode 2 (Serveur 24h/24) · Clé API Brevo dans Render &gt; Environment
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  <strong>Important :</strong> l’offre gratuite de Render bloque les ports SMTP (<code>25, 465, 587</code>), donc <code>SMTP_HOST=smtp.gmail.com</code> ne peut pas passer sur Render Gratuit. Utilisez Brevo (gratuit jusqu’à 300 mails/jour en HTTPS) :
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
                  <li>
                    Créez un compte gratuit sur <strong>brevo.com</strong>, validez votre adresse d’expéditeur puis copiez une clé API dans <em>SMTP &amp; API &gt; Clés API</em>.
                  </li>
                  <li>
                    Sur <strong>dashboard.render.com</strong> &gt; votre service &gt; menu <strong>Environment</strong> à gauche &gt; <strong>Add Environment Variable</strong> :
                    ajoutez <code className="font-mono font-bold">BREVO_API_KEY</code> (votre clé <code>xkeysib-...</code>) et <code className="font-mono font-bold">SMTP_USER</code> (votre email expéditeur validé), puis cliquez sur <strong>Save Changes</strong>.
                  </li>
                </ol>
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

      {/* Explicit User Confirmation Modal before sending test email via Gmail API */}
      {confirmTestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-amber-600" />
              <span>Confirmer l’envoi de l’email de test Gmail ?</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vous êtes sur le point d’envoyer la facture de démonstration{' '}
              <strong>{demoInvoice.invoiceNumber}</strong> par email depuis votre compte{' '}
              <strong>{gmailState.email || emailStatus?.sender || 'Gmail'}</strong> à l’adresse{' '}
              <strong className="font-mono">{testRecipient.trim()}</strong>.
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
            {/* Option A : Direct 1-click Google OAuth */}
            <div className="p-5 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-200 text-emerald-950 font-bold text-[11px]">
                Recommandé · Connexion directe Google Gmail
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                1 clic avec le bouton « Sign in with Google »
              </h4>
              <ol className="space-y-2 list-decimal pl-4 text-slate-700">
                <li>
                  Cliquez sur le bouton <strong>« Sign in with Google (Relier Gmail) »</strong> situé juste au-dessus.
                </li>
                <li>
                  Sélectionnez la boîte Gmail que vous souhaitez utiliser pour votre parc (ex: votre boîte dédiée <em>facturation.monparc@gmail.com</em>).
                </li>
                <li>
                  Si vous changez d’adresse Gmail en cours de route, cliquez simplement sur <strong>« Changer »</strong> à côté de l’adresse connectée pour basculer immédiatement sur la nouvelle boîte !
                </li>
              </ol>
              <div className="pt-2">
                <GoogleGmailConnectButton gmailState={gmailState} />
              </div>
            </div>

            {/* Option B : Permanent Server Background Brevo / SMTP */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-slate-200 text-slate-800 font-bold text-[11px]">
                Alternative permanente multi-postes (Render / Serveur)
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                Sur Render Gratuit : utilisez BREVO_API_KEY dans Render &gt; Environment
              </h4>
              <p className="text-slate-600">
                L’hébergement gratuit Render bloque les ports SMTP (465/587), ce qui empêche <code>smtp.gmail.com</code> de répondre. Pour un envoi serveur automatique 24h/24 sur Render sans bouton Google, ajoutez dans <strong>Render &gt; Environment</strong> :
              </p>
              <div className="p-2.5 bg-white rounded-xl border border-slate-200 font-mono text-[11px] space-y-0.5 text-slate-800">
                <div>BREVO_API_KEY=xkeysib-votre-cle-brevo</div>
                <div>SMTP_USER=votre-adresse-validee@gmail.com</div>
              </div>
              <p className="text-[11px] text-slate-500">
                Astuce : si vous utilisez plutôt le bouton Google ci-dessus sur Render, pensez à ajouter votre domaine <code>.onrender.com</code> dans{' '}
                <a
                  href={firebaseAuthDomainsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline text-indigo-700"
                >
                  Firebase &gt; Authentication &gt; Settings &gt; Domaines autorisés
                </a>
                .
              </p>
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
                      placeholder="Ex: Facturation Parc de Loisirs"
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
                      placeholder="contact@monparc.fr"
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
                      placeholder="Ex: comptabilite@monparc.fr (recevra une copie de chaque facture envoyée)"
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
