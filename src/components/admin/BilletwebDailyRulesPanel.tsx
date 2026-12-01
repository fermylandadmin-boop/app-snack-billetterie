import React, { useState, useEffect, useMemo } from 'react';
import {
  BilletwebCatalogEvent,
  BilletwebCatalogTicketType,
  BilletwebDayRule,
  Category,
  Product,
  TicketCustomizationConfig,
} from '../../types';
import {
  expandDateRangeKeys,
  formatDateKeyLongFr,
  formatDateKeyShortFr,
  getFrenchWeekdayIndex,
  getLocalDateKey,
  getRuleDisplayBadge,
  parseLocalDateKey,
  resolveBilletwebRuleForDate,
  RuleBadgeTone,
} from '../../utils/billetwebSchedule';
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Loader2,
  Sun,
  Leaf,
  AlertCircle,
  Search,
  Plus,
  X,
  Ticket,
  Download,
  CheckSquare,
  Square,
  RotateCcw,
  Copy,
  Sliders,
  Trash2,
  Edit3,
} from 'lucide-react';

interface BilletwebDailyRulesPanelProps {
  config: TicketCustomizationConfig;
  onSaveConfig: (nextConfig: TicketCustomizationConfig) => void;
  products?: Product[];
  categories?: Category[];
  onImportTariffToPos?: (product: Product) => void;
}

type EditorTargetMode = 'single_day' | 'multi_dates' | 'default_rule';

const FRENCH_WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const FRENCH_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

function detectSeasonTag(text: string): 'haute' | 'basse' | null {
  const lower = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (
    lower.includes('haute saison') ||
    lower.includes('pleine saison') ||
    lower.includes('haute-saison')
  ) {
    return 'haute';
  }
  if (
    lower.includes('basse saison') ||
    lower.includes('hors saison') ||
    lower.includes('basse-saison')
  ) {
    return 'basse';
  }
  return null;
}

function getToneClasses(tone: RuleBadgeTone): string {
  switch (tone) {
    case 'amber':
      return 'bg-amber-100 text-amber-900 border-amber-200';
    case 'sky':
      return 'bg-sky-100 text-sky-900 border-sky-200';
    case 'emerald':
      return 'bg-emerald-100 text-emerald-900 border-emerald-200';
    case 'rose':
      return 'bg-rose-100 text-rose-900 border-rose-200';
    case 'indigo':
    default:
      return 'bg-indigo-100 text-indigo-900 border-indigo-200';
  }
}

export const BilletwebDailyRulesPanel: React.FC<BilletwebDailyRulesPanelProps> = ({
  config,
  onSaveConfig,
  products = [],
  categories = [],
  onImportTariffToPos,
}) => {
  const todayKey = getLocalDateKey();

  // Billetweb catalog state
  const [catalogEvents, setCatalogEvents] = useState<BilletwebCatalogEvent[]>([]);
  const [configured, setConfigured] = useState<boolean>(true);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [manualTariffInput, setManualTariffInput] = useState<string>('');
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [importedKeyNotice, setImportedKeyNotice] = useState<string | null>(null);

  // Calendar navigation & editor target state
  const initialDateObj = parseLocalDateKey(todayKey);
  const [viewYear, setViewYear] = useState<number>(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDateObj.getMonth()); // 0..11
  const [editorTarget, setEditorTarget] = useState<EditorTargetMode>('single_day');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  // Multi-date & Period range programming state
  const [multiSelectedDates, setMultiSelectedDates] = useState<string[]>([]);
  const [rangeStartKey, setRangeStartKey] = useState<string>(todayKey);
  const [rangeEndKey, setRangeEndKey] = useState<string>(() => {
    const d = parseLocalDateKey(todayKey);
    d.setDate(d.getDate() + 14);
    return getLocalDateKey(d);
  });
  const [rangeWeekdays, setRangeWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  // Staging rule used when programming multiple dates at once
  const [stagedRule, setStagedRule] = useState<{
    mode: 'all' | 'custom';
    acceptedEventIds: string[];
    acceptedTicketKeys: string[];
    label?: string;
  }>(() => {
    const resolved = resolveBilletwebRuleForDate(config, todayKey);
    return {
      mode: resolved.restrictionMode,
      acceptedEventIds: resolved.acceptedEventIds,
      acceptedTicketKeys: resolved.acceptedTicketKeys,
      label: resolved.label,
    };
  });
  const [hasUnappliedMultiChanges, setHasUnappliedMultiChanges] = useState<boolean>(false);

  const scheduleByDate = useMemo(
    () => config.billetwebScheduleByDate || {},
    [config.billetwebScheduleByDate]
  );

  const scheduledDatesCount = useMemo(
    () => Object.keys(scheduleByDate).length,
    [scheduleByDate]
  );

  // Resolved rule currently active RIGHT NOW for Today on Scanettes
  const todayResolvedRule = useMemo(
    () => resolveBilletwebRuleForDate(config, todayKey),
    [config, todayKey]
  );

  // Resolved rule for the currently selected single day
  const selectedDayResolvedRule = useMemo(
    () => resolveBilletwebRuleForDate(config, selectedDateKey),
    [config, selectedDateKey]
  );

  // Active rule displayed in the checkboxes & mode switcher depending on editorTarget
  const activeEditorRule = useMemo(() => {
    if (editorTarget === 'multi_dates') {
      return stagedRule;
    }
    if (editorTarget === 'default_rule') {
      return {
        mode: (config.billetwebRestrictionMode === 'custom' ? 'custom' : 'all') as
          | 'all'
          | 'custom',
        acceptedEventIds: config.billetwebAcceptedEventIds || [],
        acceptedTicketKeys: config.billetwebAcceptedTicketKeys || [],
        label: undefined as string | undefined,
      };
    }
    return {
      mode: selectedDayResolvedRule.restrictionMode,
      acceptedEventIds: selectedDayResolvedRule.acceptedEventIds,
      acceptedTicketKeys: selectedDayResolvedRule.acceptedTicketKeys,
      label: selectedDayResolvedRule.label,
    };
  }, [editorTarget, stagedRule, config, selectedDayResolvedRule]);

  const restrictionMode = activeEditorRule.mode;
  const acceptedEventIds = activeEditorRule.acceptedEventIds;
  const acceptedTicketKeys = activeEditorRule.acceptedTicketKeys;

  const showToast = (msg: string) => {
    setSavedToast(msg);
    window.setTimeout(() => {
      setSavedToast(prev => (prev === msg ? null : prev));
    }, 3400);
  };

  const loadCatalog = async (forceRefresh: boolean = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMsg(null);

    try {
      const resp = await fetch(`/api/billetweb/catalog${forceRefresh ? '?refresh=1' : ''}`);
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Impossible de charger les événements Billetweb.');
      } else {
        setConfigured(Boolean(data.configured));
        setCatalogEvents(Array.isArray(data.events) ? data.events : []);
        setLastSyncAt(data.lastSyncAt || null);
      }
    } catch {
      setErrorMsg('Erreur réseau lors de la récupération des événements et billets Billetweb.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadCatalog(false);
  }, []);

  // Build 6-week Monday-first grid for current viewYear / viewMonth
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0, 0);
    const startOffset = getFrenchWeekdayIndex(firstOfMonth); // 0=Lun .. 6=Dim
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset, 12, 0, 0, 0);

    const cells: Array<{
      dateKey: string;
      dayNumber: number;
      inCurrentMonth: boolean;
      isToday: boolean;
      weekdayIndex: number;
    }> = [];

    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i,
        12,
        0,
        0,
        0
      );
      const key = getLocalDateKey(d);
      cells.push({
        dateKey: key,
        dayNumber: d.getDate(),
        inCurrentMonth: d.getMonth() === viewMonth && d.getFullYear() === viewYear,
        isToday: key === todayKey,
        weekdayIndex: getFrenchWeekdayIndex(d),
      });
    }

    return cells;
  }, [viewYear, viewMonth, todayKey]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleJumpToToday = () => {
    const d = parseLocalDateKey(todayKey);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDateKey(todayKey);
    setEditorTarget('single_day');
  };

  const handleCalendarCellClick = (dateKey: string) => {
    const clickedDate = parseLocalDateKey(dateKey);
    if (clickedDate.getMonth() !== viewMonth || clickedDate.getFullYear() !== viewYear) {
      setViewYear(clickedDate.getFullYear());
      setViewMonth(clickedDate.getMonth());
    }

    if (editorTarget === 'multi_dates') {
      setMultiSelectedDates(prev =>
        prev.includes(dateKey) ? prev.filter(d => d !== dateKey) : [...prev, dateKey].sort()
      );
      return;
    }

    setSelectedDateKey(dateKey);
    if (editorTarget === 'default_rule') {
      setEditorTarget('single_day');
    }
  };

  /**
   * Updates either:
   * - Single selected date in `billetwebScheduleByDate[selectedDateKey]` (instant save)
   * - Staging state when `editorTarget === 'multi_dates'` (ready to apply to selected dates)
   * - Global fallback rule when `editorTarget === 'default_rule'` (instant save)
   */
  const persistSelection = (
    nextMode: 'all' | 'custom',
    nextEventIds: string[],
    nextTicketKeys: string[],
    toastLabel?: string,
    explicitRuleLabel?: string
  ) => {
    const cleanEvents = Array.from(new Set(nextEventIds.map(s => s.trim()).filter(Boolean)));
    const cleanKeys = Array.from(new Set(nextTicketKeys.map(s => s.trim()).filter(Boolean)));

    if (editorTarget === 'multi_dates') {
      setStagedRule({
        mode: nextMode,
        acceptedEventIds: cleanEvents,
        acceptedTicketKeys: cleanKeys,
        label: explicitRuleLabel,
      });
      setHasUnappliedMultiChanges(true);
      return;
    }

    if (editorTarget === 'default_rule') {
      onSaveConfig({
        ...config,
        billetwebRestrictionMode: nextMode,
        billetwebAcceptedEventIds: cleanEvents,
        billetwebAcceptedTicketKeys: cleanKeys,
        billetwebScheduleByDate: scheduleByDate,
      });
      if (toastLabel) {
        showToast(`Règle par défaut mise à jour : ${toastLabel}`);
      }
      return;
    }

    // editorTarget === 'single_day' -> save override for `selectedDateKey` immediately
    const nextDayRule: BilletwebDayRule = {
      mode: nextMode,
      acceptedEventIds: cleanEvents,
      acceptedTicketKeys: cleanKeys,
      ...(explicitRuleLabel ? { label: explicitRuleLabel } : {}),
      updatedAt: new Date().toISOString(),
    };

    const nextSchedule: Record<string, BilletwebDayRule> = {
      ...scheduleByDate,
      [selectedDateKey]: nextDayRule,
    };

    onSaveConfig({
      ...config,
      billetwebScheduleByDate: nextSchedule,
    });

    if (toastLabel) {
      const dateDisplay =
        selectedDateKey === todayKey
          ? `Aujourd’hui (${formatDateKeyShortFr(selectedDateKey)})`
          : formatDateKeyShortFr(selectedDateKey);
      showToast(`${dateDisplay} : ${toastLabel}`);
    }
  };

  // Apply stagedRule to all multiSelectedDates
  const handleApplyToMultiDates = () => {
    if (multiSelectedDates.length === 0) return;

    const cleanEvents = Array.from(
      new Set(stagedRule.acceptedEventIds.map(s => s.trim()).filter(Boolean))
    );
    const cleanKeys = Array.from(
      new Set(stagedRule.acceptedTicketKeys.map(s => s.trim()).filter(Boolean))
    );

    const nextSchedule: Record<string, BilletwebDayRule> = { ...scheduleByDate };
    const nowIso = new Date().toISOString();

    for (const dateKey of multiSelectedDates) {
      nextSchedule[dateKey] = {
        mode: stagedRule.mode,
        acceptedEventIds: cleanEvents,
        acceptedTicketKeys: cleanKeys,
        ...(stagedRule.label ? { label: stagedRule.label } : {}),
        updatedAt: nowIso,
      };
    }

    onSaveConfig({
      ...config,
      billetwebScheduleByDate: nextSchedule,
    });

    setHasUnappliedMultiChanges(false);
    const badge = getRuleDisplayBadge({
      mode: stagedRule.mode,
      acceptedEventIds: cleanEvents,
      acceptedTicketKeys: cleanKeys,
      label: stagedRule.label,
    });
    showToast(
      `Programmation « ${badge.shortLabel} » enregistrée sur ${multiSelectedDates.length} jour(s)`
    );
  };

  // Reset a single day back to the default rule
  const handleResetSingleDate = (dateToReset: string) => {
    if (!scheduleByDate[dateToReset]) return;
    const nextSchedule = { ...scheduleByDate };
    delete nextSchedule[dateToReset];

    onSaveConfig({
      ...config,
      billetwebScheduleByDate: nextSchedule,
    });

    showToast(
      `Programmation du ${formatDateKeyShortFr(dateToReset)} effacée (retour à la règle par défaut)`
    );
  };

  // Clear custom schedule on all selected dates in multi mode
  const handleClearMultiDatesSchedule = () => {
    if (multiSelectedDates.length === 0) return;
    const nextSchedule = { ...scheduleByDate };
    let removedCount = 0;
    for (const d of multiSelectedDates) {
      if (nextSchedule[d]) {
        delete nextSchedule[d];
        removedCount++;
      }
    }
    if (removedCount === 0) return;

    onSaveConfig({
      ...config,
      billetwebScheduleByDate: nextSchedule,
    });

    showToast(`${removedCount} jour(s) remis sur la règle par défaut`);
  };

  // Clear past scheduled dates strictly before today
  const pastScheduledCount = useMemo(
    () => Object.keys(scheduleByDate).filter(k => k < todayKey).length,
    [scheduleByDate, todayKey]
  );

  const handleCleanPastDates = () => {
    if (pastScheduledCount === 0) return;
    const nextSchedule: Record<string, BilletwebDayRule> = {};
    for (const [k, v] of Object.entries(scheduleByDate)) {
      if (k >= todayKey) {
        nextSchedule[k] = v;
      }
    }
    onSaveConfig({
      ...config,
      billetwebScheduleByDate: nextSchedule,
    });
    showToast(`${pastScheduledCount} date(s) passée(s) nettoyée(s) du calendrier`);
  };

  // Switch from single_day to multi_dates preloaded with current day's rule so user can duplicate it easily
  const handleDuplicateCurrentDayToMulti = () => {
    setStagedRule({
      mode: restrictionMode,
      acceptedEventIds: [...acceptedEventIds],
      acceptedTicketKeys: [...acceptedTicketKeys],
      label: activeEditorRule.label,
    });
    setMultiSelectedDates([selectedDateKey]);
    setHasUnappliedMultiChanges(false);
    setEditorTarget('multi_dates');
  };

  // Period / Month selection helpers for Multi-Dates mode
  const handleSelectPeriodDates = () => {
    const generated = expandDateRangeKeys(rangeStartKey, rangeEndKey, rangeWeekdays);
    setMultiSelectedDates(prev => Array.from(new Set([...prev, ...generated])).sort());
  };

  const handleReplaceWithPeriodDates = () => {
    const generated = expandDateRangeKeys(rangeStartKey, rangeEndKey, rangeWeekdays);
    setMultiSelectedDates(generated);
  };

  const handleSelectCurrentMonthFilter = (predicate: (weekdayIdx: number) => boolean) => {
    const monthKeys = calendarCells
      .filter(c => c.inCurrentMonth && predicate(c.weekdayIndex))
      .map(c => c.dateKey);
    setMultiSelectedDates(monthKeys);
  };

  const toggleRangeWeekday = (dayIdx: number) => {
    setRangeWeekdays(prev =>
      prev.includes(dayIdx) ? prev.filter(d => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  };

  // Event & Ticket checkbox helpers
  const isTicketTypeChecked = (evId: string, ticketKey: string): boolean => {
    if (acceptedEventIds.includes(evId)) return true;
    const lowerTarget = ticketKey.toLowerCase();
    return acceptedTicketKeys.some(k => k.toLowerCase() === lowerTarget);
  };

  const isEventFullyChecked = (ev: BilletwebCatalogEvent): boolean => {
    if (acceptedEventIds.includes(ev.id)) return true;
    if (ev.ticketTypes.length === 0) return false;
    return ev.ticketTypes.every(t =>
      acceptedTicketKeys.some(k => k.toLowerCase() === t.key.toLowerCase())
    );
  };

  const isEventPartiallyChecked = (ev: BilletwebCatalogEvent): boolean => {
    if (isEventFullyChecked(ev)) return false;
    return ev.ticketTypes.some(t =>
      acceptedTicketKeys.some(k => k.toLowerCase() === t.key.toLowerCase())
    );
  };

  const handleToggleEvent = (ev: BilletwebCatalogEvent) => {
    // If currently in 'all' mode and user clicks a checkbox, switch to custom starting from all events checked except the toggled one!
    const baseEvents =
      restrictionMode === 'all' ? catalogEvents.map(e => e.id) : acceptedEventIds;
    const baseKeys =
      restrictionMode === 'all'
        ? [
            ...catalogEvents.flatMap(e => e.ticketTypes.map(t => t.key)),
            ...acceptedTicketKeys.filter(k => k.startsWith('*::')),
          ]
        : acceptedTicketKeys;

    const currentlyFull = restrictionMode === 'all' ? true : isEventFullyChecked(ev);
    const evPrefix = `${ev.id.toLowerCase()}::`;

    if (currentlyFull) {
      const nextEvents = baseEvents.filter(id => id !== ev.id);
      const nextKeys = baseKeys.filter(k => !k.toLowerCase().startsWith(evPrefix));
      persistSelection('custom', nextEvents, nextKeys, `Événement « ${ev.name} » décoché`);
    } else {
      const nextEvents = [...baseEvents, ev.id];
      const nextKeys = [
        ...baseKeys.filter(k => !k.toLowerCase().startsWith(evPrefix)),
        ...ev.ticketTypes.map(t => t.key),
      ];
      persistSelection('custom', nextEvents, nextKeys, `Événement « ${ev.name} » autorisé`);
    }
  };

  const handleToggleTicketType = (
    ev: BilletwebCatalogEvent,
    ticket: BilletwebCatalogTicketType
  ) => {
    const baseEvents =
      restrictionMode === 'all' ? catalogEvents.map(e => e.id) : acceptedEventIds;
    const baseKeys =
      restrictionMode === 'all'
        ? [
            ...catalogEvents.flatMap(e => e.ticketTypes.map(t => t.key)),
            ...acceptedTicketKeys.filter(k => k.startsWith('*::')),
          ]
        : acceptedTicketKeys;

    const currentlyChecked =
      restrictionMode === 'all' ? true : isTicketTypeChecked(ev.id, ticket.key);

    if (currentlyChecked) {
      const nextEvents = baseEvents.filter(id => id !== ev.id);
      let expandedKeys = [...baseKeys];
      if (baseEvents.includes(ev.id)) {
        const siblingKeys = ev.ticketTypes
          .filter(t => t.key.toLowerCase() !== ticket.key.toLowerCase())
          .map(t => t.key);
        expandedKeys = [...expandedKeys, ...siblingKeys];
      }
      const nextKeys = expandedKeys.filter(k => k.toLowerCase() !== ticket.key.toLowerCase());
      persistSelection('custom', nextEvents, nextKeys, `Tarif « ${ticket.name} » refusé`);
    } else {
      const nextKeys = [...baseKeys, ticket.key];
      const allSiblingsChecked =
        ev.ticketTypes.length > 0 &&
        ev.ticketTypes.every(
          t =>
            t.key.toLowerCase() === ticket.key.toLowerCase() ||
            nextKeys.some(k => k.toLowerCase() === t.key.toLowerCase())
        );
      const nextEvents = allSiblingsChecked ? [...baseEvents, ev.id] : baseEvents;
      persistSelection('custom', nextEvents, nextKeys, `Tarif « ${ticket.name} » accepté`);
    }
  };

  const handleSelectSeasonPreset = (targetSeason: 'haute' | 'basse') => {
    const matchedEvents: string[] = [];
    const matchedKeys: string[] = [];

    for (const ev of catalogEvents) {
      const evSeason = detectSeasonTag(ev.name);
      if (evSeason === targetSeason) {
        matchedEvents.push(ev.id);
        for (const t of ev.ticketTypes) {
          matchedKeys.push(t.key);
        }
        continue;
      }

      for (const t of ev.ticketTypes) {
        const tSeason = detectSeasonTag(t.name);
        if (tSeason === targetSeason) {
          matchedKeys.push(t.key);
        }
      }
    }

    const label = targetSeason === 'haute' ? 'Haute Saison' : 'Basse Saison';
    persistSelection(
      'custom',
      matchedEvents,
      matchedKeys,
      `Présélection « ${label} » activée`,
      label
    );
  };

  const handleSelectAllCustom = () => {
    const allEvIds = catalogEvents.map(ev => ev.id);
    const allKeys = catalogEvents.flatMap(ev => ev.ticketTypes.map(t => t.key));
    persistSelection('custom', allEvIds, allKeys, 'Tous les événements et billets cochés');
  };

  const handleClearAllCustom = () => {
    persistSelection(
      'custom',
      [],
      [],
      'Aucun billet autorisé (journée fermée / refus)',
      'Aucun / Fermé'
    );
  };

  const handleAddManualTariffRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualTariffInput.trim();
    if (!cleaned) return;
    const wildcardKey = `*::${cleaned}`;
    persistSelection(
      'custom',
      acceptedEventIds,
      [...acceptedTicketKeys, wildcardKey],
      `Billet « ${cleaned} » ajouté`,
      activeEditorRule.label
    );
    setManualTariffInput('');
  };

  const handleRemoveWildcardRule = (keyToRemove: string) => {
    const nextKeys = acceptedTicketKeys.filter(
      k => k.toLowerCase() !== keyToRemove.toLowerCase()
    );
    persistSelection('custom', acceptedEventIds, nextKeys, 'Règle manuelle retirée');
  };

  const handleImportTariffAsPosProduct = (ticket: BilletwebCatalogTicketType) => {
    if (!onImportTariffToPos) return;
    const billetterieCat =
      categories.find(c => c.module === 'billetterie')?.id || 'billets-entree';
    const safeSlug = `${ticket.eventId}-${ticket.name}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 90);

    const newProduct: Product = {
      id: `bw-prod-${safeSlug}`,
      name: ticket.name,
      module: 'billetterie',
      categoryId: billetterieCat,
      price: ticket.price,
      vatRate: 5.5,
      isAvailable: true,
      trackStock: false,
      visitorsPerUnit: ticket.name.toLowerCase().includes('famille') ? 4 : 1,
    };

    onImportTariffToPos(newProduct);
    setImportedKeyNotice(ticket.key);
    setTimeout(() => setImportedKeyNotice(null), 2500);
  };

  const wildcardRules = acceptedTicketKeys.filter(k => k.startsWith('*::'));

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalogEvents;
    return catalogEvents
      .map(ev => {
        const eventMatches = ev.name.toLowerCase().includes(q) || ev.id.toLowerCase().includes(q);
        if (eventMatches) return ev;
        const matchingTickets = ev.ticketTypes.filter(t => t.name.toLowerCase().includes(q));
        if (matchingTickets.length > 0) {
          return { ...ev, ticketTypes: matchingTickets };
        }
        return null;
      })
      .filter((e): e is BilletwebCatalogEvent => Boolean(e));
  }, [catalogEvents, searchQuery]);

  const totalImportedTickets = catalogEvents.reduce((sum, ev) => sum + ev.totalTickets, 0);
  const isEditingTodayDirectly =
    editorTarget === 'single_day' && selectedDateKey === todayKey;
  const selectedDayHasCustomSchedule = Boolean(scheduleByDate[selectedDateKey]);

  const stagedBadge = useMemo(
    () =>
      getRuleDisplayBadge({
        mode: stagedRule.mode,
        acceptedEventIds: stagedRule.acceptedEventIds,
        acceptedTicketKeys: stagedRule.acceptedTicketKeys,
        label: stagedRule.label,
      }),
    [stagedRule]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>Calendrier &amp; Billets Billetweb acceptés par jour</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Programmez vos journées à l’avance sur le calendrier (ex : <strong>Haute Saison</strong>,{' '}
            <strong>Basse Saison</strong>, week-ends, vacances) et modifiez n’importe quel jour à tout moment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadCatalog(true)}
          disabled={isRefreshing}
          className="min-h-[40px] px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer self-start shrink-0 shadow-2xs"
        >
          {isRefreshing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>Importer / Actualiser depuis Billetweb</span>
        </button>
      </div>

      {/* Confirmation Toast */}
      {savedToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedToast} (synchronisé en direct sur toutes les Scanettes)</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ACTIVE TODAY STATUS BAR (with 1-click Override Today button) */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                En vigueur aujourd’hui ({formatDateKeyLongFr(todayKey)})
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${getToneClasses(
                  todayResolvedRule.badge.tone
                )}`}
              >
                {todayResolvedRule.badge.shortLabel}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                {todayResolvedRule.source === 'calendar'
                  ? 'Programmé sur le calendrier'
                  : 'Règle par défaut'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {todayResolvedRule.badge.detailLabel} — appliqué automatiquement au contrôle Scanette.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isEditingTodayDirectly ? (
            <button
              type="button"
              onClick={handleJumpToToday}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modifier aujourd’hui</span>
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold inline-flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
              <span>Modification d’aujourd’hui active ci-dessous</span>
            </span>
          )}
        </div>
      </div>

      {/* INTERACTIVE CALENDAR CARD */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Segmented Mode Selector */}
        <div className="p-3 sm:p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setEditorTarget('single_day')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                editorTarget === 'single_day'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Jour par jour (Modifier)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (multiSelectedDates.length === 0) {
                  setMultiSelectedDates([selectedDateKey]);
                }
                setEditorTarget('multi_dates');
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                editorTarget === 'multi_dates'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Programmer plusieurs jours</span>
            </button>

            <button
              type="button"
              onClick={() => setEditorTarget('default_rule')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                editorTarget === 'default_rule'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Règle par défaut</span>
            </button>
          </div>

          {/* Month Navigation */}
          <div className="flex items-center justify-between sm:justify-end gap-2">
            <span className="text-[11px] font-mono text-slate-500 tabular-nums mr-1 hidden sm:inline">
              {scheduledDatesCount} jour(s) programmé(s)
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                aria-label="Mois précédent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="min-w-[148px] text-center text-xs sm:text-sm font-bold text-slate-900 px-2 tabular-nums">
                {FRENCH_MONTHS[viewMonth]} {viewYear}
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                aria-label="Mois suivant"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleJumpToToday}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Aujourd’hui
            </button>
          </div>
        </div>

        {/* Multi-Dates & Date Range Toolbar (visible when programming multiple days) */}
        {editorTarget === 'multi_dates' && (
          <div className="p-4 bg-indigo-50/50 border-b border-indigo-100 space-y-3">
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
              {/* Date Range + Weekday Picker */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800">
                  Sélectionner une période ou cliquer directement sur les cases du calendrier :
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                    <span>Du</span>
                    <input
                      type="date"
                      value={rangeStartKey}
                      onChange={e => setRangeStartKey(e.target.value)}
                      className="font-mono text-xs text-slate-900 focus:outline-none tabular-nums"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                    <span>Au</span>
                    <input
                      type="date"
                      value={rangeEndKey}
                      onChange={e => setRangeEndKey(e.target.value)}
                      className="font-mono text-xs text-slate-900 focus:outline-none tabular-nums"
                    />
                  </label>

                  {/* Weekday filter buttons */}
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                    {FRENCH_WEEKDAYS_SHORT.map((dayName, idx) => {
                      const active = rangeWeekdays.includes(idx);
                      return (
                        <button
                          key={dayName}
                          type="button"
                          onClick={() => toggleRangeWeekday(idx)}
                          className={`min-w-[34px] min-h-[30px] px-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          {dayName}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleReplaceWithPeriodDates}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Sélectionner cette période
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectPeriodDates}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    + Ajouter à la sélection
                  </button>
                </div>
              </div>

              {/* Quick shortcuts for displayed month */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectCurrentMonthFilter(w => w === 5 || w === 6)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Week-ends du mois
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCurrentMonthFilter(w => w >= 0 && w <= 4)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Semaine (Lun–Ven) du mois
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectCurrentMonthFilter(() => true)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer"
                >
                  Tout le mois
                </button>
                <button
                  type="button"
                  onClick={() => setMultiSelectedDates([])}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-[11px] font-semibold text-rose-700 cursor-pointer"
                >
                  Vider
                </button>
              </div>
            </div>

            {/* Apply Action Bar for Multi-Dates */}
            <div className="pt-2 border-t border-indigo-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-800 flex flex-wrap items-center gap-2">
                <span className="font-bold tabular-nums">
                  {multiSelectedDates.length} date(s) sélectionnée(s)
                </span>
                <span>· Réglage prêt à appliquer :</span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${getToneClasses(
                    stagedBadge.tone
                  )}`}
                >
                  {stagedBadge.shortLabel}
                </span>
                {hasUnappliedMultiChanges && (
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                    Cliquez sur « Enregistrer sur les {multiSelectedDates.length} date(s) » pour valider
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={multiSelectedDates.length === 0}
                  onClick={handleClearMultiDatesSchedule}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-rose-50 disabled:opacity-40 text-slate-700 hover:text-rose-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Remettre par défaut</span>
                </button>

                <button
                  type="button"
                  disabled={multiSelectedDates.length === 0}
                  onClick={handleApplyToMultiDates}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Enregistrer sur les {multiSelectedDates.length} date(s)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Calendar Grid (Monday -> Sunday) */}
        <div className="p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5">
            {FRENCH_WEEKDAYS_SHORT.map((day, idx) => (
              <div
                key={day}
                className={`text-center text-[11px] font-bold uppercase tracking-wider py-1 ${
                  idx >= 5 ? 'text-indigo-600' : 'text-slate-400'
                }`}
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarCells.map(cell => {
              const dayRule = scheduleByDate[cell.dateKey];
              const dayBadge = dayRule
                ? getRuleDisplayBadge({
                    mode: dayRule.mode,
                    acceptedEventIds: dayRule.acceptedEventIds || [],
                    acceptedTicketKeys: dayRule.acceptedTicketKeys || [],
                    label: dayRule.label,
                  })
                : null;

              const isSelectedSingle =
                editorTarget === 'single_day' && selectedDateKey === cell.dateKey;
              const isSelectedMulti =
                editorTarget === 'multi_dates' && multiSelectedDates.includes(cell.dateKey);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => handleCalendarCellClick(cell.dateKey)}
                  className={`min-h-[58px] sm:min-h-[70px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isSelectedSingle
                      ? 'bg-indigo-50/90 border-indigo-600 ring-2 ring-indigo-500/30'
                      : isSelectedMulti
                      ? 'bg-indigo-50 border-indigo-500 ring-1 ring-indigo-500'
                      : cell.isToday
                      ? 'bg-amber-50/40 border-amber-300 hover:border-indigo-400'
                      : cell.inCurrentMonth
                      ? 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                      : 'bg-slate-50/60 border-slate-100 opacity-55 hover:opacity-90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isSelectedSingle || isSelectedMulti
                          ? 'text-indigo-900'
                          : cell.isToday
                          ? 'text-amber-900'
                          : cell.inCurrentMonth
                          ? 'text-slate-800'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {cell.isToday && (
                      <span className="px-1.5 py-0.2 rounded bg-slate-900 text-white text-[9px] font-bold leading-tight">
                        Auj.
                      </span>
                    )}
                    {!cell.isToday && isSelectedMulti && (
                      <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    )}
                  </div>

                  <div className="w-full mt-1">
                    {dayBadge ? (
                      <div
                        className={`w-full px-1.5 py-0.5 rounded border text-[9px] sm:text-[10px] font-bold truncate leading-tight ${getToneClasses(
                          dayBadge.tone
                        )}`}
                        title={`${formatDateKeyShortFr(cell.dateKey)} : ${dayBadge.detailLabel}`}
                      >
                        {dayBadge.shortLabel}
                      </div>
                    ) : (
                      <div className="text-[9px] sm:text-[10px] text-slate-400 truncate px-0.5">
                        Par défaut
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Calendar Legend & Maintenance */}
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-300 border border-amber-400" />
                <span>Haute Saison</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-300 border border-sky-400" />
                <span>Basse Saison</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-300 border border-emerald-400" />
                <span>Tous billets</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-300 border border-indigo-400" />
                <span>Sélection sur mesure</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-300" />
                <span>Par défaut (non programmé)</span>
              </span>
            </div>

            {pastScheduledCount > 0 && (
              <button
                type="button"
                onClick={handleCleanPastDates}
                className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Nettoyer {pastScheduledCount} date(s) passée(s)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* CONTEXTUAL EDITOR HEADER: Shows clearly which day / group / default rule is being edited */}
      <div className="p-4 rounded-2xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          {editorTarget === 'single_day' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">
                  Réglage du {formatDateKeyLongFr(selectedDateKey)}
                </span>
                {selectedDateKey === todayKey && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black">
                    AUJOURD’HUI
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    selectedDayHasCustomSchedule
                      ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {selectedDayHasCustomSchedule
                    ? 'Jour programmé (modifiable à tout moment)'
                    : 'Utilise actuellement la règle par défaut'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Cliquez sur un mode ou cochez/décochez n’importe quel billet ci-dessous : le changement s’applique immédiatement au{' '}
                <strong className="font-mono">{formatDateKeyShortFr(selectedDateKey)}</strong>.
              </p>
            </>
          )}

          {editorTarget === 'multi_dates' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">
                  Programmation groupée ({multiSelectedDates.length} jour(s) sélectionné(s))
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Choisissez les billets autorisés ci-dessous puis cliquez sur « Enregistrer sur les{' '}
                {multiSelectedDates.length} date(s) ». Vous pourrez toujours modifier un jour particulier plus tard.
              </p>
            </>
          )}

          {editorTarget === 'default_rule' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">
                  Règle par défaut (jours sans programmation spécifique)
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                S’applique automatiquement tous les jours où aucune règle particulière n’a été enregistrée sur le calendrier.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {editorTarget === 'single_day' && (
            <>
              <button
                type="button"
                onClick={handleDuplicateCurrentDayToMulti}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                title="Copier les billets cochés de ce jour vers plusieurs dates du calendrier"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copier vers d’autres jours</span>
              </button>

              {selectedDayHasCustomSchedule && (
                <button
                  type="button"
                  onClick={() => handleResetSingleDate(selectedDateKey)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Réinitialiser ce jour</span>
                </button>
              )}
            </>
          )}

          {editorTarget === 'multi_dates' && (
            <button
              type="button"
              disabled={multiSelectedDates.length === 0}
              onClick={handleApplyToMultiDates}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Enregistrer sur les {multiSelectedDates.length} date(s)</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: All Accepted vs Custom Daily Filter */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() =>
            persistSelection(
              'all',
              acceptedEventIds,
              acceptedTicketKeys,
              'Tous les billets Billetweb valides sont acceptés',
              'Tous billets'
            )
          }
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
            restrictionMode === 'all'
              ? 'bg-emerald-50/80 border-emerald-400 ring-1 ring-emerald-400'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
              restrictionMode === 'all'
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 bg-white'
            }`}
          >
            {restrictionMode === 'all' && <Check className="w-3 h-3" />}
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">
              Accepter tous les billets Billetweb valides
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              Aucune restriction d’événement ni de saison sur ce créneau : tous les billets non utilisés passent au contrôle.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            persistSelection(
              'custom',
              acceptedEventIds,
              acceptedTicketKeys,
              'Filtrage des événements / billets cochés activé',
              activeEditorRule.label
            )
          }
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
            restrictionMode === 'custom'
              ? 'bg-indigo-50/80 border-indigo-500 ring-1 ring-indigo-500'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
              restrictionMode === 'custom'
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-300 bg-white'
            }`}
          >
            {restrictionMode === 'custom' && <Check className="w-3 h-3" />}
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">
              Accepter uniquement les événements / billets cochés ci-dessous
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
              Idéal pour séparer <strong>Haute Saison</strong>, <strong>Basse Saison</strong> ou événements spéciaux : tout billet non coché sera refusé sans être débité.
            </p>
          </div>
        </button>
      </div>

      {/* Quick Season Presets & Event/Tariff Checkboxes */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Présélections rapides :
            </span>
            <button
              type="button"
              onClick={() => handleSelectSeasonPreset('haute')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sun className="w-3.5 h-3.5 text-amber-600" />
              <span>Haute Saison uniquement</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectSeasonPreset('basse')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Leaf className="w-3.5 h-3.5 text-sky-600" />
              <span>Basse Saison uniquement</span>
            </button>

            <button
              type="button"
              onClick={handleSelectAllCustom}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer transition-colors"
            >
              Tout cocher
            </button>

            <button
              type="button"
              onClick={handleClearAllCustom}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold cursor-pointer transition-colors"
            >
              Tout décocher (Fermé)
            </button>
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filtrer un événement ou tarif..."
              className="w-full min-h-[36px] pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Warning if custom mode is selected with 0 events & 0 tickets checked */}
        {restrictionMode === 'custom' &&
          acceptedEventIds.length === 0 &&
          acceptedTicketKeys.length === 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Aucun événement ni billet n’est coché : tous les scans Billetweb seront refusés sur ce créneau (utile pour un jour de fermeture, sinon cochez au moins un événement ou tarif ci-dessous).
              </span>
            </div>
          )}

        {/* Events & Imported Ticket Tariffs List */}
        {isLoading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
            <span>Chargement des événements et billets importés depuis Billetweb...</span>
          </div>
        ) : !configured ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
            <p className="text-xs font-bold text-slate-800">
              API Billetweb non connectée (BILLETWEB_USER_ID / BILLETWEB_API_KEY)
            </p>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Renseignez vos clés API Billetweb pour afficher automatiquement tous vos événements et billets Haute / Basse saison, ou programmez dès maintenant les intitulés de billets autorisés ci-dessous sur votre calendrier.
            </p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            Aucun événement ou tarif Billetweb trouvé pour cette recherche. Cliquez sur « Importer / Actualiser depuis Billetweb » pour synchroniser vos derniers billets.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
              <span>
                {catalogEvents.length} événement(s) Billetweb · {totalImportedTickets} billet(s) importé(s)
              </span>
              {lastSyncAt && (
                <span>
                  Dernière synchro : {new Date(lastSyncAt).toLocaleTimeString('fr-FR')}
                </span>
              )}
            </div>

            {filteredEvents.map(ev => {
              const eventFull = restrictionMode === 'all' ? true : isEventFullyChecked(ev);
              const eventPartial =
                restrictionMode === 'custom' && isEventPartiallyChecked(ev);
              const evSeason = detectSeasonTag(ev.name);

              return (
                <div
                  key={ev.id}
                  className={`rounded-2xl border overflow-hidden transition-colors ${
                    eventFull && restrictionMode === 'custom'
                      ? 'border-indigo-300 bg-indigo-50/20'
                      : eventPartial
                      ? 'border-amber-300 bg-amber-50/15'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {/* Event Header Row */}
                  <div className="p-3.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleToggleEvent(ev)}
                      className="flex items-center gap-3 text-left cursor-pointer min-w-0 min-h-[40px]"
                    >
                      {eventFull ? (
                        <CheckSquare className="w-5 h-5 text-indigo-600 shrink-0" />
                      ) : eventPartial ? (
                        <div className="w-5 h-5 rounded border-2 border-indigo-600 bg-indigo-100 flex items-center justify-center shrink-0">
                          <div className="w-2.5 h-0.5 bg-indigo-700 rounded" />
                        </div>
                      ) : (
                        <Square className="w-5 h-5 text-slate-400 shrink-0" />
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            {ev.name}
                          </span>
                          {evSeason === 'haute' && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                              Haute Saison
                            </span>
                          )}
                          {evSeason === 'basse' && (
                            <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 text-[10px] font-bold">
                              Basse Saison
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          ID #{ev.id} · {ev.totalTickets} billet(s) vendu(s) ({ev.validTickets} à contrôler ·{' '}
                          {ev.usedTickets} déjà validé(s))
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          eventFull
                            ? 'bg-emerald-100 text-emerald-800'
                            : eventPartial
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {eventFull
                          ? 'Tout l’événement accepté'
                          : eventPartial
                          ? 'Certains billets seulement'
                          : 'Refusé'}
                      </span>
                    </div>
                  </div>

                  {/* Ticket Types / Tariffs inside Event */}
                  {ev.ticketTypes.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                      {ev.ticketTypes.map(ticket => {
                        const checked =
                          restrictionMode === 'all'
                            ? true
                            : isTicketTypeChecked(ev.id, ticket.key);
                        const tSeason = detectSeasonTag(ticket.name);
                        const alreadyInPosCatalog = products.some(
                          p =>
                            p.module === 'billetterie' &&
                            p.name.trim().toLowerCase() === ticket.name.trim().toLowerCase()
                        );

                        return (
                          <div
                            key={ticket.key}
                            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleTicketType(ev, ticket)}
                              className="flex items-center gap-3 text-left cursor-pointer flex-1 min-w-0 min-h-[40px]"
                            >
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-300 shrink-0" />
                              )}

                              <Ticket className="w-3.5 h-3.5 text-slate-400 shrink-0" />

                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span
                                  className={`text-xs font-semibold ${
                                    checked
                                      ? 'text-slate-900'
                                      : 'text-slate-400 line-through'
                                  }`}
                                >
                                  {ticket.name}
                                </span>

                                {tSeason === 'haute' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    Haute Saison
                                  </span>
                                )}
                                {tSeason === 'basse' && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                    Basse Saison
                                  </span>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-3 self-end sm:self-center shrink-0 text-[11px] font-mono tabular-nums">
                              <span className="text-slate-600 font-semibold">
                                {ticket.price.toFixed(2).replace('.', ',')} €
                              </span>
                              <span className="text-slate-500">
                                {ticket.totalCount} billet(s) ({ticket.validCount} dispo)
                              </span>

                              {onImportTariffToPos && !alreadyInPosCatalog && (
                                <button
                                  type="button"
                                  onClick={() => handleImportTariffAsPosProduct(ticket)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 font-sans font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  title="Importer ce tarif dans la grille de caisse Billetterie"
                                >
                                  {importedKeyNotice === ticket.key ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-600" />
                                      <span>Ajouté</span>
                                    </>
                                  ) : (
                                    <>
                                      <Download className="w-3 h-3" />
                                      <span>Importer en caisse</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-4 py-3 text-[11px] text-slate-400">
                      Aucun sous-tarif distinct détecté pour le moment sur cet événement — cocher l’événement autorisera tous ses billets.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Manual Tariff Name Rule (for tariffs with 0 sales yet or custom exact names) */}
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="text-xs font-bold text-slate-700">
            Autoriser manuellement un intitulé de billet Billetweb (même avant la 1re vente en ligne) :
          </div>
          <form onSubmit={handleAddManualTariffRule} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualTariffInput}
              onChange={e => setManualTariffInput(e.target.value)}
              placeholder="Ex : Billet Adulte Haute Saison, Pass Journée Basse Saison..."
              className="flex-1 min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={!manualTariffInput.trim()}
              className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter ce billet autorisé</span>
            </button>
          </form>

          {wildcardRules.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {wildcardRules.map(rule => {
                const displayName = rule.slice(3);
                return (
                  <span
                    key={rule}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-semibold"
                  >
                    <span>{displayName}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveWildcardRule(rule)}
                      className="text-indigo-500 hover:text-rose-600 cursor-pointer"
                      aria-label={`Supprimer ${displayName}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Save Reminder when in Multi-Dates Mode */}
        {editorTarget === 'multi_dates' && (
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Prêt à programmer{' '}
              <strong className="text-slate-900 tabular-nums">
                {multiSelectedDates.length} date(s)
              </strong>{' '}
              avec le réglage <strong>{stagedBadge.shortLabel}</strong>.
            </div>
            <button
              type="button"
              disabled={multiSelectedDates.length === 0}
              onClick={handleApplyToMultiDates}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Enregistrer sur les {multiSelectedDates.length} date(s) sélectionnée(s)</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
