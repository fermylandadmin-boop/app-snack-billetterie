import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Product, SeasonPass, TicketCustomizationConfig } from '../../types';
import {
  generateNextPassNumber,
  buildSeasonPassQrPayload,
  generateSeasonPassQrDataUrl,
  compressHolderPhotoFromFile,
  captureHolderPhotoFromVideo,
  generateSeasonPassCardPrintHtml,
  getLocalTodayDateKey,
  isSeasonPassTariffProduct,
  resolveSeasonEndDateForYear,
  resolveConfiguredSeasonYears,
  resolveConfiguredSeasonLabelForYear,
  formatPassValidityDate,
} from '../../utils/seasonPassUtils';
import { triggerPrintContent } from '../../utils/printUtils';
import { SeasonPassCardPreview } from '../common/SeasonPassCardPreview';
import {
  IdCard,
  X,
  Camera,
  Video,
  VideoOff,
  SwitchCamera,
  Upload,
  Printer,
  CheckCircle2,
  CalendarClock,
  ShoppingCart,
  Plus,
  Minus,
  AlertTriangle,
} from 'lucide-react';

interface CreateSeasonPassPosModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingPasses: SeasonPass[];
  billetterieProducts: Product[];
  ticketConfig?: TicketCustomizationConfig;
  onCreatePass: (newPass: SeasonPass, tariffToAddToCart?: Product) => void;
}

export const CreateSeasonPassPosModal: React.FC<CreateSeasonPassPosModalProps> = ({
  isOpen,
  onClose,
  existingPasses,
  billetterieProducts,
  ticketConfig,
  onCreatePass,
}) => {
  const currentYear = new Date().getFullYear();
  const configuredYears = useMemo(
    () => resolveConfiguredSeasonYears(ticketConfig, currentYear),
    [ticketConfig, currentYear]
  );

  // Dedicated Season Pass tariffs managed in Admin > Billetterie > Pass Saison
  const passCatalogProducts = useMemo(() => {
    return billetterieProducts.filter((p) => p.isAvailable && isSeasonPassTariffProduct(p));
  }, [billetterieProducts]);

  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedSeasonYear, setSelectedSeasonYear] = useState<number>(currentYear);
  const [allowImmediateAccessBeforeSeason, setAllowImmediateAccessBeforeSeason] =
    useState<boolean>(false);
  const [addToCart, setAddToCart] = useState<boolean>(true);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [previewQrUrl, setPreviewQrUrl] = useState<string>('');

  // Post-creation ready-to-print state (only opened when cashier chooses to print now)
  const [createdPass, setCreatedPass] = useState<SeasonPass | null>(null);
  const [createdPassQrUrl, setCreatedPassQrUrl] = useState<string>('');

  // Live Camera for Holder Photo
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  const startCamera = useCallback(
    async (facing: 'user' | 'environment') => {
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "La webcam en direct n'est pas disponible sur ce navigateur. Utilisez « Importer photo »."
        );
        return;
      }
      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 720 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraFacing(facing);
        setCameraOpen(true);
      } catch {
        setCameraError(
          "Accès caméra refusé ou indisponible. Utilisez « Importer photo » ou « Appareil photo »."
        );
        setCameraOpen(false);
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Reset form when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setLastName('');
    setFirstName('');
    setPhotoUrl('');
    setNotes('');
    setSelectedSeasonYear(configuredYears[0] ?? currentYear);
    setAllowImmediateAccessBeforeSeason(false);
    setFormError(null);
    setCameraError(null);
    setCreatedPass(null);
    setCreatedPassQrUrl('');
    const defaultProd =
      passCatalogProducts.find((p) => p.id === 'pass-annuel') || passCatalogProducts[0];
    setSelectedProductId(defaultProd?.id || '');
    setAddToCart(Boolean(defaultProd));
  }, [isOpen, stopCamera, passCatalogProducts, configuredYears, currentYear]);

  const issueDateKey = getLocalTodayDateKey();
  const seasonEndDateKey = useMemo(
    () => resolveSeasonEndDateForYear(selectedSeasonYear, ticketConfig),
    [selectedSeasonYear, ticketConfig]
  );
  const seasonLabel = useMemo(
    () => resolveConfiguredSeasonLabelForYear(selectedSeasonYear, ticketConfig),
    [selectedSeasonYear, ticketConfig]
  );
  const effectiveValidFromKey = useMemo(() => {
    if (selectedSeasonYear > currentYear && !allowImmediateAccessBeforeSeason) {
      return `${selectedSeasonYear}-01-01`;
    }
    return issueDateKey;
  }, [selectedSeasonYear, currentYear, allowImmediateAccessBeforeSeason, issueDateKey]);

  const isSeasonAlreadyEnded = seasonEndDateKey < issueDateKey;

  const selectedTariffProduct = useMemo(
    () => passCatalogProducts.find((p) => p.id === selectedProductId),
    [passCatalogProducts, selectedProductId]
  );

  const draftPassNumber = useMemo(
    () => generateNextPassNumber(existingPasses, selectedSeasonYear),
    [existingPasses, selectedSeasonYear]
  );
  const draftQrPayload = useMemo(
    () => buildSeasonPassQrPayload(draftPassNumber),
    [draftPassNumber]
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    generateSeasonPassQrDataUrl(draftQrPayload)
      .then((url) => {
        if (active) setPreviewQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, draftQrPayload]);

  if (!isOpen) return null;

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressHolderPhotoFromFile(file);
      setPhotoUrl(compressed);
      stopCamera();
    } catch {
      setFormError('Impossible de traiter cette photo. Essayez une autre image (JPG/PNG).');
    }
  };

  const handleCaptureVideoFrame = () => {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    try {
      const captured = captureHolderPhotoFromVideo(videoRef.current);
      setPhotoUrl(captured);
      stopCamera();
    } catch {
      setCameraError('Erreur lors de la capture photo.');
    }
  };

  const handlePrintCard = async (pass: SeasonPass, precomputedQr?: string) => {
    try {
      const qr = precomputedQr || (await generateSeasonPassQrDataUrl(pass.qrPayload));
      const html = generateSeasonPassCardPrintHtml(pass, qr, ticketConfig);
      triggerPrintContent(html, `Pass Saison ${pass.passNumber}`);
    } catch (err) {
      console.error('Erreur impression carte Pass Saison:', err);
    }
  };

  const finalizePassCreation = async (shouldPrintNow: boolean) => {
    const cleanLast = lastName.trim();
    const cleanFirst = firstName.trim();

    if (!cleanLast || !cleanFirst) {
      setFormError('Veuillez renseigner le Nom et le Prénom du titulaire.');
      return;
    }

    const nowIso = new Date().toISOString();
    const newPass: SeasonPass = {
      id: `pass-${Date.now()}`,
      passNumber: draftPassNumber,
      qrPayload: draftQrPayload,
      lastName: cleanLast,
      firstName: cleanFirst,
      photoUrl: photoUrl || undefined,
      seasonYear: selectedSeasonYear,
      tariffId: selectedTariffProduct?.id,
      tariffName: selectedTariffProduct?.name,
      tariffPrice: selectedTariffProduct?.price,
      seasonLabel,
      validFrom: effectiveValidFromKey,
      validUntil: seasonEndDateKey,
      status: 'active',
      visits: [],
      createdAt: nowIso,
      notes: notes.trim() || undefined,
    };

    const chosenTariff = addToCart ? selectedTariffProduct : undefined;

    onCreatePass(newPass, chosenTariff);
    stopCamera();

    if (!shouldPrintNow) {
      onClose();
      return;
    }

    const qrUrl = previewQrUrl || (await generateSeasonPassQrDataUrl(newPass.qrPayload));
    setCreatedPass(newPass);
    setCreatedPassQrUrl(qrUrl);
    await handlePrintCard(newPass, qrUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await finalizePassCreation(false);
  };

  const handleResetForAnotherPass = () => {
    setCreatedPass(null);
    setCreatedPassQrUrl('');
    setLastName('');
    setFirstName('');
    setPhotoUrl('');
    setNotes('');
    setFormError(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none">
      <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-4xl w-full p-4 sm:p-6 space-y-4 shadow-2xl text-slate-900 max-h-[95vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
              <IdCard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {createdPass
                  ? `Pass Saison #${createdPass.passNumber} créé`
                  : `Créer un Pass Saison (${draftPassNumber})`}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {seasonLabel} · Valable du {formatPassValidityDate(effectiveValidFromKey)} au{' '}
                {formatPassValidityDate(seasonEndDateKey)} · Impression optionnelle
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-5">
          {createdPass ? (
            /* ============================================================ */
            /* STEP 2 : CREATED PASS CONFIRMATION + RECTO-VERSO PRINT       */
            /* ============================================================ */
            <div className="space-y-5 py-1">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-950 space-y-0.5">
                    <div className="font-bold text-sm">
                      Pass Saison {createdPass.seasonYear} enregistré pour{' '}
                      {createdPass.lastName.toUpperCase()} {createdPass.firstName} !
                    </div>
                    <p className="text-emerald-800">
                      Valable du{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(createdPass.validFrom)}
                      </strong>{' '}
                      jusqu’au{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(createdPass.validUntil)}
                      </strong>
                      . Vous pouvez réimprimer la carte ci-dessous ou retourner encaisser en caisse.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <SeasonPassCardPreview
                  pass={createdPass}
                  qrDataUrl={createdPassQrUrl}
                  ticketConfig={ticketConfig}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleResetForAnotherPass}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Créer un autre Pass Saison</span>
                </button>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handlePrintCard(createdPass, createdPassQrUrl)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Réimprimer la carte Recto-Verso</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Terminer &amp; Retour Caisse
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ============================================================ */
            /* STEP 1 : CREATION FORM + LIVE RECTO-VERSO SQUARE PREVIEW     */
            /* ============================================================ */
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Hidden file inputs */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />
              <input
                ref={mobileCameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={handlePhotoFileSelected}
                className="hidden"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Photo + Holder Identity */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <label className="text-xs font-bold text-slate-800 block">
                      1. Photo d’identité du titulaire (optionnelle)
                    </label>

                    <div className="flex items-center gap-3.5">
                      <div className="w-20 h-20 rounded-none bg-white border-2 border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt="Aperçu titulaire"
                            className="w-full h-full object-cover rounded-none"
                          />
                        ) : (
                          <div className="text-center text-slate-400 p-1.5">
                            <Camera className="w-5 h-5 mx-auto mb-0.5 opacity-60" />
                            <span className="text-[9px] font-semibold block leading-tight">
                              Sans photo
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              cameraOpen ? stopCamera() : startCamera(cameraFacing)
                            }
                            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              cameraOpen
                                ? 'bg-slate-900 text-white'
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                            }`}
                          >
                            {cameraOpen ? (
                              <>
                                <VideoOff className="w-3.5 h-3.5 text-rose-300" />
                                <span>Fermer webcam</span>
                              </>
                            ) : (
                              <>
                                <Video className="w-3.5 h-3.5" />
                                <span>Webcam</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Upload className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Importer photo</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => mobileCameraInputRef.current?.click()}
                            className="sm:hidden min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Camera className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Appareil photo</span>
                          </button>

                          {photoUrl && (
                            <button
                              type="button"
                              onClick={() => setPhotoUrl('')}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              Retirer
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Recadrage carré automatique sur la carte.
                        </p>
                      </div>
                    </div>

                    {cameraOpen && (
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-indigo-500 space-y-2 max-w-xs">
                        <div className="relative aspect-square rounded-none overflow-hidden bg-black">
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              startCamera(cameraFacing === 'user' ? 'environment' : 'user')
                            }
                            className="absolute top-2 right-2 min-h-[34px] px-2.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <SwitchCamera className="w-3.5 h-3.5" />
                            <span>Objectif</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleCaptureVideoFrame}
                          className="w-full min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capturer la photo</span>
                        </button>
                      </div>
                    )}

                    {cameraError && (
                      <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                        {cameraError}
                      </p>
                    )}
                  </div>

                  {/* Identity Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">
                        2. Nom de famille *
                      </label>
                      <input
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => {
                          setFormError(null);
                          setLastName(e.target.value);
                        }}
                        placeholder="Ex: DUPONT"
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 uppercase focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">
                        3. Prénom *
                      </label>
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => {
                          setFormError(null);
                          setFirstName(e.target.value);
                        }}
                        placeholder="Ex: Lucas"
                        className="w-full min-h-[42px] bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Right: Season Year Selector + Dedicated Season Pass Tariff + Note */}
                <div className="lg:col-span-6 space-y-4">
                  {/* Season Year Selector (2026 vs 2027 / +1 year) */}
                  <div
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      isSeasonAlreadyEnded
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-indigo-50/70 border-indigo-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div
                        className={`flex items-center gap-1.5 text-xs font-bold ${
                          isSeasonAlreadyEnded ? 'text-amber-950' : 'text-indigo-950'
                        }`}
                      >
                        {isSeasonAlreadyEnded ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                          <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0" />
                        )}
                        <span>4. Saison / Année de validité du Pass</span>
                      </div>

                      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                        {configuredYears.map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => setSelectedSeasonYear(yr)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              selectedSeasonYear === yr
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Saison {yr}
                            {yr === currentYear + 1 ? ' (+1 an)' : ''}
                          </button>
                        ))}
                        {!configuredYears.includes(selectedSeasonYear) && (
                          <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white whitespace-nowrap">
                            Saison {selectedSeasonYear}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSeasonYear((y) => Math.max(currentYear, y - 1))
                          }
                          disabled={selectedSeasonYear <= currentYear}
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Année précédente"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSeasonYear((y) => Math.min(2099, y + 1))
                          }
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Ajouter une année supplémentaire"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p
                      className={`text-[11px] leading-relaxed ${
                        isSeasonAlreadyEnded ? 'text-amber-900' : 'text-indigo-900'
                      }`}
                    >
                      Pass <strong>{seasonLabel}</strong> · Valable du{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(effectiveValidFromKey)}
                      </strong>{' '}
                      au{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(seasonEndDateKey)}
                      </strong>{' '}
                      (arrêt auto du scan après cette date).
                    </p>

                    {selectedSeasonYear > currentYear && (
                      <label className="flex items-start gap-2 pt-1 text-[11px] text-indigo-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowImmediateAccessBeforeSeason}
                          onChange={(e) =>
                            setAllowImmediateAccessBeforeSeason(e.target.checked)
                          }
                          className="mt-0.5 w-3.5 h-3.5 rounded border-indigo-300 text-indigo-600 cursor-pointer"
                        />
                        <span className="font-semibold">
                          Autoriser aussi l’entrée dès aujourd’hui sur la fin de saison{' '}
                          {currentYear} (sinon valable à partir du 01/01/{selectedSeasonYear})
                        </span>
                      </label>
                    )}
                  </div>

                  {/* Select Dedicated Pass Tariff & Add to POS Cart */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    {passCatalogProducts.length > 0 ? (
                      <>
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-slate-800 block">
                            5. Tarif du Pass Saison
                          </label>
                          <select
                            value={selectedProductId}
                            onChange={(e) => setSelectedProductId(e.target.value)}
                            className="w-full min-h-[38px] bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
                          >
                            {passCatalogProducts.map((prod) => (
                              <option key={prod.id} value={prod.id}>
                                {prod.name} — {prod.price.toFixed(2).replace('.', ',')} €
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={addToCart}
                            onChange={(e) => setAddToCart(e.target.checked)}
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                          <div className="text-xs">
                            <span className="font-bold text-slate-900 flex items-center gap-1.5">
                              <ShoppingCart className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>Ajouter ce tarif au panier pour encaissement</span>
                            </span>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              Vous pouvez encaisser le pass sans être obligé de l’imprimer tout de suite.
                            </span>
                          </div>
                        </label>
                      </>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Aucun tarif de Pass Saison n’est actif. Créez vos tarifs dans{' '}
                        <strong>Admin &gt; Billetterie &gt; Pass Saison &gt; Tarifs Pass Annuels</strong>.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 block">
                      Note interne (téléphone, famille — optionnel)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: 06 12 34 56 78 · Famille Dupont"
                      className="w-full min-h-[40px] bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:bg-white rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Live Recto + Verso Square-Edge Card Preview */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <SeasonPassCardPreview
                  pass={{
                    passNumber: draftPassNumber,
                    firstName,
                    lastName,
                    photoUrl: photoUrl || undefined,
                    seasonYear: selectedSeasonYear,
                    tariffName: selectedTariffProduct?.name,
                    seasonLabel,
                    validFrom: effectiveValidFromKey,
                    validUntil: seasonEndDateKey,
                    createdAt: new Date().toISOString(),
                  }}
                  qrDataUrl={previewQrUrl}
                  ticketConfig={ticketConfig}
                  compact
                />
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    onClose();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={() => finalizePassCreation(true)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Créer &amp; Imprimer la carte</span>
                </button>

                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
                >
                  {addToCart && selectedTariffProduct ? (
                    <>
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                      <span>Créer &amp; Ajouter au panier (sans imprimer)</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Créer le Pass (sans imprimer)</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
