import React, { useState, useEffect, useMemo } from 'react';
import { CompletedOrder, TicketCustomizationConfig, InvoiceDetails } from '../../types';
import {
  Mail,
  X,
  Send,
  Printer,
  FileText,
  CheckCircle2,
  AlertCircle,
  User,
  Loader2,
  ShieldCheck,
  Download,
  Paperclip,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import {
  buildInvoiceNumber,
  downloadInvoicePdf,
  formatInvoiceEmailContent,
  generateInvoiceHtml,
  sendInvoiceEmailAutomatically,
  triggerPrintContent,
} from '../../utils/printUtils';
import { GmailAuthState, subscribeToGmailAuth } from '../../services/gmailAuth';
import { GoogleGmailConnectButton } from './GoogleGmailConnectButton';
import { computeOrderRevenueBreakdown } from '../../utils/orderRevenue';

interface SendInvoiceModalProps {
  order: CompletedOrder;
  config?: TicketCustomizationConfig;
  ticketConfig?: TicketCustomizationConfig;
  isOpen: boolean;
  onClose: () => void;
  onInvoiceSent?: (invoice: InvoiceDetails) => void;
}

const isDesktopPointer = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: fine)').matches;

export const SendInvoiceModal: React.FC<SendInvoiceModalProps> = ({
  order,
  config,
  ticketConfig,
  isOpen,
  onClose,
  onInvoiceSent,
}) => {
  const effectiveConfig = config || ticketConfig || DEFAULT_TICKET_CONFIG;
  const defaultInvoiceNumber =
    order.invoiceNumber || buildInvoiceNumber(order.orderNumber, effectiveConfig);
  const invoiceDisplayTotal = computeOrderRevenueBreakdown(order).consolidatedRevenue;

  const [customerLastName, setCustomerLastName] = useState('');
  const [customerFirstName, setCustomerFirstName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [customBodyEdited, setCustomBodyEdited] = useState(false);
  const [customBodyText, setCustomBodyText] = useState('');
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [emailProvider, setEmailProvider] = useState<string>('none');
  const [brevoConfigured, setBrevoConfigured] = useState<boolean>(false);
  const [senderLabel, setSenderLabel] = useState<string | null>(null);
  const [gmailState, setGmailState] = useState<GmailAuthState>({
    user: null,
    hasToken: false,
    email: null,
  });
  const [awaitingSendConfirm, setAwaitingSendConfirm] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToGmailAuth(setGmailState);
    return unsubscribe;
  }, []);

  // Initialize client fields from order metadata (if previously sent or scanned from Billetweb)
  useEffect(() => {
    if (!isOpen) return;

    let initFirst = order.invoiceCustomerFirstName || '';
    let initLast = order.invoiceCustomerLastName || '';

    if (!initFirst && !initLast) {
      if (order.invoiceCustomerName) {
        const parts = order.invoiceCustomerName.trim().split(/\s+/);
        if (parts.length >= 2) {
          initFirst = parts[0];
          initLast = parts.slice(1).join(' ');
        } else {
          initLast = parts[0] || '';
        }
      } else {
        const bwBuyer = order.items.find(
          (it) => it.billetwebBuyerName && it.billetwebBuyerName !== 'Visiteur Billetweb'
        )?.billetwebBuyerName;
        if (bwBuyer) {
          const parts = bwBuyer.trim().split(/\s+/);
          if (parts.length >= 2) {
            initFirst = parts[0];
            initLast = parts.slice(1).join(' ');
          } else {
            initLast = parts[0] || '';
          }
        }
      }
    }

    setCustomerFirstName(initFirst);
    setCustomerLastName(initLast);
    setCustomerEmail(order.invoiceCustomerEmail || '');
    setCustomerAddress(order.invoiceCustomerAddress || '');
    setNotes('');
    setCustomBodyEdited(false);
    setShowOptionalFields(Boolean(order.invoiceCustomerAddress));
    setIsPreviewOpen(false);
    setSentSuccess(false);
    setValidationError('');
    setAwaitingSendConfirm(false);

    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((data) => {
        setEmailConfigured(Boolean(data?.email?.configured));
        setEmailProvider(data?.email?.provider || 'none');
        setBrevoConfigured(Boolean(data?.email?.brevoConfigured));
        setSenderLabel(
          data?.email?.brevoSender ||
            data?.email?.sender ||
            (effectiveConfig.email?.includes('@') ? effectiveConfig.email : null)
        );
      })
      .catch(() => {
        setEmailConfigured(false);
        setEmailProvider('none');
        setBrevoConfigured(false);
      });
  }, [isOpen, order, effectiveConfig.email]);

  const combinedClientName = useMemo(() => {
    return (
      [customerFirstName.trim(), customerLastName.trim()].filter(Boolean).join(' ') || 'Client'
    );
  }, [customerFirstName, customerLastName]);

  const generatedEmailPreview = useMemo(() => {
    return formatInvoiceEmailContent(
      order,
      {
        invoiceNumber: defaultInvoiceNumber,
        orderId: order.id,
        customerFirstName: customerFirstName.trim() || undefined,
        customerLastName: customerLastName.trim() || undefined,
        customerName: combinedClientName,
        customerEmail: customerEmail.trim(),
      },
      effectiveConfig
    );
  }, [
    order,
    defaultInvoiceNumber,
    customerFirstName,
    customerLastName,
    combinedClientName,
    customerEmail,
    effectiveConfig,
  ]);

  useEffect(() => {
    if (!customBodyEdited) {
      setCustomBodyText(generatedEmailPreview.textBody);
    }
  }, [generatedEmailPreview.textBody, customBodyEdited]);

  if (!isOpen) return null;

  const currentInvoice: InvoiceDetails = {
    invoiceNumber: defaultInvoiceNumber,
    orderId: order.id,
    customerFirstName: customerFirstName.trim() || undefined,
    customerLastName: customerLastName.trim() || undefined,
    customerName: combinedClientName,
    customerEmail: customerEmail.trim(),
    customerAddress: customerAddress.trim() || undefined,
    notes: notes.trim() || undefined,
    customEmailBody: customBodyText.trim() || undefined,
    sentAt: new Date().toISOString(),
  };

  const handleRequestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerLastName.trim() && !customerFirstName.trim()) {
      setValidationError('Veuillez indiquer le nom et/ou le prénom du client.');
      return;
    }
    if (!customerEmail.trim() || !customerEmail.includes('@')) {
      setValidationError("Veuillez saisir une adresse e-mail valide pour l'envoi de la facture.");
      return;
    }
    setValidationError('');
    setAwaitingSendConfirm(true);
  };

  const handleConfirmSendEmail = async () => {
    setAwaitingSendConfirm(false);
    setValidationError('');
    setIsSending(true);

    const result = await sendInvoiceEmailAutomatically(order, currentInvoice, effectiveConfig);
    setIsSending(false);

    if (!result.ok) {
      setValidationError(
        result.error ||
          "Impossible d'envoyer l'email. Connectez votre boîte Gmail avec le bouton Google ci-dessus."
      );
      return;
    }

    setSentSuccess(true);
    onInvoiceSent?.(currentInvoice);

    setTimeout(() => {
      setSentSuccess(false);
      onClose();
    }, 1800);
  };

  const handleDownloadPdf = async () => {
    setValidationError('');
    setIsDownloadingPdf(true);
    const res = await downloadInvoicePdf(order, currentInvoice, effectiveConfig);
    setIsDownloadingPdf(false);
    if (!res.ok) {
      setValidationError(res.error || 'Impossible de télécharger le PDF.');
    }
  };

  const handlePrintA4 = () => {
    const html = generateInvoiceHtml(order, currentInvoice, effectiveConfig);
    triggerPrintContent(html, `Facture_${defaultInvoiceNumber}`);
  };

  return (
    <div className="fixed inset-0 z-60 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-w-xl w-full max-h-[93dvh] sm:max-h-[94vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 pb-safe">
        {/* Mobile Grab Handle */}
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-indigo-100 text-indigo-800 flex items-center justify-center border border-indigo-200 shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Facture PDF Client
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Ticket #{order.orderNumber} ·{' '}
                <strong className="text-slate-900 font-mono tabular-nums">
                  {invoiceDisplayTotal.toFixed(2).replace('.', ',')} € TTC
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-w-[40px] min-h-[40px] text-slate-400 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sentSuccess ? (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="text-base font-bold text-slate-900">
              Facture PDF envoyée avec succès !
            </h4>
            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
              Le fichier <strong>{defaultInvoiceNumber}.pdf</strong> a été joint au mail envoyé à{' '}
              <strong>{combinedClientName}</strong> (
              <span className="font-mono">{customerEmail}</span>).
            </p>
          </div>
        ) : (
          <form onSubmit={handleRequestSendEmail} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3.5">
              {/* Gmail OAuth / Server Dispatch Status + PDF Attachment Badge */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Paperclip className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="font-mono font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md truncate">
                    {defaultInvoiceNumber}.pdf
                  </span>
                </div>

                {effectiveConfig.invoiceEmailProvider === 'brevo' ? (
                  brevoConfigured ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Brevo actif{senderLabel ? ` (${senderLabel})` : ''}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px]">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Brevo non configuré (BREVO_API_KEY manquante)</span>
                    </span>
                  )
                ) : effectiveConfig.invoiceEmailProvider !== 'gmail_oauth' &&
                  emailConfigured === true &&
                  emailProvider === 'brevo_api' &&
                  !gmailState.hasToken ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Brevo actif{senderLabel ? ` (${senderLabel})` : ''}</span>
                  </span>
                ) : gmailState.hasToken && gmailState.email ? (
                  <GoogleGmailConnectButton gmailState={gmailState} compact />
                ) : emailConfigured === true && effectiveConfig.invoiceEmailProvider !== 'gmail_oauth' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Envoi actif{senderLabel ? ` (${senderLabel})` : ''}</span>
                  </span>
                ) : (
                  <GoogleGmailConnectButton
                    gmailState={gmailState}
                    compact
                    onError={(msg) => setValidationError(msg)}
                  />
                )}
              </div>

              {awaitingSendConfirm && (
                <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-2xl space-y-2.5 text-xs">
                  <p className="text-slate-800 font-semibold leading-relaxed">
                    Confirmez-vous l’envoi du mail avec la pièce jointe{' '}
                    <strong>{defaultInvoiceNumber}.pdf</strong> (
                    {invoiceDisplayTotal.toFixed(2).replace('.', ',')} €) pour{' '}
                    <strong>{combinedClientName}</strong> à l’adresse{' '}
                    <strong className="font-mono">{customerEmail.trim()}</strong> ?
                  </p>
                  <div className="grid grid-cols-2 sm:flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAwaitingSendConfirm(false)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl font-bold text-slate-600 bg-white border border-amber-200 hover:bg-amber-100 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSendEmail}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl font-black bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>Confirmer l’envoi</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Error notice */}
              {validationError && (
                <div className="p-3 bg-rose-50 text-rose-800 rounded-xl border border-rose-200 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* Client Last Name & First Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Nom (ou Société) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      autoFocus={isDesktopPointer()}
                      value={customerLastName}
                      onChange={(e) => setCustomerLastName(e.target.value)}
                      placeholder="Ex: Dupont"
                      className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 font-semibold focus:outline-none focus:border-amber-400 focus:bg-white"
                    />
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Prénom</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={customerFirstName}
                      onChange={(e) => setCustomerFirstName(e.target.value)}
                      placeholder="Ex: Jean"
                      className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 font-semibold focus:outline-none focus:border-amber-400 focus:bg-white"
                    />
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              {/* Client Email */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  Adresse e-mail du client <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="jean.dupont@email.fr"
                    className="w-full min-h-[42px] bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 font-medium focus:outline-none focus:border-amber-400 focus:bg-white"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Short Email Text Body */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-bold text-slate-700">Message joint au mail</label>
                  <span className="text-[10px] font-semibold text-emerald-700">
                    Facture jointe en PDF
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={customBodyText}
                  onChange={(e) => {
                    setCustomBodyText(e.target.value);
                    setCustomBodyEdited(true);
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-amber-400 focus:bg-white resize-none"
                />
              </div>

              {/* Collapsible Optional Fields */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowOptionalFields((prev) => !prev)}
                  className="min-h-[34px] text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                >
                  {showOptionalFields ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Adresse postale ou référence client (optionnel)</span>
                </button>

                {showOptionalFields && (
                  <div className="mt-2 space-y-2.5 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 block">
                        Adresse de facturation :
                      </label>
                      <textarea
                        rows={2}
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="Numéro, rue, code postal et ville..."
                        className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400 resize-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 block">
                        Mention / N° bon de commande :
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ex: Bon de commande PO-9482..."
                        className="w-full min-h-[38px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Toggle Invoice Preview */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(!isPreviewOpen)}
                  className="min-h-[34px] text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    {isPreviewOpen
                      ? "Masquer l'aperçu de la facture"
                      : "Voir l'aperçu de la facture A4"}
                  </span>
                </button>

                {isPreviewOpen && (
                  <div className="mt-2 border border-slate-200 rounded-xl overflow-hidden bg-slate-100 p-2">
                    <iframe
                      srcDoc={generateInvoiceHtml(order, currentInvoice, effectiveConfig)}
                      title="Aperçu Facture A4"
                      className="w-full h-56 bg-white rounded border border-slate-300"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Footer Actions */}
            <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0">
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingPdf}
                  className="min-h-[42px] px-3 py-2 text-xs font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Télécharger le fichier PDF de la facture"
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Télécharger PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrintA4}
                  className="min-h-[42px] px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Imprimer la facture A4"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-600" />
                  <span>Imprimer A4</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isSending}
                className="min-h-[46px] sm:min-h-[42px] px-5 py-2.5 text-xs font-black bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-2xs whitespace-nowrap"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Envoi du PDF...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Envoyer la facture (PDF)</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
