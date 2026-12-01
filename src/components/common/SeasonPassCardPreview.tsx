import React from 'react';
import { QrCode } from 'lucide-react';
import { SeasonPass, TicketCustomizationConfig } from '../../types';
import {
  formatPassValidityDate,
  resolveConfiguredSeasonLabel,
  resolveSeasonPassStyle,
  resolveSeasonPassValidFrom,
  resolveSeasonPassValidUntil,
} from '../../utils/seasonPassUtils';

interface SeasonPassCardPreviewProps {
  pass: Pick<
    SeasonPass,
    | 'passNumber'
    | 'firstName'
    | 'lastName'
    | 'photoUrl'
    | 'seasonYear'
    | 'seasonLabel'
    | 'tariffName'
    | 'validFrom'
    | 'validUntil'
    | 'createdAt'
  >;
  qrDataUrl?: string;
  ticketConfig?: TicketCustomizationConfig;
  compact?: boolean;
}

/**
 * Live preview of the folding Recto + Verso Season Pass Card:
 * - Strictly square 90° corners (`rounded-none` everywhere)
 * - Verso attached directly (`gap-0`, central dashed fold line) to Recto
 * - Custom colors, custom logo, season-end validity & sales conditions on Verso
 */
export const SeasonPassCardPreview: React.FC<SeasonPassCardPreviewProps> = ({
  pass,
  qrDataUrl,
  ticketConfig,
  compact = false,
}) => {
  const style = resolveSeasonPassStyle(ticketConfig);
  const seasonLabel = resolveConfiguredSeasonLabel(ticketConfig, pass);
  const validFrom = resolveSeasonPassValidFrom(pass);
  const validUntil = resolveSeasonPassValidUntil(pass, ticketConfig);
  const formattedFrom = formatPassValidityDate(validFrom);
  const formattedUntil = formatPassValidityDate(validUntil);

  const initials =
    `${pass.firstName?.charAt(0) || ''}${pass.lastName?.charAt(0) || ''}`.toUpperCase() || 'PS';

  const termsLines = style.termsText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const footerContact =
    [style.addressLine, style.contactLine].filter(Boolean).join(' — ') || style.storeName;

  return (
    <div className="w-full space-y-2">
      <div className="text-[10px] font-mono text-slate-500 text-center">
        ✂ Découpe bords carrés (171,2 × 54 mm) · Recto &amp; Verso collés à plier sur l’axe central puis plastifier
      </div>

      {/* Horizontal scroll wrapper on very narrow mobile screens so both attached faces stay side-by-side */}
      <div className="w-full overflow-x-auto pb-1">
        <div
          className={`mx-auto grid grid-cols-2 gap-0 rounded-none shadow-sm ${
            compact ? 'min-w-[500px] max-w-[640px]' : 'min-w-[540px] max-w-[700px]'
          }`}
          style={{
            border: `2px solid ${style.primaryColor}`,
            backgroundColor: style.bodyBgColor,
          }}
        >
          {/* PARTIE 1 : RECTO (Bords carrés) */}
          <div
            className="aspect-[1.585/1] flex flex-col justify-between overflow-hidden rounded-none border-r border-dashed border-slate-500"
            style={{ backgroundColor: style.bodyBgColor }}
          >
            {/* Header */}
            <div
              className="px-3 py-2 flex items-center justify-between gap-2 rounded-none shrink-0"
              style={{
                backgroundColor: style.primaryColor,
                color: style.headerTextColor,
                borderBottom: `2px solid ${style.accentColor}`,
              }}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {style.logoUrl ? (
                  <img
                    src={style.logoUrl}
                    alt="Logo Parc"
                    referrerPolicy="no-referrer"
                    className="max-h-7 max-w-[68px] w-auto h-auto object-contain bg-white p-0.5 rounded-none shrink-0"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black tracking-tight leading-tight truncate">
                    {style.storeName}
                  </div>
                  <div
                    className="text-[8px] font-extrabold uppercase tracking-wider truncate"
                    style={{ color: style.accentColor }}
                  >
                    {pass.tariffName?.trim() || style.cardTitle}
                  </div>
                </div>
              </div>

              <span
                className="px-1.5 py-0.5 rounded-none text-[8px] font-black text-slate-950 whitespace-nowrap shrink-0"
                style={{ backgroundColor: style.accentColor }}
              >
                {seasonLabel}
              </span>
            </div>

            {/* Body */}
            <div className="flex-1 px-3 py-2 flex items-center justify-between gap-2.5 min-h-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-none bg-slate-100 overflow-hidden flex items-center justify-center shrink-0"
                  style={{ border: `1.5px solid ${style.primaryColor}` }}
                >
                  {pass.photoUrl ? (
                    <img
                      src={pass.photoUrl}
                      alt="Photo titulaire"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover rounded-none"
                    />
                  ) : (
                    <span className="text-xs font-black text-slate-400">{initials}</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[8px] font-extrabold uppercase tracking-wider text-slate-500">
                    Titulaire du Pass
                  </div>
                  <div className="text-xs sm:text-sm font-black text-slate-950 uppercase leading-tight truncate">
                    {pass.lastName?.trim() || 'NOM'}
                  </div>
                  <div className="text-[11px] font-bold text-slate-700 leading-tight truncate">
                    {pass.firstName?.trim() || 'Prénom'}
                  </div>
                  <div className="mt-1 font-mono text-[9px] font-bold text-slate-900 leading-snug tabular-nums">
                    <div>N° {pass.passNumber}</div>
                    <div className="text-slate-600">Fin de saison : {formattedUntil}</div>
                  </div>
                </div>
              </div>

              <div className="w-16 h-16 sm:w-18 sm:h-18 p-1 rounded-none border border-slate-300 bg-white flex items-center justify-center shrink-0">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code Pass"
                    className="w-full h-full object-contain rounded-none"
                  />
                ) : (
                  <QrCode className="w-9 h-9 text-slate-300" />
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-3 py-1 bg-slate-50 border-t border-slate-300 flex items-center justify-between gap-2 text-[8px] font-bold text-slate-600 rounded-none shrink-0">
              <span className="truncate">
                {seasonLabel} · Fin le {formattedUntil}
              </span>
              <span className="font-mono font-black text-slate-950 tabular-nums shrink-0">
                {pass.passNumber}
              </span>
            </div>
          </div>

          {/* PARTIE 2 : VERSO COLLÉ À LA PREMIÈRE PARTIE (Bords carrés) */}
          <div
            className="aspect-[1.585/1] flex flex-col justify-between overflow-hidden rounded-none"
            style={{ backgroundColor: style.bodyBgColor }}
          >
            {/* Verso Header */}
            <div
              className="px-3 py-1.5 flex items-center justify-between gap-2 rounded-none shrink-0"
              style={{
                backgroundColor: style.primaryColor,
                color: style.headerTextColor,
                borderBottom: `2px solid ${style.accentColor}`,
              }}
            >
              <span className="text-[8.5px] font-black uppercase tracking-wide leading-tight truncate">
                {style.termsTitle}
              </span>
              {style.logoUrl ? (
                <img
                  src={style.logoUrl}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="max-h-5 max-w-[48px] w-auto h-auto object-contain bg-white p-0.5 rounded-none shrink-0"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : null}
            </div>

            {/* Verso Terms Body */}
            <div className="flex-1 px-3 py-1.5 flex flex-col justify-between overflow-hidden min-h-0">
              <div className="space-y-0.5 overflow-hidden text-[7.5px] leading-[1.26] text-slate-800">
                {termsLines.length > 0 ? (
                  termsLines.map((line, i) => (
                    <p key={i} className="line-clamp-2">
                      {line}
                    </p>
                  ))
                ) : (
                  <p>
                    Pass strictement personnel et nominatif, valable uniquement pour la saison
                    jusqu’au {formattedUntil}.
                  </p>
                )}
              </div>

              <div
                className="mt-1 px-2 py-1 bg-slate-50 rounded-none flex items-center justify-between gap-2 text-[8px] font-extrabold text-slate-900 shrink-0 tabular-nums"
                style={{ border: `1px solid ${style.primaryColor}` }}
              >
                <span className="truncate">
                  Valable du {formattedFrom} au {formattedUntil}
                </span>
                <span className="font-mono font-black shrink-0">{pass.passNumber}</span>
              </div>
            </div>

            {/* Verso Footer */}
            <div className="px-3 py-1 bg-slate-50 border-t border-slate-300 flex items-center justify-between text-[8px] font-bold text-slate-600 rounded-none shrink-0">
              <span className="truncate">{footerContact}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="text-[10px] font-mono text-slate-400 text-center">
        ▲ Pliage central dos à dos (Recto à gauche · Verso conditions de vente collé à droite) ▲
      </div>
    </div>
  );
};
