import { BilletwebDayRule, TicketCustomizationConfig } from '../types';

export type RuleBadgeTone = 'emerald' | 'amber' | 'sky' | 'indigo' | 'rose';

export interface RuleDisplayBadge {
  shortLabel: string;
  detailLabel: string;
  tone: RuleBadgeTone;
}

export interface ResolvedBilletwebRule {
  date: string;
  source: 'calendar' | 'default';
  restrictionMode: 'all' | 'custom';
  acceptedEventIds: string[];
  acceptedTicketKeys: string[];
  label?: string;
  badge: RuleDisplayBadge;
}

/**
 * Returns local YYYY-MM-DD key without UTC timezone drift.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD key at local 12:00:00 to avoid DST midnight shifts.
 */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

/**
 * Converts JS getDay() (0=Sunday..6=Saturday) to French Monday-first index (0=Lun..6=Dim).
 */
export function getFrenchWeekdayIndex(date: Date): number {
  const jsDay = date.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function formatDateKeyLongFr(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  const formatted = d.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatDateKeyShortFr(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y}`;
}

function inferAutomaticSeasonLabel(
  eventIds: string[],
  ticketKeys: string[]
): 'Haute Saison' | 'Basse Saison' | null {
  const combined = [...eventIds, ...ticketKeys]
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!combined.trim()) return null;

  const hasHaute =
    combined.includes('haute saison') ||
    combined.includes('pleine saison') ||
    combined.includes('haute-saison');
  const hasBasse =
    combined.includes('basse saison') ||
    combined.includes('hors saison') ||
    combined.includes('basse-saison');

  if (hasHaute && !hasBasse) return 'Haute Saison';
  if (hasBasse && !hasHaute) return 'Basse Saison';
  return null;
}

export function getRuleDisplayBadge(rule: {
  mode: 'all' | 'custom';
  acceptedEventIds: string[];
  acceptedTicketKeys: string[];
  label?: string;
}): RuleDisplayBadge {
  if (rule.mode === 'all') {
    return {
      shortLabel: 'Tous billets',
      detailLabel: 'Tous les billets Billetweb valides sont acceptés',
      tone: 'emerald',
    };
  }

  const evCount = rule.acceptedEventIds.length;
  const keyCount = rule.acceptedTicketKeys.length;

  if (evCount === 0 && keyCount === 0) {
    return {
      shortLabel: 'Aucun / Fermé',
      detailLabel: 'Aucun billet Billetweb accepté',
      tone: 'rose',
    };
  }

  const countParts: string[] = [];
  if (evCount > 0) countParts.push(`${evCount} évén.`);
  if (keyCount > 0) countParts.push(`${keyCount} tarif(s)`);
  const countsSummary = countParts.join(' · ');

  const effectiveLabel =
    rule.label || inferAutomaticSeasonLabel(rule.acceptedEventIds, rule.acceptedTicketKeys);

  if (effectiveLabel === 'Haute Saison') {
    return {
      shortLabel: 'Haute Saison',
      detailLabel: `Haute Saison (${countsSummary})`,
      tone: 'amber',
    };
  }

  if (effectiveLabel === 'Basse Saison') {
    return {
      shortLabel: 'Basse Saison',
      detailLabel: `Basse Saison (${countsSummary})`,
      tone: 'sky',
    };
  }

  return {
    shortLabel: effectiveLabel || (evCount > 0 && keyCount === 0 ? `${evCount} évén.` : `${keyCount} tarif(s)`),
    detailLabel: effectiveLabel
      ? `${effectiveLabel} (${countsSummary})`
      : `Sélection sur mesure (${countsSummary})`,
    tone: 'indigo',
  };
}

/**
 * Resolves the active Billetweb acceptance rule for a given date (defaults to today in local time).
 * Checks the per-day calendar schedule first, then falls back to the default rule in TicketCustomizationConfig.
 */
export function resolveBilletwebRuleForDate(
  config?: TicketCustomizationConfig,
  dateKey?: string
): ResolvedBilletwebRule {
  const targetDate = dateKey || getLocalDateKey();
  const scheduled: BilletwebDayRule | undefined = config?.billetwebScheduleByDate?.[targetDate];

  if (scheduled) {
    const mode: 'all' | 'custom' = scheduled.mode === 'custom' ? 'custom' : 'all';
    const acceptedEventIds = Array.isArray(scheduled.acceptedEventIds)
      ? scheduled.acceptedEventIds
      : [];
    const acceptedTicketKeys = Array.isArray(scheduled.acceptedTicketKeys)
      ? scheduled.acceptedTicketKeys
      : [];

    return {
      date: targetDate,
      source: 'calendar',
      restrictionMode: mode,
      acceptedEventIds,
      acceptedTicketKeys,
      label: scheduled.label,
      badge: getRuleDisplayBadge({
        mode,
        acceptedEventIds,
        acceptedTicketKeys,
        label: scheduled.label,
      }),
    };
  }

  const defaultMode: 'all' | 'custom' =
    config?.billetwebRestrictionMode === 'custom' ? 'custom' : 'all';
  const defaultEventIds = Array.isArray(config?.billetwebAcceptedEventIds)
    ? config!.billetwebAcceptedEventIds!
    : [];
  const defaultTicketKeys = Array.isArray(config?.billetwebAcceptedTicketKeys)
    ? config!.billetwebAcceptedTicketKeys!
    : [];

  return {
    date: targetDate,
    source: 'default',
    restrictionMode: defaultMode,
    acceptedEventIds: defaultEventIds,
    acceptedTicketKeys: defaultTicketKeys,
    badge: getRuleDisplayBadge({
      mode: defaultMode,
      acceptedEventIds: defaultEventIds,
      acceptedTicketKeys: defaultTicketKeys,
    }),
  };
}

/**
 * Generates all local YYYY-MM-DD keys between startKey and endKey (inclusive),
 * optionally filtered by French weekday index (0=Lundi .. 6=Dimanche).
 */
export function expandDateRangeKeys(
  startKey: string,
  endKey: string,
  allowedFrenchWeekdays?: number[]
): string[] {
  if (!startKey || !endKey) return [];
  const start = parseLocalDateKey(startKey);
  const end = parseLocalDateKey(endKey);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

  const from = start.getTime() <= end.getTime() ? start : end;
  const to = start.getTime() <= end.getTime() ? end : start;

  const allowedSet =
    allowedFrenchWeekdays && allowedFrenchWeekdays.length > 0
      ? new Set(allowedFrenchWeekdays)
      : null;

  const result: string[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 12, 0, 0, 0);
  // Cap at 735 days (2 years) to prevent accidental huge ranges
  let safetyCounter = 0;

  while (cursor.getTime() <= to.getTime() && safetyCounter < 735) {
    const weekday = getFrenchWeekdayIndex(cursor);
    if (!allowedSet || allowedSet.has(weekday)) {
      result.push(getLocalDateKey(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
    safetyCounter++;
  }

  return result;
}
