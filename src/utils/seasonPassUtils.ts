import QRCode from 'qrcode';
import { Product, SeasonPass, TicketCustomizationConfig } from '../types';
import { DEFAULT_TICKET_CONFIG } from '../data/ticketConfig';

export const SEASON_PASS_QR_PREFIX = 'PARC_PASS:';

export function getLocalTodayDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Returns true if a product is a dedicated Season / Annual Pass tariff
 * managed exclusively inside Admin > Billetterie > Pass Saison.
 */
export function isSeasonPassTariffProduct(
  product: Pick<Product, 'module' | 'categoryId'>
): boolean {
  return product.module === 'billetterie' && product.categoryId === 'abonnements';
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function projectMonthDayToYear(baseDateKey: string, targetYear: number): string {
  const parts = baseDateKey.split('-');
  if (parts.length !== 3) return `${targetYear}-12-31`;
  const mm = parts[1];
  let dd = parts[2];
  if (mm === '02' && dd === '29' && !isLeapYear(targetYear)) {
    dd = '28';
  }
  return `${targetYear}-${mm}-${dd}`;
}

/**
 * Resolves the configured Season End Date (YYYY-MM-DD) for the default/current season.
 */
export function resolveConfiguredSeasonEndDate(
  ticketConfig?: TicketCustomizationConfig
): string {
  const currentYear = new Date().getFullYear();
  const byYearCurrent = ticketConfig?.seasonPassEndDatesByYear?.[String(currentYear)];
  if (byYearCurrent && /^\d{4}-\d{2}-\d{2}$/.test(byYearCurrent)) {
    return byYearCurrent;
  }
  if (
    ticketConfig?.seasonPassEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(ticketConfig.seasonPassEndDate)
  ) {
    return ticketConfig.seasonPassEndDate;
  }
  if (
    DEFAULT_TICKET_CONFIG.seasonPassEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(DEFAULT_TICKET_CONFIG.seasonPassEndDate)
  ) {
    return DEFAULT_TICKET_CONFIG.seasonPassEndDate;
  }
  return `${currentYear}-12-31`;
}

/**
 * Resolves the Season End Date (YYYY-MM-DD) for a specific target year (e.g. 2026, 2027).
 * Uses `seasonPassEndDatesByYear[year]` if explicitly set; otherwise projects the month/day
 * of `seasonPassEndDate` onto `year` so selling a 2027 pass in 2026 automatically targets
 * the end of the 2027 season.
 */
export function resolveSeasonEndDateForYear(
  year: number,
  ticketConfig?: TicketCustomizationConfig
): string {
  const safeYear =
    Number.isFinite(year) && year >= 2020 && year <= 2100
      ? Math.round(year)
      : new Date().getFullYear();

  const exactForYear = ticketConfig?.seasonPassEndDatesByYear?.[String(safeYear)];
  if (exactForYear && /^\d{4}-\d{2}-\d{2}$/.test(exactForYear)) {
    return exactForYear;
  }

  const baseDate =
    ticketConfig?.seasonPassEndDate && /^\d{4}-\d{2}-\d{2}$/.test(ticketConfig.seasonPassEndDate)
      ? ticketConfig.seasonPassEndDate
      : DEFAULT_TICKET_CONFIG.seasonPassEndDate || `${safeYear}-12-31`;

  if (baseDate.startsWith(`${safeYear}-`)) {
    return baseDate;
  }

  return projectMonthDayToYear(baseDate, safeYear);
}

/**
 * Returns the sorted list of season years configured in "Année à régler".
 * If `ticketConfig.seasonPassEndDatesByYear` contains at least one valid year,
 * returns those exact years sorted ascending (allowing the admin to add or delete years).
 * Otherwise defaults to `[fallbackCurrentYear, fallbackCurrentYear + 1]`.
 */
export function resolveConfiguredSeasonYears(
  ticketConfig?: TicketCustomizationConfig,
  fallbackCurrentYear: number = new Date().getFullYear()
): number[] {
  const rawMap = ticketConfig?.seasonPassEndDatesByYear;
  if (rawMap && typeof rawMap === 'object') {
    const yrs = Object.keys(rawMap)
      .map((k) => parseInt(k, 10))
      .filter((y) => Number.isFinite(y) && y >= 2020 && y <= 2100)
      .sort((a, b) => a - b);
    if (yrs.length > 0) {
      return yrs;
    }
  }
  return [fallbackCurrentYear, fallbackCurrentYear + 1];
}

/**
 * Infers the Season Year (e.g. 2026, 2027) associated with a Season Pass.
 */
export function resolveSeasonPassYear(
  pass: Pick<SeasonPass, 'seasonYear' | 'seasonLabel' | 'validUntil' | 'passNumber'>,
  fallbackYear: number = new Date().getFullYear()
): number {
  if (
    typeof pass.seasonYear === 'number' &&
    pass.seasonYear >= 2020 &&
    pass.seasonYear <= 2100
  ) {
    return Math.round(pass.seasonYear);
  }
  if (pass.seasonLabel) {
    const labelMatch = pass.seasonLabel.match(/\b(20\d{2})\b/);
    if (labelMatch) return parseInt(labelMatch[1], 10);
  }
  if (pass.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(pass.validUntil)) {
    const untilYear = parseInt(pass.validUntil.slice(0, 4), 10);
    if (!Number.isNaN(untilYear)) return untilYear;
  }
  if (pass.passNumber) {
    const numMatch = pass.passNumber.match(/^PS-(20\d{2})-/i);
    if (numMatch) return parseInt(numMatch[1], 10);
  }
  return fallbackYear;
}

/**
 * Generates the Season Label for a given target year (e.g. "SAISON 2027"),
 * adapting any custom base label in `ticketConfig.seasonPassSeasonLabel`.
 */
export function resolveConfiguredSeasonLabelForYear(
  year: number,
  ticketConfig?: TicketCustomizationConfig
): string {
  const base = ticketConfig?.seasonPassSeasonLabel?.trim();
  if (base) {
    if (/\b20\d{2}\b/.test(base)) {
      return base.replace(/\b20\d{2}\b/, String(year));
    }
    return `${base} ${year}`;
  }
  return `SAISON ${year}`;
}

/**
 * Resolves the Season Label shown on Season Pass cards (e.g. "SAISON 2026" or "SAISON 2027").
 */
export function resolveConfiguredSeasonLabel(
  ticketConfig?: TicketCustomizationConfig,
  pass?: Pick<SeasonPass, 'seasonYear' | 'seasonLabel' | 'validUntil' | 'passNumber'>
): string {
  if (pass) {
    const passYear = resolveSeasonPassYear(pass);
    const fromPass = pass.seasonLabel?.trim();
    if (fromPass && fromPass !== 'VALIDITÉ 1 AN' && fromPass.includes(String(passYear))) {
      return fromPass;
    }
    return resolveConfiguredSeasonLabelForYear(passYear, ticketConfig);
  }
  const fromConfig = ticketConfig?.seasonPassSeasonLabel?.trim();
  if (fromConfig) return fromConfig;
  return DEFAULT_TICKET_CONFIG.seasonPassSeasonLabel || `SAISON ${new Date().getFullYear()}`;
}

/**
 * Resolves the start validity date (YYYY-MM-DD) of a pass from `validFrom` or `createdAt`.
 */
export function resolveSeasonPassValidFrom(
  pass: Pick<SeasonPass, 'validFrom' | 'createdAt'>
): string {
  if (pass.validFrom && /^\d{4}-\d{2}-\d{2}$/.test(pass.validFrom)) {
    return pass.validFrom;
  }
  if (pass.createdAt) {
    const parsed = new Date(pass.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return getLocalTodayDateKey(parsed);
    }
  }
  return getLocalTodayDateKey();
}

/**
 * Resolves the Season End Date (YYYY-MM-DD) governing a Season Pass based on its `seasonYear`.
 */
export function resolveSeasonPassValidUntil(
  pass: Pick<
    SeasonPass,
    'seasonYear' | 'seasonLabel' | 'validFrom' | 'validUntil' | 'passNumber' | 'createdAt'
  >,
  ticketConfig?: TicketCustomizationConfig
): string {
  const passYear = resolveSeasonPassYear(pass);
  return resolveSeasonEndDateForYear(passYear, ticketConfig);
}

/**
 * Returns true if the pass's Season End Date has passed (today > seasonEndDateForYear).
 */
export function isSeasonPassExpired(
  pass: Pick<
    SeasonPass,
    | 'seasonYear'
    | 'seasonLabel'
    | 'validFrom'
    | 'validUntil'
    | 'passNumber'
    | 'createdAt'
    | 'status'
  >,
  ticketConfig?: TicketCustomizationConfig,
  referenceDateKey: string = getLocalTodayDateKey()
): boolean {
  const untilKey = resolveSeasonPassValidUntil(pass, ticketConfig);
  return Boolean(untilKey && untilKey < referenceDateKey);
}

/**
 * Returns true if the pass is sold in advance for a future season and its `validFrom` is after today.
 */
export function isSeasonPassNotStartedYet(
  pass: Pick<SeasonPass, 'validFrom' | 'createdAt'>,
  referenceDateKey: string = getLocalTodayDateKey()
): boolean {
  const fromKey = resolveSeasonPassValidFrom(pass);
  return Boolean(fromKey && referenceDateKey < fromKey);
}

export type EffectiveSeasonPassStatus = 'active' | 'upcoming' | 'suspended' | 'expired';

/**
 * Computes the effective status of a Season Pass:
 * - 'suspended' if manually suspended by an admin
 * - 'expired' if today > Season End Date for the pass's season year
 * - 'upcoming' if sold in advance for a future year (today < validFrom)
 * - 'active' otherwise
 */
export function getEffectiveSeasonPassStatus(
  pass: Pick<
    SeasonPass,
    | 'seasonYear'
    | 'seasonLabel'
    | 'validFrom'
    | 'validUntil'
    | 'passNumber'
    | 'createdAt'
    | 'status'
  >,
  ticketConfig?: TicketCustomizationConfig,
  referenceDateKey: string = getLocalTodayDateKey()
): EffectiveSeasonPassStatus {
  if (pass.status === 'suspended') return 'suspended';
  if (isSeasonPassExpired(pass, ticketConfig, referenceDateKey)) return 'expired';
  if (isSeasonPassNotStartedYet(pass, referenceDateKey)) return 'upcoming';
  return 'active';
}

/**
 * Adds +1 validity year to an existing Season Pass (e.g. extending a 2026 pass to 2027).
 */
export function extendSeasonPassByOneYear(
  pass: SeasonPass,
  ticketConfig?: TicketCustomizationConfig
): SeasonPass {
  const currentPassYear = resolveSeasonPassYear(pass);
  const nextYear = currentPassYear + 1;
  return {
    ...pass,
    seasonYear: nextYear,
    seasonLabel: resolveConfiguredSeasonLabelForYear(nextYear, ticketConfig),
    validUntil: resolveSeasonEndDateForYear(nextYear, ticketConfig),
    status: pass.status === 'suspended' ? 'suspended' : 'active',
  };
}

export function generateNextPassNumber(
  existingPasses: SeasonPass[],
  year: number = new Date().getFullYear()
): string {
  const prefix = `PS-${year}-`;
  let maxSeq = 0;

  for (const pass of existingPasses) {
    if (pass.passNumber && pass.passNumber.startsWith(prefix)) {
      const numPart = parseInt(pass.passNumber.slice(prefix.length), 10);
      if (!Number.isNaN(numPart) && numPart > maxSeq) {
        maxSeq = numPart;
      }
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function buildSeasonPassQrPayload(passNumber: string): string {
  return `${SEASON_PASS_QR_PREFIX}${passNumber.trim().toUpperCase()}`;
}

/**
 * Finds a matching SeasonPass from a raw QR payload ("PARC_PASS:PS-2026-0001")
 * or a manually typed pass number ("PS-2026-0001").
 */
export function findMatchingSeasonPass(
  rawCode: string,
  passes: SeasonPass[]
): SeasonPass | null {
  const cleaned = rawCode.trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase();
  const stripped = upper.startsWith(SEASON_PASS_QR_PREFIX)
    ? upper.slice(SEASON_PASS_QR_PREFIX.length).trim()
    : upper;

  return (
    passes.find(
      (p) =>
        p.qrPayload.toUpperCase() === upper ||
        p.passNumber.toUpperCase() === stripped ||
        p.id.toUpperCase() === stripped
    ) || null
  );
}

export function isSeasonPassCodeCandidate(rawCode: string): boolean {
  const upper = rawCode.trim().toUpperCase();
  return upper.startsWith(SEASON_PASS_QR_PREFIX) || /^PS-\d{4}-\d{1,6}$/.test(upper);
}

/**
 * Generates a high-contrast QR code PNG Data URL for display and printing.
 */
export async function generateSeasonPassQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

/**
 * Center-crops and compresses an uploaded image File or live <video> frame
 * into a crisp 360x360 square JPEG (~25-45 KB) safe for Cloud Firestore.
 */
export async function compressHolderPhotoFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non reconnu.'));
      img.onload = () => {
        try {
          resolve(cropElementToSquareJpeg(img, img.naturalWidth, img.naturalHeight));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses a custom logo image (preserving PNG transparency)
 * up to 340x140 px so it fits cleanly in Cloud Firestore settings.
 */
export async function compressPassLogoFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier logo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format logo non reconnu.'));
      img.onload = () => {
        try {
          const maxW = 340;
          const maxH = 140;
          const srcW = img.naturalWidth || 200;
          const srcH = img.naturalHeight || 80;
          const ratio = Math.min(maxW / srcW, maxH / srcH, 1);
          const targetW = Math.max(1, Math.round(srcW * ratio));
          const targetH = Math.max(1, Math.round(srcH * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas 2D indisponible.'));
            return;
          }
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function captureHolderPhotoFromVideo(video: HTMLVideoElement): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  return cropElementToSquareJpeg(video, vw, vh);
}

function cropElementToSquareJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number
): string {
  const TARGET_SIZE = 360;
  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponible.');
  }

  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.max(0, (srcWidth - side) / 2);
  const sy = Math.max(0, (srcHeight - side) / 2);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

  return canvas.toDataURL('image/jpeg', 0.8);
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatPassValidityDate(validUntil?: string): string {
  if (!validUntil) return 'Fin de saison';
  const parts = validUntil.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return validUntil;
}

export interface ResolvedSeasonPassStyle {
  storeName: string;
  cardTitle: string;
  primaryColor: string;
  accentColor: string;
  headerTextColor: string;
  bodyBgColor: string;
  logoUrl: string;
  termsTitle: string;
  termsText: string;
  addressLine: string;
  contactLine: string;
}

export function resolveSeasonPassStyle(
  ticketConfig?: TicketCustomizationConfig
): ResolvedSeasonPassStyle {
  const cfg = { ...DEFAULT_TICKET_CONFIG, ...(ticketConfig || {}) };
  const contactParts = [cfg.phone, cfg.website || cfg.email].filter(Boolean);
  return {
    storeName: cfg.storeName || 'FERMYLAND',
    cardTitle:
      cfg.seasonPassCardTitle || DEFAULT_TICKET_CONFIG.seasonPassCardTitle || 'PASS SAISON NOMINATIF',
    primaryColor:
      cfg.seasonPassPrimaryColor || DEFAULT_TICKET_CONFIG.seasonPassPrimaryColor || '#0f172a',
    accentColor:
      cfg.seasonPassAccentColor || DEFAULT_TICKET_CONFIG.seasonPassAccentColor || '#f59e0b',
    headerTextColor:
      cfg.seasonPassHeaderTextColor || DEFAULT_TICKET_CONFIG.seasonPassHeaderTextColor || '#ffffff',
    bodyBgColor:
      cfg.seasonPassBodyBgColor || DEFAULT_TICKET_CONFIG.seasonPassBodyBgColor || '#ffffff',
    logoUrl: cfg.seasonPassLogoUrl || '',
    termsTitle:
      cfg.seasonPassTermsTitle ||
      DEFAULT_TICKET_CONFIG.seasonPassTermsTitle ||
      'CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON',
    termsText: cfg.seasonPassTermsText || DEFAULT_TICKET_CONFIG.seasonPassTermsText || '',
    addressLine: cfg.address || '',
    contactLine: contactParts.join(' · '),
  };
}

/**
 * Generates printable HTML for a folding Recto + Verso Season Pass Card
 * (2 attached 85.6mm x 54mm faces = 171.2mm x 54mm total, 0mm gap, central fold line,
 * strictly SQUARE 90° corners `border-radius: 0 !important` for easy cutting, folding & laminating).
 */
export function generateSeasonPassCardPrintHtml(
  pass: SeasonPass,
  qrDataUrl: string,
  ticketConfig?: TicketCustomizationConfig
): string {
  const style = resolveSeasonPassStyle(ticketConfig);
  const safeStore = escapeHtml(style.storeName);
  const safeCardTitle = escapeHtml(pass.tariffName || style.cardTitle);
  const safeSeason = escapeHtml(resolveConfiguredSeasonLabel(ticketConfig, pass));
  const safeLastName = escapeHtml(pass.lastName.toUpperCase());
  const safeFirstName = escapeHtml(pass.firstName);
  const safePassNumber = escapeHtml(pass.passNumber);

  const resolvedFrom = resolveSeasonPassValidFrom(pass);
  const resolvedUntil = resolveSeasonPassValidUntil(pass, ticketConfig);
  const safeValidFrom = escapeHtml(formatPassValidityDate(resolvedFrom));
  const safeValidUntil = escapeHtml(formatPassValidityDate(resolvedUntil));

  const initials = escapeHtml(
    `${pass.firstName.charAt(0) || ''}${pass.lastName.charAt(0) || ''}`.toUpperCase()
  );

  const safeTermsTitle = escapeHtml(style.termsTitle);
  const termsLinesHtml = style.termsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<div class="term-line">${escapeHtml(line)}</div>`)
    .join('');

  const safeFooterContact = escapeHtml(
    [style.addressLine, style.contactLine].filter(Boolean).join(' — ') || safeStore
  );

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Pass Saison ${safePassNumber} - ${safeFirstName} ${safeLastName}</title>
  <style>
    @page {
      margin: 8mm;
      size: A4 portrait;
    }
    * {
      box-sizing: border-box;
      border-radius: 0 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 10px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #ffffff;
      color: #0f172a;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .cut-guide {
      font-size: 8.5pt;
      color: #334155;
      margin-bottom: 4mm;
      font-family: 'Courier New', Courier, monospace;
      text-align: center;
      line-height: 1.4;
    }
    /* Attached Recto + Verso Strip: 85.6mm + 85.6mm = 171.2mm x 54mm, square corners */
    .laminate-strip {
      width: 171.2mm;
      height: 54mm;
      display: flex;
      flex-direction: row;
      align-items: stretch;
      border: 1.5px solid ${style.primaryColor};
      background: ${style.bodyBgColor};
    }
    .pass-face {
      width: 85.6mm;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      background: ${style.bodyBgColor};
      position: relative;
    }
    .pass-recto {
      border-right: 1px dashed #64748b;
    }
    .card-header {
      background: ${style.primaryColor};
      color: ${style.headerTextColor};
      padding: 2.2mm 3.2mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
      border-bottom: 2px solid ${style.accentColor};
      min-height: 11.5mm;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 2.2mm;
      min-width: 0;
      flex: 1;
    }
    .brand-logo {
      max-height: 7.5mm;
      max-width: 18mm;
      width: auto;
      height: auto;
      object-fit: contain;
      background: #ffffff;
      padding: 0.5mm;
      flex-shrink: 0;
    }
    .brand-titles {
      min-width: 0;
      flex: 1;
    }
    .park-title {
      font-size: 9.2pt;
      font-weight: 900;
      letter-spacing: -0.01em;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .park-sub {
      font-size: 6pt;
      color: ${style.accentColor};
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 0.3mm;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .season-tag {
      font-size: 6.8pt;
      font-weight: 900;
      color: #0f172a;
      background: ${style.accentColor};
      padding: 0.9mm 1.8mm;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .card-body {
      flex: 1;
      padding: 2.4mm 3.2mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2.5mm;
    }
    .holder-left {
      display: flex;
      align-items: center;
      gap: 2.8mm;
      min-width: 0;
      flex: 1;
    }
    .holder-photo {
      width: 22mm;
      height: 22mm;
      object-fit: cover;
      border: 1.5px solid ${style.primaryColor};
      background: #f1f5f9;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 11pt;
      color: #475569;
    }
    .holder-info {
      min-width: 0;
      flex: 1;
    }
    .holder-label {
      font-size: 5.5pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #64748b;
      font-weight: 800;
    }
    .holder-lastname {
      font-size: 10pt;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.12;
      word-break: break-word;
    }
    .holder-firstname {
      font-size: 9pt;
      font-weight: 700;
      color: #334155;
      line-height: 1.15;
      margin-bottom: 1.2mm;
      word-break: break-word;
    }
    .pass-meta {
      font-family: 'Courier New', Courier, monospace;
      font-size: 6.4pt;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.3;
    }
    .qr-box {
      width: 23.5mm;
      height: 23.5mm;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0.8mm;
      border: 1px solid #cbd5e1;
      background: #ffffff;
    }
    .qr-box img {
      width: 21.5mm;
      height: 21.5mm;
      display: block;
    }
    .card-footer {
      padding: 1.3mm 3.2mm;
      background: #f8fafc;
      border-top: 1px solid #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 5.8pt;
      color: #334155;
      font-weight: 700;
    }
    .mono {
      font-family: 'Courier New', Courier, monospace;
      font-weight: 900;
      color: #0f172a;
    }
    /* VERSO (Right attached face) */
    .verso-header {
      background: ${style.primaryColor};
      color: ${style.headerTextColor};
      padding: 1.8mm 3.2mm;
      border-bottom: 2px solid ${style.accentColor};
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
    }
    .verso-title {
      font-size: 6.4pt;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      line-height: 1.15;
    }
    .verso-body {
      flex: 1;
      padding: 2mm 3.2mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .terms-list {
      font-size: 5.4pt;
      line-height: 1.28;
      color: #1e293b;
      display: flex;
      flex-direction: column;
      gap: 0.7mm;
      overflow: hidden;
    }
    .term-line {
      text-align: justify;
    }
    .verso-validity-banner {
      margin-top: 1mm;
      padding: 1mm 1.8mm;
      border: 1px solid ${style.primaryColor};
      background: #f8fafc;
      font-size: 5.6pt;
      font-weight: 800;
      color: #0f172a;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
    }
    .fold-indicator {
      margin-top: 2.5mm;
      font-size: 7.5pt;
      font-family: 'Courier New', Courier, monospace;
      color: #64748b;
      text-align: center;
    }
    @media print {
      body { padding: 0; }
      .cut-guide { margin-bottom: 3mm; }
    }
  </style>
</head>
<body>
  <div class="cut-guide">
    ✂ Découper sur le rectangle extérieur à bords carrés (171,2 × 54 mm) — Plier sur les pointillés centraux (Recto / Verso collés : 85,6 × 54 mm) puis plastifier
  </div>

  <div class="laminate-strip">
    <!-- PARTIE 1 : RECTO -->
    <div class="pass-face pass-recto">
      <div class="card-header">
        <div class="brand-left">
          ${
            style.logoUrl
              ? `<img class="brand-logo" src="${style.logoUrl}" alt="Logo" />`
              : ''
          }
          <div class="brand-titles">
            <div class="park-title">${safeStore}</div>
            <div class="park-sub">${safeCardTitle}</div>
          </div>
        </div>
        <div class="season-tag">${safeSeason}</div>
      </div>

      <div class="card-body">
        <div class="holder-left">
          ${
            pass.photoUrl
              ? `<img class="holder-photo" src="${pass.photoUrl}" alt="Photo titulaire" />`
              : `<div class="holder-photo">${initials || 'PS'}</div>`
          }
          <div class="holder-info">
            <div class="holder-label">Titulaire du Pass</div>
            <div class="holder-lastname">${safeLastName}</div>
            <div class="holder-firstname">${safeFirstName}</div>
            <div class="pass-meta">
              N° ${safePassNumber}<br/>
              Fin de saison : ${safeValidUntil}
            </div>
          </div>
        </div>

        <div class="qr-box">
          <img src="${qrDataUrl}" alt="QR Code Pass Saison" />
        </div>
      </div>

      <div class="card-footer">
        <span>${safeSeason} · Fin le ${safeValidUntil}</span>
        <span class="mono">${safePassNumber}</span>
      </div>
    </div>

    <!-- PARTIE 2 : VERSO COLLÉ À LA PREMIÈRE PARTIE -->
    <div class="pass-face pass-verso">
      <div class="verso-header">
        <div class="verso-title">${safeTermsTitle}</div>
        ${
          style.logoUrl
            ? `<img class="brand-logo" src="${style.logoUrl}" alt="Logo" style="max-height:5.5mm;" />`
            : ''
        }
      </div>

      <div class="verso-body">
        <div class="terms-list">
          ${
            termsLinesHtml ||
            `<div class="term-line">Pass strictement personnel et nominatif, valable uniquement pour la saison jusqu'au ${safeValidUntil}.</div>`
          }
        </div>

        <div class="verso-validity-banner">
          <span>Valable du ${safeValidFrom} au ${safeValidUntil}</span>
          <span class="mono">${safePassNumber}</span>
        </div>
      </div>

      <div class="card-footer">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${safeFooterContact}</span>
      </div>
    </div>
  </div>

  <div class="fold-indicator">
    ▲ AXE DE PLIAGE CENTRAL (Plier dos à dos avant plastification) ▲
  </div>
</body>
</html>`;
}
