import React, { useState, useRef, useEffect, useCallback } from 'react';
import { BilletwebScannedTicket, TicketCustomizationConfig, SeasonPass } from '../../types';
import { resolveBilletwebRuleForDate } from '../../utils/billetwebSchedule';
import { decodeQrFromImageFile, decodeQrFromVideoFrame } from '../../utils/qrDecoder';
import {
  formatPassValidityDate,
  resolveSeasonPassValidUntil,
  getEffectiveSeasonPassStatus,
} from '../../utils/seasonPassUtils';
import {
  QrCode,
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Loader2,
  ScanLine,
  Clock,
  RotateCcw,
  Camera,
  Video,
  VideoOff,
  SwitchCamera,
  Image as ImageIcon,
  ShieldAlert,
  CalendarCheck,
  IdCard,
  UserCheck,
} from 'lucide-react';

export interface ScanFeedbackState {
  status: 'valid' | 'already_used' | 'rejected_rule' | 'unvalidated' | 'not_found' | 'error';
  message: string;
  ticket?: BilletwebScannedTicket;
  seasonPass?: SeasonPass;
  allowForceSeasonPassEntry?: boolean;
  scannedAt: string;
}

export function formatBilletwebCheckinDate(rawDate?: string): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  if (!trimmed || trimmed === '0' || trimmed.startsWith('0000-00-00')) {
    return null;
  }

  // Billetweb SQL datetime without timezone offset (already in Europe/Paris local time): "YYYY-MM-DD HH:mm:ss"
  const sqlMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (sqlMatch) {
    const [, yyyy, mm, dd, hh, min, sec] = sqlMatch;
    return `${dd}/${mm}/${yyyy} à ${hh}:${min}${sec ? `:${sec}` : ''}`;
  }

  // ISO timestamp (e.g. "2026-10-25T17:42:18.000Z") -> format in French Europe/Paris timezone
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    try {
      const dateStr = parsed.toLocaleDateString('fr-FR', {
        timeZone: 'Europe/Paris',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      const timeStr = parsed.toLocaleTimeString('fr-FR', {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      return `${dateStr} à ${timeStr}`;
    } catch {
      return `${parsed.toLocaleDateString('fr-FR')} à ${parsed.toLocaleTimeString('fr-FR')}`;
    }
  }

  return trimmed;
}

interface BilletwebScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanCode: (code: string) => Promise<ScanFeedbackState>;
  onUnvalidateTicket: (ticket: BilletwebScannedTicket) => Promise<boolean>;
  onForceSeasonPassEntry?: (pass: SeasonPass) => ScanFeedbackState;
  recentScans: ScanFeedbackState[];
  ticketConfig?: TicketCustomizationConfig;
}

export const BilletwebScannerModal: React.FC<BilletwebScannerModalProps> = ({
  isOpen,
  onClose,
  onScanCode,
  onUnvalidateTicket,
  onForceSeasonPassEntry,
  recentScans,
  ticketConfig,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isDecodingPhoto, setIsDecodingPhoto] = useState(false);
  const [photoStatusError, setPhotoStatusError] = useState<string | null>(null);
  const [unvalidatingBarcode, setUnvalidatingBarcode] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ScanFeedbackState | null>(null);

  // Live camera stream state (for phones & tablets)
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isProcessingFrameRef = useRef(false);
  const lastAutoDetectedCodeRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  const isFinePointerDesktop = () => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(pointer: fine)').matches;
  };

  const stopLiveCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startLiveCamera = useCallback(
    async (facing: 'environment' | 'user') => {
      setCameraError(null);
      setPhotoStatusError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "La caméra en direct n'est pas disponible sur ce navigateur. Utilisez le bouton « Prendre en photo le QR Code » ci-dessus."
        );
        return;
      }

      stopLiveCamera();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraActive(true);
        setCameraFacingMode(facing);
      } catch {
        setCameraError(
          "Accès caméra refusé ou indisponible. Utilisez « Prendre en photo le QR Code » pour ouvrir l'appareil photo de votre téléphone/tablette."
        );
        setCameraActive(false);
      }
    },
    [stopLiveCamera]
  );

  // Bind MediaStream to <video> once rendered
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Clean up camera when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopLiveCamera();
      setPhotoStatusError(null);
      setCameraError(null);
      return;
    }

    if (!lastResult && recentScans.length > 0) {
      setLastResult(recentScans[0]);
    }

    // Only auto-focus text input on desktop / hardware scanner workstations so virtual keyboard doesn't cover phone screen
    if (isFinePointerDesktop()) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
    }
  }, [isOpen, stopLiveCamera]);

  useEffect(() => {
    return () => {
      stopLiveCamera();
    };
  }, [stopLiveCamera]);

  const executeCodeValidation = useCallback(
    async (rawCode: string, closeCameraAfterValid: boolean = false) => {
      const code = rawCode.trim();
      if (!code) return;

      setIsScanning(true);
      setPhotoStatusError(null);
      setManualCode('');
      try {
        const result = await onScanCode(code);
        setLastResult(result);
        if (closeCameraAfterValid && result.status === 'valid') {
          stopLiveCamera();
        }
      } finally {
        setIsScanning(false);
        if (isFinePointerDesktop() && !cameraActive) {
          setTimeout(() => {
            inputRef.current?.focus();
          }, 50);
        }
      }
    },
    [onScanCode, stopLiveCamera, cameraActive]
  );

  // Automatic QR detection loop when live camera is open
  useEffect(() => {
    if (!isOpen || !cameraActive) return;

    if (!scratchCanvasRef.current) {
      scratchCanvasRef.current = document.createElement('canvas');
    }

    const intervalId = window.setInterval(async () => {
      if (
        isProcessingFrameRef.current ||
        isScanning ||
        !videoRef.current ||
        videoRef.current.readyState < 2
      ) {
        return;
      }

      isProcessingFrameRef.current = true;
      try {
        const decoded = await decodeQrFromVideoFrame(
          videoRef.current,
          scratchCanvasRef.current!
        );
        if (decoded) {
          const now = Date.now();
          // Prevent firing the exact same barcode twice within 3.5 seconds while holding phone steady
          if (
            lastAutoDetectedCodeRef.current.code === decoded &&
            now - lastAutoDetectedCodeRef.current.time < 3500
          ) {
            return;
          }
          lastAutoDetectedCodeRef.current = { code: decoded, time: now };
          await executeCodeValidation(decoded, true);
        }
      } finally {
        isProcessingFrameRef.current = false;
      }
    }, 240);

    return () => window.clearInterval(intervalId);
  }, [isOpen, cameraActive, isScanning, executeCodeValidation]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code || isScanning) return;
    await executeCodeValidation(code, false);
  };

  // Native Phone / Tablet Photo Capture -> Decode QR Code -> Validate Ticket
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value immediately so taking another photo triggers onChange again
    e.target.value = '';
    if (!file) return;

    setIsDecodingPhoto(true);
    setPhotoStatusError(null);

    try {
      const decodedText = await decodeQrFromImageFile(file);
      if (!decodedText) {
        setPhotoStatusError(
          "Aucun QR Code détecté sur la photo. Rapprochez l'appareil bien en face du QR Code sur le billet (sans reflet) puis réessayez."
        );
        return;
      }
      await executeCodeValidation(decodedText, false);
    } catch {
      setPhotoStatusError(
        "Impossible d'analyser cette photo. Veuillez reprendre une photo nette du QR Code."
      );
    } finally {
      setIsDecodingPhoto(false);
    }
  };

  // Manual shutter snapshot inside Live Camera mode
  const handleCaptureLiveFrame = async () => {
    if (!videoRef.current || videoRef.current.readyState < 2 || isScanning) return;
    if (!scratchCanvasRef.current) {
      scratchCanvasRef.current = document.createElement('canvas');
    }

    setIsDecodingPhoto(true);
    setPhotoStatusError(null);
    try {
      const decoded = await decodeQrFromVideoFrame(videoRef.current, scratchCanvasRef.current);
      if (!decoded) {
        setPhotoStatusError(
          "QR Code non lisible sur l'image capturée. Cadrez le QR Code bien net au centre et réessayez."
        );
        return;
      }
      await executeCodeValidation(decoded, true);
    } finally {
      setIsDecodingPhoto(false);
    }
  };

  const handleUnvalidateClick = async (ticket: BilletwebScannedTicket) => {
    if (unvalidatingBarcode) return;
    setUnvalidatingBarcode(ticket.barcode || ticket.id);
    try {
      const ok = await onUnvalidateTicket(ticket);
      if (ok) {
        const nowStr = new Date().toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastResult({
          status: 'unvalidated',
          message: `Billet #${ticket.barcode} dévalidé sur Billetweb ! Il est de nouveau valide et contrôlable.`,
          ticket: {
            ...ticket,
            used: false,
            usedDate: undefined,
            lane: undefined,
          },
          scannedAt: nowStr,
        });
      }
    } finally {
      setUnvalidatingBarcode(null);
      if (isFinePointerDesktop()) {
        setTimeout(() => {
          inputRef.current?.focus();
        }, 50);
      }
    }
  };

  const formattedLastCheckin = lastResult?.ticket
    ? formatBilletwebCheckinDate(lastResult.ticket.usedDate)
    : null;

  const todayRule = resolveBilletwebRuleForDate(ticketConfig);
  const isCustomFilterActive = todayRule.restrictionMode === 'custom';
  const acceptedEventsCount = todayRule.acceptedEventIds.length;
  const acceptedTicketsCount = todayRule.acceptedTicketKeys.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none">
      <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 space-y-4 shadow-2xl text-slate-900 max-h-[94vh] sm:max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center border border-indigo-200 shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Scanette Entrées — Billetweb &amp; Pass Saison
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                Scannez un QR Code Billetweb ou une carte Pass Saison (caméra ou douchette)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopLiveCamera();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer shrink-0 -mr-1"
            aria-label="Fermer la Scanette"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
          {/* Active Daily Season / Calendar Rule Indicator */}
          <div
            className={`px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
              isCustomFilterActive
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheck
                className={`w-4 h-4 shrink-0 ${
                  isCustomFilterActive ? 'text-amber-600' : 'text-emerald-600'
                }`}
              />
              <span className="font-semibold truncate">
                {isCustomFilterActive
                  ? acceptedEventsCount === 0 && acceptedTicketsCount === 0
                    ? `${todayRule.source === 'calendar' ? 'Calendrier' : 'Filtre'} actif : aucun billet Billetweb autorisé aujourd’hui !`
                    : `${todayRule.source === 'calendar' ? 'Calendrier du jour' : 'Filtre du jour'} : ${todayRule.badge.detailLabel}`
                  : `${todayRule.source === 'calendar' ? 'Calendrier du jour : ' : ''}Tous les billets Billetweb valides sont acceptés aujourd’hui`}
              </span>
            </div>
          </div>

          {/* PHONE & TABLET PHOTO / CAMERA CONTROLS */}
          <div className="space-y-2.5">
            {/* Hidden Native Camera & Gallery Inputs */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoFileChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileChange}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Primary CTA: Native Photo Capture (Phone & Tablet) */}
              <button
                type="button"
                disabled={isDecodingPhoto || isScanning}
                onClick={() => photoInputRef.current?.click()}
                className="min-h-[52px] px-4 py-3 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] disabled:opacity-50 text-white rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-sm transition-all cursor-pointer"
              >
                {isDecodingPhoto ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    <span>Lecture du QR Code...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5 shrink-0" />
                    <span>Prendre en photo le QR Code</span>
                  </>
                )}
              </button>

              {/* Secondary CTA: Live Camera Stream */}
              <button
                type="button"
                disabled={isDecodingPhoto || isScanning}
                onClick={() => {
                  if (cameraActive) {
                    stopLiveCamera();
                  } else {
                    startLiveCamera(cameraFacingMode);
                  }
                }}
                className={`min-h-[52px] px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  cameraActive
                    ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                }`}
              >
                {cameraActive ? (
                  <>
                    <VideoOff className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>Fermer la caméra</span>
                  </>
                ) : (
                  <>
                    <Video className="w-4 h-4 shrink-0 text-indigo-600" />
                    <span>Caméra en direct</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] text-slate-500">
                Sur téléphone ou tablette, photographiez directement le QR Code du billet papier ou écran.
              </span>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 shrink-0 ml-2 cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Choisir image</span>
              </button>
            </div>

            {/* Live Camera Viewfinder */}
            {cameraActive && (
              <div className="rounded-2xl overflow-hidden border-2 border-indigo-500 bg-slate-950 relative space-y-2 p-2">
                <div className="relative rounded-xl overflow-hidden aspect-4/3 bg-black flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover"
                  />
                  {/* QR Framing Reticle */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                    <div className="w-48 h-48 max-w-full max-h-full border-2 border-white/85 rounded-2xl shadow-[0_0_0_9999px_rgba(2,6,23,0.38)]" />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      startLiveCamera(
                        cameraFacingMode === 'environment' ? 'user' : 'environment'
                      )
                    }
                    className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] px-3 rounded-xl bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-xs cursor-pointer"
                    title="Changer d'objectif (arrière / avant)"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span>Retourner</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDecodingPhoto || isScanning}
                    onClick={handleCaptureLiveFrame}
                    className="flex-1 min-h-[46px] bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capturer la photo maintenant</span>
                  </button>
                </div>
              </div>
            )}

            {/* Camera / Photo Decoding Feedback Error */}
            {(photoStatusError || cameraError) && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col gap-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{photoStatusError || cameraError}</span>
                </div>
                {photoStatusError && (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="self-start min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Reprendre la photo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Hardware Douchette / Manual Barcode Input Box */}
          <form onSubmit={handleSubmit} className="space-y-1.5 pt-1 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <ScanLine className="w-3.5 h-3.5 text-indigo-600" />
              <span>Douchette USB/Bluetooth ou saisie manuelle du code :</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={manualCode}
                onChange={e => setManualCode(e.target.value)}
                placeholder="Bipez ou tapez le N° de billet ou Pass Saison (ex: PS-2026-0001)..."
                className="flex-1 min-h-[44px] bg-slate-50 border border-slate-300 focus:border-indigo-600 rounded-xl px-3.5 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:bg-white"
              />
              <button
                type="submit"
                disabled={!manualCode.trim() || isScanning}
                className="min-h-[44px] px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {isScanning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Contrôler</span>
                )}
              </button>
            </div>
          </form>

          {/* Latest Scan Result Banner */}
          {lastResult && (
            <div
              className={`p-4 rounded-2xl border space-y-2.5 ${
                lastResult.status === 'valid'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : lastResult.status === 'already_used'
                  ? 'bg-rose-50 border-rose-300 text-rose-950'
                  : lastResult.status === 'rejected_rule'
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : lastResult.status === 'unvalidated'
                  ? 'bg-sky-50 border-sky-300 text-sky-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2 font-bold text-sm">
                {lastResult.status === 'valid' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : lastResult.status === 'already_used' ? (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                ) : lastResult.status === 'rejected_rule' ? (
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                ) : lastResult.status === 'unvalidated' ? (
                  <RotateCcw className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <span>{lastResult.message}</span>
              </div>

              {lastResult.ticket && (
                <div className="pl-7 text-xs space-y-2">
                  <div className="space-y-0.5 opacity-90">
                    <div>
                      Tarif : <strong>{lastResult.ticket.ticketName}</strong> · Acheteur :{' '}
                      <strong>{lastResult.ticket.buyerName}</strong>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums">
                      Code : #{lastResult.ticket.barcode} · Prix en ligne :{' '}
                      {lastResult.ticket.price.toFixed(2).replace('.', ',')} €
                      {lastResult.ticket.eventName ? ` · ${lastResult.ticket.eventName}` : ''}
                    </div>
                  </div>

                  {lastResult.status === 'rejected_rule' && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-white/90 border border-amber-300 text-[11px] font-semibold text-amber-900">
                      Ce billet n’a <strong>pas été composté</strong> sur Billetweb (modifiable dans{' '}
                      <em>Admin &gt; Billetterie &gt; Billets Billetweb du jour</em>).
                    </div>
                  )}

                  {/* Exact Check-In Date & Time Display */}
                  {(lastResult.status === 'already_used' || formattedLastCheckin) &&
                    lastResult.status !== 'unvalidated' &&
                    lastResult.status !== 'rejected_rule' && (
                      <div
                        className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                          lastResult.status === 'already_used'
                            ? 'bg-white border-rose-300 text-rose-900 shadow-2xs'
                            : 'bg-white/80 border-emerald-200 text-emerald-900'
                        }`}
                      >
                        <Clock
                          className={`w-3.5 h-3.5 shrink-0 ${
                            lastResult.status === 'already_used'
                              ? 'text-rose-600'
                              : 'text-emerald-600'
                          }`}
                        />
                        <span>
                          Date et heure du contrôle :{' '}
                          <strong className="font-mono tabular-nums">
                            {formattedLastCheckin || 'Contrôlé précédemment (date non transmise)'}
                          </strong>
                          {lastResult.ticket.lane ? ` (${lastResult.ticket.lane})` : ''}
                        </span>
                      </div>
                    )}

                  {/* Un-validate ("Dévalider") Action Button for any scanned / already-validated ticket */}
                  {(lastResult.status === 'already_used' ||
                    (lastResult.status === 'valid' && lastResult.ticket.used)) && (
                    <div className="pt-0.5">
                      <button
                        type="button"
                        disabled={Boolean(unvalidatingBarcode)}
                        onClick={() => handleUnvalidateClick(lastResult.ticket!)}
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-50 ${
                          lastResult.status === 'already_used'
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                        }`}
                      >
                        {unvalidatingBarcode ===
                        (lastResult.ticket.barcode || lastResult.ticket.id) ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {lastResult.status === 'already_used'
                            ? 'Dévalider ce billet (Remettre valide sur Billetweb)'
                            : 'Annuler le scan / Dévalider ce billet'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Season Pass Holder Photo & Visit Statistics Verification Card */}
              {lastResult.seasonPass && (
                <div className="p-3 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-slate-900">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                      {lastResult.seasonPass.photoUrl ? (
                        <img
                          src={lastResult.seasonPass.photoUrl}
                          alt={`${lastResult.seasonPass.firstName} ${lastResult.seasonPass.lastName}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <IdCard className="w-7 h-7 text-indigo-500" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                        {lastResult.seasonPass.seasonLabel || 'Pass Saison'} ·{' '}
                        {getEffectiveSeasonPassStatus(lastResult.seasonPass, ticketConfig) ===
                        'expired'
                          ? 'Saison terminée (scan arrêté)'
                          : getEffectiveSeasonPassStatus(lastResult.seasonPass, ticketConfig) ===
                            'upcoming'
                          ? 'Saison à venir (pas encore actif)'
                          : getEffectiveSeasonPassStatus(lastResult.seasonPass, ticketConfig) ===
                            'suspended'
                          ? 'Suspendu'
                          : 'Actif'}
                      </div>
                      <div className="text-sm font-black text-slate-950 truncate">
                        <span className="uppercase">{lastResult.seasonPass.lastName}</span>{' '}
                        {lastResult.seasonPass.firstName}
                      </div>
                      <div className="text-xs font-mono text-slate-600 tabular-nums">
                        N° {lastResult.seasonPass.passNumber} · Fin de saison :{' '}
                        {formatPassValidityDate(
                          resolveSeasonPassValidUntil(lastResult.seasonPass, ticketConfig)
                        )}{' '}
                        ·{' '}
                        <strong className="text-indigo-700">
                          {lastResult.seasonPass.visits?.length || 0} venue
                          {(lastResult.seasonPass.visits?.length || 0) > 1 ? 's' : ''}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {lastResult.allowForceSeasonPassEntry && onForceSeasonPassEntry && (
                    <button
                      type="button"
                      onClick={() => {
                        const forced = onForceSeasonPassEntry(lastResult.seasonPass!);
                        setLastResult(forced);
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Valider une nouvelle venue</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Session Recent Scans */}
          {recentScans.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Derniers scans de la session ({recentScans.length})
              </div>
              <div className="space-y-1.5">
                {recentScans.slice(0, 10).map((scan, idx) => {
                  const scanCheckinDate = scan.ticket
                    ? formatBilletwebCheckinDate(scan.ticket.usedDate)
                    : null;
                  const canUnvalidate =
                    Boolean(scan.ticket) &&
                    scan.status !== 'unvalidated' &&
                    scan.status !== 'rejected_rule' &&
                    (scan.status === 'already_used' || Boolean(scan.ticket?.used));

                  return (
                    <div
                      key={idx}
                      className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800 truncate">
                          {scan.seasonPass
                            ? `Pass Saison — ${scan.seasonPass.lastName.toUpperCase()} ${scan.seasonPass.firstName}`
                            : scan.ticket
                            ? `${scan.ticket.ticketName} — ${scan.ticket.buyerName}`
                            : scan.message}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono flex flex-wrap items-center gap-x-1.5 tabular-nums">
                          <span>Scan à {scan.scannedAt}</span>
                          {scan.seasonPass ? (
                            <span>
                              · #{scan.seasonPass.passNumber} ({scan.seasonPass.visits?.length || 0} venues)
                            </span>
                          ) : null}
                          {scan.ticket ? <span>· #{scan.ticket.barcode}</span> : null}
                          {scan.ticket?.eventName ? (
                            <span className="truncate max-w-[180px]">
                              · {scan.ticket.eventName}
                            </span>
                          ) : null}
                          {scanCheckinDate && scan.status === 'already_used' ? (
                            <span className="text-rose-700 font-bold">
                              · Contrôlé le {scanCheckinDate}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canUnvalidate && scan.ticket && (
                          <button
                            type="button"
                            disabled={Boolean(unvalidatingBarcode)}
                            onClick={() => handleUnvalidateClick(scan.ticket!)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                            title="Dévalider ce billet sur Billetweb (le remettre en non composté)"
                          >
                            {unvalidatingBarcode ===
                            (scan.ticket.barcode || scan.ticket.id) ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            <span>Dévalider</span>
                          </button>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            scan.status === 'valid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : scan.status === 'already_used'
                              ? 'bg-rose-100 text-rose-800'
                              : scan.status === 'rejected_rule'
                              ? 'bg-amber-100 text-amber-900'
                              : scan.status === 'unvalidated'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {scan.status === 'valid'
                            ? scan.seasonPass
                              ? 'Entrée Pass ✓'
                              : 'Validé + Panier'
                            : scan.status === 'already_used'
                            ? 'Déjà utilisé'
                            : scan.status === 'rejected_rule'
                            ? 'Hors saison / Refusé'
                            : scan.status === 'unvalidated'
                            ? 'Dévalidé ✓'
                            : 'Refusé'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
