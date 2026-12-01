import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Product,
  SeasonPass,
  TicketCustomizationConfig,
  VatRateConfig,
} from '../../types';
import { DEFAULT_TICKET_CONFIG } from '../../data/ticketConfig';
import {
  generateNextPassNumber,
  buildSeasonPassQrPayload,
  generateSeasonPassQrDataUrl,
  compressHolderPhotoFromFile,
  compressPassLogoFromFile,
  captureHolderPhotoFromVideo,
  generateSeasonPassCardPrintHtml,
  formatPassValidityDate,
  getLocalTodayDateKey,
  isSeasonPassTariffProduct,
  resolveConfiguredSeasonEndDate,
  resolveSeasonEndDateForYear,
  resolveConfiguredSeasonYears,
  resolveSeasonPassYear,
  resolveConfiguredSeasonLabel,
  resolveConfiguredSeasonLabelForYear,
  resolveSeasonPassValidFrom,
  resolveSeasonPassValidUntil,
  getEffectiveSeasonPassStatus,
  extendSeasonPassByOneYear,
} from '../../utils/seasonPassUtils';
import { triggerPrintContent } from '../../utils/printUtils';
import { SeasonPassCardPreview } from '../common/SeasonPassCardPreview';
import {
  IdCard,
  Search,
  Camera,
  Video,
  VideoOff,
  SwitchCamera,
  Upload,
  Printer,
  BarChart3,
  Clock,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Trash2,
  Edit2,
  X,
  CheckCircle2,
  Ban,
  Download,
  UserCheck,
  ScanLine,
  Palette,
  FileText,
  RotateCcw,
  Check,
  Plus,
  Minus,
  ShoppingCart,
  Tag,
  Eye,
  EyeOff,
  Users,
} from 'lucide-react';

interface SeasonPassesManagerProps {
  seasonPasses: SeasonPass[];
  products?: Product[];
  vatRates?: VatRateConfig[];
  defaultVatRate?: number;
  ticketConfig?: TicketCustomizationConfig;
  activeSeller?: string;
  onSaveSeasonPass: (pass: SeasonPass) => void;
  onDeleteSeasonPass: (passId: string) => void;
  onRecordSeasonPassEntry: (pass: SeasonPass) => void;
  onRemoveSeasonPassVisit: (passId: string, visitId: string) => void;
  onSaveProduct?: (product: Product) => void;
  onDeleteProduct?: (id: string) => void;
  onToggleProductAvailability?: (id: string) => void;
  onSendPassTariffToPos?: (pass: SeasonPass, tariff: Product) => void;
  onSaveTicketConfig?: (config: TicketCustomizationConfig) => void;
  onOpenScanner?: () => void;
}

type AdminPassSubTab = 'directory' | 'tariffs' | 'analytics' | 'design';

const COLOR_PRESETS: Array<{
  label: string;
  primary: string;
  accent: string;
  headerText: string;
  bodyBg: string;
}> = [
  {
    label: 'Ardoise & Or',
    primary: '#0f172a',
    accent: '#f59e0b',
    headerText: '#ffffff',
    bodyBg: '#ffffff',
  },
  {
    label: 'Forêt & Ambre',
    primary: '#14532d',
    accent: '#fbbf24',
    headerText: '#ffffff',
    bodyBg: '#ffffff',
  },
  {
    label: 'Indigo Parc',
    primary: '#1e1b4b',
    accent: '#38bdf8',
    headerText: '#ffffff',
    bodyBg: '#ffffff',
  },
  {
    label: 'Bordeaux Prestige',
    primary: '#7f1d1d',
    accent: '#fcd34d',
    headerText: '#ffffff',
    bodyBg: '#fffbeb',
  },
  {
    label: 'Océan & Corail',
    primary: '#0f766e',
    accent: '#fb923c',
    headerText: '#ffffff',
    bodyBg: '#ffffff',
  },
];

export const SeasonPassesManager: React.FC<SeasonPassesManagerProps> = ({
  seasonPasses,
  products = [],
  vatRates = [],
  defaultVatRate = 10,
  ticketConfig,
  onSaveSeasonPass,
  onDeleteSeasonPass,
  onRecordSeasonPassEntry,
  onRemoveSeasonPassVisit,
  onSaveProduct,
  onDeleteProduct,
  onToggleProductAvailability,
  onSendPassTariffToPos,
  onSaveTicketConfig,
  onOpenScanner,
}) => {
  const currentYear = new Date().getFullYear();
  const [activeSubTab, setActiveSubTab] = useState<AdminPassSubTab>('directory');

  // Dedicated Season Pass Tariffs (managed exclusively here, excluded from Tarifs & Billets)
  const passTariffs = useMemo(() => {
    return products
      .filter((p) => isSeasonPassTariffProduct(p))
      .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, 'fr'));
  }, [products]);

  const availablePassTariffs = useMemo(
    () => passTariffs.filter((p) => p.isAvailable),
    [passTariffs]
  );

  // Merged Ticket / Season Pass Config
  const mergedCfg = useMemo(
    () => ({ ...DEFAULT_TICKET_CONFIG, ...(ticketConfig || {}) }),
    [ticketConfig]
  );

  const configuredYears = useMemo(
    () => resolveConfiguredSeasonYears(ticketConfig, currentYear),
    [ticketConfig, currentYear]
  );

  const configuredCurrentSeasonEndDate = useMemo(
    () => resolveConfiguredSeasonEndDate(ticketConfig),
    [ticketConfig]
  );
  const configuredSeasonLabel = useMemo(
    () => resolveConfiguredSeasonLabel(ticketConfig),
    [ticketConfig]
  );
  const todayKey = getLocalTodayDateKey();

  // Per-Year Season End Date Config Bar State (add / edit / delete configured years)
  const [configTargetYear, setConfigTargetYear] = useState<number>(
    () => configuredYears[0] ?? currentYear
  );
  const [seasonEndInput, setSeasonEndInput] = useState<string>(() =>
    resolveSeasonEndDateForYear(configuredYears[0] ?? currentYear, ticketConfig)
  );
  const [seasonLabelInput, setSeasonLabelInput] = useState(configuredSeasonLabel);
  const [seasonDateSavedFeedback, setSeasonDateSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!configuredYears.includes(configTargetYear)) {
      setConfigTargetYear(configuredYears[0] ?? currentYear);
    }
  }, [configuredYears, configTargetYear, currentYear]);

  useEffect(() => {
    setSeasonEndInput(resolveSeasonEndDateForYear(configTargetYear, ticketConfig));
  }, [configTargetYear, ticketConfig]);

  useEffect(() => {
    setSeasonLabelInput(configuredSeasonLabel);
  }, [configuredSeasonLabel]);

  const buildSeededEndDatesMap = useCallback((): Record<string, string> => {
    const rawMap = mergedCfg.seasonPassEndDatesByYear;
    if (rawMap && Object.keys(rawMap).length > 0) {
      return { ...rawMap };
    }
    const seeded: Record<string, string> = {};
    for (const yr of configuredYears) {
      seeded[String(yr)] = resolveSeasonEndDateForYear(yr, ticketConfig);
    }
    return seeded;
  }, [mergedCfg.seasonPassEndDatesByYear, configuredYears, ticketConfig]);

  const nextYearToAdd = useMemo(() => {
    let candidate = currentYear;
    while (configuredYears.includes(candidate) && candidate < 2099) {
      candidate += 1;
    }
    if (configuredYears.includes(candidate)) {
      return Math.min(2099, Math.max(...configuredYears) + 1);
    }
    return candidate;
  }, [configuredYears, currentYear]);

  const handleAddConfigYear = (yearToAdd: number) => {
    if (!onSaveTicketConfig || yearToAdd < 2020 || yearToAdd > 2099) return;
    const updatedMap = buildSeededEndDatesMap();
    updatedMap[String(yearToAdd)] =
      updatedMap[String(yearToAdd)] || resolveSeasonEndDateForYear(yearToAdd, ticketConfig);
    onSaveTicketConfig({
      ...mergedCfg,
      seasonPassEndDatesByYear: updatedMap,
    });
    setConfigTargetYear(yearToAdd);
    setSeasonDateSavedFeedback(`Année ${yearToAdd} ajoutée`);
    window.setTimeout(() => setSeasonDateSavedFeedback(null), 2500);
  };

  const handleDeleteConfigYear = (yearToDelete: number) => {
    if (!onSaveTicketConfig || configuredYears.length <= 1) return;
    const updatedMap = buildSeededEndDatesMap();
    delete updatedMap[String(yearToDelete)];

    const remainingYears = Object.keys(updatedMap)
      .map((k) => parseInt(k, 10))
      .filter((y) => Number.isFinite(y))
      .sort((a, b) => a - b);

    if (remainingYears.length === 0) return;

    const fallbackYear = remainingYears.includes(currentYear)
      ? currentYear
      : remainingYears[0];
    const nextPrimaryEndDate =
      updatedMap[String(currentYear)] ||
      updatedMap[String(fallbackYear)] ||
      configuredCurrentSeasonEndDate;

    onSaveTicketConfig({
      ...mergedCfg,
      seasonPassEndDate: nextPrimaryEndDate,
      seasonPassEndDatesByYear: updatedMap,
    });

    if (configTargetYear === yearToDelete) {
      setConfigTargetYear(fallbackYear);
    }
    setSeasonDateSavedFeedback(`Année ${yearToDelete} supprimée`);
    window.setTimeout(() => setSeasonDateSavedFeedback(null), 2500);
  };

  const handleSaveSeasonDateQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTicketConfig || !seasonEndInput) return;
    const updatedMap = buildSeededEndDatesMap();
    updatedMap[String(configTargetYear)] = seasonEndInput;
    onSaveTicketConfig({
      ...mergedCfg,
      seasonPassEndDate:
        configTargetYear === currentYear
          ? seasonEndInput
          : updatedMap[String(currentYear)] ||
            mergedCfg.seasonPassEndDate ||
            configuredCurrentSeasonEndDate,
      seasonPassEndDatesByYear: updatedMap,
      seasonPassSeasonLabel:
        seasonLabelInput.trim() || `SAISON ${currentYear}`,
    });
    setSeasonDateSavedFeedback(`Saison ${configTargetYear} enregistrée`);
    window.setTimeout(() => setSeasonDateSavedFeedback(null), 3000);
  };

  // Search, Filter & Sort (Directory Tab)
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'upcoming' | 'expired' | 'suspended'
  >('all');
  const [sortBy, setSortBy] = useState<'recent' | 'visits' | 'name'>('recent');

  // Unified Create / Edit Pass Modal State in Admin
  const [passModalMode, setPassModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingPass, setEditingPass] = useState<SeasonPass | null>(null);
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [modalSeasonYear, setModalSeasonYear] = useState<number>(currentYear);
  const [allowImmediateAccessBeforeSeason, setAllowImmediateAccessBeforeSeason] =
    useState<boolean>(false);
  const [selectedTariffId, setSelectedTariffId] = useState<string>('');
  const [passStatusInput, setPassStatusInput] = useState<'active' | 'suspended'>('active');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [modalPreviewQrUrl, setModalPreviewQrUrl] = useState<string>('');

  // Live Camera for Holder Photo in Modal
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Modals: Printable Recto-Verso Card & Per-Pass Visit Statistics
  const [cardModalPassId, setCardModalPassId] = useState<string | null>(null);
  const [cardModalQrUrl, setCardModalQrUrl] = useState<string>('');
  const [statsModalPassId, setStatsModalPassId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Dedicated Pass Tariff CRUD Modal State (Tab 2)
  const [isTariffFormOpen, setIsTariffFormOpen] = useState(false);
  const [editingTariff, setEditingTariff] = useState<Product | null>(null);
  const [tariffName, setTariffName] = useState('');
  const [tariffPrice, setTariffPrice] = useState('65');
  const [tariffVatRate, setTariffVatRate] = useState<number>(defaultVatRate);
  const [tariffVisitorsPerUnit, setTariffVisitorsPerUnit] = useState<number>(1);
  const [tariffAvailable, setTariffAvailable] = useState<boolean>(true);
  const [tariffError, setTariffError] = useState<string | null>(null);
  const [confirmDeleteTariffId, setConfirmDeleteTariffId] = useState<string | null>(null);

  // Card Design, Colors, Logo & Terms of Sale State (Tab 4)
  const [cardTitle, setCardTitle] = useState(
    mergedCfg.seasonPassCardTitle || 'PASS SAISON NOMINATIF'
  );
  const [primaryColor, setPrimaryColor] = useState(
    mergedCfg.seasonPassPrimaryColor || '#0f172a'
  );
  const [accentColor, setAccentColor] = useState(mergedCfg.seasonPassAccentColor || '#f59e0b');
  const [headerTextColor, setHeaderTextColor] = useState(
    mergedCfg.seasonPassHeaderTextColor || '#ffffff'
  );
  const [bodyBgColor, setBodyBgColor] = useState(mergedCfg.seasonPassBodyBgColor || '#ffffff');
  const [logoUrl, setLogoUrl] = useState(mergedCfg.seasonPassLogoUrl || '');
  const [termsTitle, setTermsTitle] = useState(
    mergedCfg.seasonPassTermsTitle || 'CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON'
  );
  const [termsText, setTermsText] = useState(mergedCfg.seasonPassTermsText || '');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [designSaveSuccess, setDesignSaveSuccess] = useState(false);
  const [specimenQrUrl, setSpecimenQrUrl] = useState<string>('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCardTitle(mergedCfg.seasonPassCardTitle || 'PASS SAISON NOMINATIF');
    setPrimaryColor(mergedCfg.seasonPassPrimaryColor || '#0f172a');
    setAccentColor(mergedCfg.seasonPassAccentColor || '#f59e0b');
    setHeaderTextColor(mergedCfg.seasonPassHeaderTextColor || '#ffffff');
    setBodyBgColor(mergedCfg.seasonPassBodyBgColor || '#ffffff');
    setLogoUrl(mergedCfg.seasonPassLogoUrl || '');
    setTermsTitle(
      mergedCfg.seasonPassTermsTitle || 'CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON'
    );
    setTermsText(mergedCfg.seasonPassTermsText || '');
  }, [mergedCfg]);

  useEffect(() => {
    let active = true;
    generateSeasonPassQrDataUrl('PARC_PASS:PS-2026-0001')
      .then((url) => {
        if (active) setSpecimenQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const draftTicketConfig: TicketCustomizationConfig = useMemo(
    () => ({
      ...mergedCfg,
      seasonPassEndDatesByYear: {
        ...buildSeededEndDatesMap(),
        ...(seasonEndInput && configuredYears.includes(configTargetYear)
          ? { [String(configTargetYear)]: seasonEndInput }
          : {}),
      },
      seasonPassSeasonLabel: seasonLabelInput.trim() || configuredSeasonLabel,
      seasonPassCardTitle: cardTitle,
      seasonPassPrimaryColor: primaryColor,
      seasonPassAccentColor: accentColor,
      seasonPassHeaderTextColor: headerTextColor,
      seasonPassBodyBgColor: bodyBgColor,
      seasonPassLogoUrl: logoUrl,
      seasonPassTermsTitle: termsTitle,
      seasonPassTermsText: termsText,
    }),
    [
      mergedCfg,
      buildSeededEndDatesMap,
      configuredYears,
      seasonEndInput,
      configTargetYear,
      seasonLabelInput,
      configuredSeasonLabel,
      cardTitle,
      primaryColor,
      accentColor,
      headerTextColor,
      bodyBgColor,
      logoUrl,
      termsTitle,
      termsText,
    ]
  );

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
          "Accès à la caméra refusé ou indisponible. Vous pouvez utiliser « Importer photo »."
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

  // Draft pass number & dates for Admin modal based on `modalSeasonYear`
  const nextPassNumberForModalYear = useMemo(
    () => generateNextPassNumber(seasonPasses, modalSeasonYear),
    [seasonPasses, modalSeasonYear]
  );

  const activeModalPassNumber =
    passModalMode === 'edit' && editingPass
      ? editingPass.passNumber
      : nextPassNumberForModalYear;
  const activeModalQrPayload =
    passModalMode === 'edit' && editingPass
      ? editingPass.qrPayload
      : buildSeasonPassQrPayload(nextPassNumberForModalYear);

  const modalSeasonEndDate = useMemo(
    () => resolveSeasonEndDateForYear(modalSeasonYear, ticketConfig),
    [modalSeasonYear, ticketConfig]
  );
  const modalSeasonLabel = useMemo(
    () => resolveConfiguredSeasonLabelForYear(modalSeasonYear, ticketConfig),
    [modalSeasonYear, ticketConfig]
  );

  const modalEffectiveValidFrom = useMemo(() => {
    if (passModalMode === 'edit' && editingPass) {
      const existingFrom = resolveSeasonPassValidFrom(editingPass);
      if (modalSeasonYear > currentYear) {
        return allowImmediateAccessBeforeSeason
          ? existingFrom <= todayKey
            ? existingFrom
            : todayKey
          : `${modalSeasonYear}-01-01`;
      }
      return existingFrom;
    }
    if (modalSeasonYear > currentYear && !allowImmediateAccessBeforeSeason) {
      return `${modalSeasonYear}-01-01`;
    }
    return todayKey;
  }, [
    passModalMode,
    editingPass,
    modalSeasonYear,
    currentYear,
    allowImmediateAccessBeforeSeason,
    todayKey,
  ]);

  useEffect(() => {
    if (!passModalMode) return;
    let active = true;
    generateSeasonPassQrDataUrl(activeModalQrPayload)
      .then((url) => {
        if (active) setModalPreviewQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [passModalMode, activeModalQrPayload]);

  const cardModalPass = useMemo(
    () => seasonPasses.find((p) => p.id === cardModalPassId) || null,
    [seasonPasses, cardModalPassId]
  );

  const statsModalPass = useMemo(
    () => seasonPasses.find((p) => p.id === statsModalPassId) || null,
    [seasonPasses, statsModalPassId]
  );

  useEffect(() => {
    if (!cardModalPass) {
      setCardModalQrUrl('');
      return;
    }
    let active = true;
    generateSeasonPassQrDataUrl(cardModalPass.qrPayload)
      .then((url) => {
        if (active) setCardModalQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cardModalPass]);

  const openCreateModal = (initialYear: number = currentYear) => {
    stopCamera();
    setPassModalMode('create');
    setEditingPass(null);
    setLastName('');
    setFirstName('');
    setPhotoUrl('');
    setModalSeasonYear(initialYear);
    setAllowImmediateAccessBeforeSeason(false);
    const defaultTariff =
      availablePassTariffs.find((p) => p.id === 'pass-annuel') ||
      availablePassTariffs[0] ||
      passTariffs[0];
    setSelectedTariffId(defaultTariff?.id || '');
    setPassStatusInput('active');
    setNotes('');
    setFormError(null);
    setCameraError(null);
  };

  const openEditModal = (pass: SeasonPass) => {
    stopCamera();
    const pYear = resolveSeasonPassYear(pass, currentYear);
    const pFrom = resolveSeasonPassValidFrom(pass);
    setPassModalMode('edit');
    setEditingPass(pass);
    setLastName(pass.lastName);
    setFirstName(pass.firstName);
    setPhotoUrl(pass.photoUrl || '');
    setModalSeasonYear(pYear);
    setAllowImmediateAccessBeforeSeason(pFrom <= todayKey);
    setSelectedTariffId(pass.tariffId || '');
    setPassStatusInput(pass.status === 'suspended' ? 'suspended' : 'active');
    setNotes(pass.notes || '');
    setFormError(null);
    setCameraError(null);
  };

  const closePassModal = () => {
    stopCamera();
    setPassModalMode(null);
    setEditingPass(null);
    setFormError(null);
  };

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

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoError(null);
    try {
      const compressed = await compressPassLogoFromFile(file);
      setLogoUrl(compressed);
    } catch {
      setLogoError('Impossible de charger ce logo. Utilisez une image PNG, JPG ou WebP.');
    }
  };

  const handlePrintPassCard = async (
    pass: SeasonPass,
    overrideConfig?: TicketCustomizationConfig
  ) => {
    try {
      const qrUrl =
        cardModalPass?.id === pass.id && cardModalQrUrl
          ? cardModalQrUrl
          : await generateSeasonPassQrDataUrl(pass.qrPayload);
      const html = generateSeasonPassCardPrintHtml(pass, qrUrl, overrideConfig || ticketConfig);
      triggerPrintContent(html, `Pass Saison ${pass.passNumber}`);
    } catch (err) {
      console.error('Erreur impression carte Pass Saison:', err);
    }
  };

  const selectedModalTariff = useMemo(
    () => passTariffs.find((t) => t.id === selectedTariffId),
    [passTariffs, selectedTariffId]
  );

  const finalizeAdminPassSubmit = async (
    actionMode: 'save_only' | 'save_and_pos' | 'save_and_print'
  ) => {
    const cleanLast = lastName.trim();
    const cleanFirst = firstName.trim();
    if (!cleanLast || !cleanFirst) {
      setFormError('Veuillez renseigner le Nom et le Prénom du titulaire.');
      return;
    }

    const nowIso = new Date().toISOString();
    let finalPass: SeasonPass;

    if (passModalMode === 'edit' && editingPass) {
      finalPass = {
        ...editingPass,
        lastName: cleanLast,
        firstName: cleanFirst,
        photoUrl: photoUrl || undefined,
        seasonYear: modalSeasonYear,
        tariffId: selectedModalTariff ? selectedModalTariff.id : editingPass.tariffId,
        tariffName: selectedModalTariff
          ? selectedModalTariff.name
          : selectedTariffId === ''
          ? undefined
          : editingPass.tariffName,
        tariffPrice: selectedModalTariff
          ? selectedModalTariff.price
          : selectedTariffId === ''
          ? undefined
          : editingPass.tariffPrice,
        seasonLabel: modalSeasonLabel,
        validFrom: modalEffectiveValidFrom,
        validUntil: modalSeasonEndDate,
        status: passStatusInput,
        notes: notes.trim() || undefined,
      };
    } else {
      finalPass = {
        id: `pass-${Date.now()}`,
        passNumber: nextPassNumberForModalYear,
        qrPayload: buildSeasonPassQrPayload(nextPassNumberForModalYear),
        lastName: cleanLast,
        firstName: cleanFirst,
        photoUrl: photoUrl || undefined,
        seasonYear: modalSeasonYear,
        tariffId: selectedModalTariff?.id,
        tariffName: selectedModalTariff?.name,
        tariffPrice: selectedModalTariff?.price,
        seasonLabel: modalSeasonLabel,
        validFrom: modalEffectiveValidFrom,
        validUntil: modalSeasonEndDate,
        status: passStatusInput,
        visits: [],
        createdAt: nowIso,
        notes: notes.trim() || undefined,
      };
    }

    closePassModal();

    if (actionMode === 'save_and_pos' && selectedModalTariff && onSendPassTariffToPos) {
      onSendPassTariffToPos(finalPass, selectedModalTariff);
      return;
    }

    onSaveSeasonPass(finalPass);

    if (actionMode === 'save_and_print') {
      await handlePrintPassCard(finalPass);
    }
  };

  const handleAddOneYearToExistingPass = (pass: SeasonPass) => {
    const extended = extendSeasonPassByOneYear(pass, ticketConfig);
    onSaveSeasonPass(extended);
  };

  const handleToggleSuspendPass = (pass: SeasonPass) => {
    onSaveSeasonPass({
      ...pass,
      status: pass.status === 'suspended' ? 'active' : 'suspended',
    });
  };

  // Dedicated Pass Tariff CRUD Handlers (Tab 2)
  const openCreateTariffForm = () => {
    setEditingTariff(null);
    setTariffName('');
    setTariffPrice('65');
    setTariffVatRate(defaultVatRate);
    setTariffVisitorsPerUnit(1);
    setTariffAvailable(true);
    setTariffError(null);
    setIsTariffFormOpen(true);
  };

  const openEditTariffForm = (tariff: Product) => {
    setEditingTariff(tariff);
    setTariffName(tariff.name);
    setTariffPrice(String(tariff.price));
    setTariffVatRate(tariff.vatRate ?? defaultVatRate);
    setTariffVisitorsPerUnit(tariff.visitorsPerUnit ?? 1);
    setTariffAvailable(tariff.isAvailable);
    setTariffError(null);
    setIsTariffFormOpen(true);
  };

  const handleSaveTariff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveProduct) return;

    const cleanName = tariffName.trim();
    const parsedPrice = parseFloat(String(tariffPrice).replace(',', '.'));
    if (!cleanName) {
      setTariffError('Veuillez saisir le nom du tarif de Pass Annuel / Saison.');
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setTariffError('Veuillez saisir un prix TTC valide (≥ 0 €).');
      return;
    }

    const savedProduct: Product = editingTariff
      ? {
          ...editingTariff,
          name: cleanName,
          categoryId: 'abonnements',
          module: 'billetterie',
          price: Math.round(parsedPrice * 100) / 100,
          vatRate: tariffVatRate,
          isAvailable: tariffAvailable,
          trackStock: false,
          visitorsPerUnit: Math.max(1, Math.round(tariffVisitorsPerUnit || 1)),
        }
      : {
          id: `pass-tarif-${Date.now()}`,
          name: cleanName,
          categoryId: 'abonnements',
          module: 'billetterie',
          price: Math.round(parsedPrice * 100) / 100,
          vatRate: tariffVatRate,
          isAvailable: tariffAvailable,
          trackStock: false,
          optionGroupIds: [],
          visitorsPerUnit: Math.max(1, Math.round(tariffVisitorsPerUnit || 1)),
        };

    onSaveProduct(savedProduct);
    setIsTariffFormOpen(false);
    setEditingTariff(null);
    setTariffError(null);
  };

  const handleSaveCardDesign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTicketConfig) return;
    onSaveTicketConfig(draftTicketConfig);
    setDesignSaveSuccess(true);
    window.setTimeout(() => setDesignSaveSuccess(false), 3500);
  };

  const handleResetDefaultDesign = () => {
    setCardTitle(DEFAULT_TICKET_CONFIG.seasonPassCardTitle || 'PASS SAISON NOMINATIF');
    setPrimaryColor(DEFAULT_TICKET_CONFIG.seasonPassPrimaryColor || '#0f172a');
    setAccentColor(DEFAULT_TICKET_CONFIG.seasonPassAccentColor || '#f59e0b');
    setHeaderTextColor(DEFAULT_TICKET_CONFIG.seasonPassHeaderTextColor || '#ffffff');
    setBodyBgColor(DEFAULT_TICKET_CONFIG.seasonPassBodyBgColor || '#ffffff');
    setLogoUrl('');
    setTermsTitle(
      DEFAULT_TICKET_CONFIG.seasonPassTermsTitle ||
        'CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON'
    );
    setTermsText(DEFAULT_TICKET_CONFIG.seasonPassTermsText || '');
  };

  // Global Season Pass KPIs & Comprehensive Analytics
  const analyticsData = useMemo(() => {
    const now = new Date();
    const currentTodayKey = getLocalTodayDateKey(now);
    const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    let activeCount = 0;
    let upcomingCount = 0;
    let expiredCount = 0;
    let suspendedCount = 0;
    let totalVisits = 0;
    let todayVisits = 0;
    let monthVisits = 0;
    let last7DaysVisits = 0;
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0]; // Lun=0 .. Dim=6

    const allEvents: Array<{
      visitId: string;
      timestamp: string;
      passId: string;
      passNumber: string;
      holderName: string;
      sellerName?: string;
    }> = [];

    for (const p of seasonPasses) {
      const effective = getEffectiveSeasonPassStatus(p, ticketConfig, currentTodayKey);
      if (effective === 'active') activeCount += 1;
      else if (effective === 'upcoming') upcomingCount += 1;
      else if (effective === 'expired') expiredCount += 1;
      else if (effective === 'suspended') suspendedCount += 1;

      const visits = Array.isArray(p.visits) ? p.visits : [];
      totalVisits += visits.length;
      const holderName = `${p.lastName.toUpperCase()} ${p.firstName}`.trim();

      for (const v of visits) {
        allEvents.push({
          visitId: v.id,
          timestamp: v.timestamp,
          passId: p.id,
          passNumber: p.passNumber,
          holderName,
          sellerName: v.sellerName,
        });
        const d = new Date(v.timestamp);
        if (!Number.isNaN(d.getTime())) {
          const vk = getLocalTodayDateKey(d);
          if (vk === currentTodayKey) todayVisits += 1;
          if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
            monthVisits += 1;
          }
          if (d.getTime() >= sevenDaysAgoMs) {
            last7DaysVisits += 1;
          }
          const jsDay = d.getDay();
          const frIdx = jsDay === 0 ? 6 : jsDay - 1;
          weekdayCounts[frIdx] += 1;
        }
      }
    }

    allEvents.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const topHolders = [...seasonPasses]
      .sort((a, b) => (b.visits?.length || 0) - (a.visits?.length || 0))
      .slice(0, 10);

    const avgVisits = seasonPasses.length > 0 ? totalVisits / seasonPasses.length : 0;
    const maxWeekday = Math.max(...weekdayCounts, 1);

    return {
      activeCount,
      upcomingCount,
      expiredCount,
      suspendedCount,
      totalVisits,
      todayVisits,
      monthVisits,
      last7DaysVisits,
      avgVisits,
      weekdayCounts,
      maxWeekday,
      allEvents,
      topHolders,
    };
  }, [seasonPasses, ticketConfig]);

  const filteredPasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const currentTodayKey = getLocalTodayDateKey();

    const list = seasonPasses.filter((p) => {
      const effective = getEffectiveSeasonPassStatus(p, ticketConfig, currentTodayKey);
      if (statusFilter !== 'all' && effective !== statusFilter) return false;
      if (!q) return true;
      const pYear = String(resolveSeasonPassYear(p));
      return (
        p.lastName.toLowerCase().includes(q) ||
        p.firstName.toLowerCase().includes(q) ||
        `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
        `${p.lastName} ${p.firstName}`.toLowerCase().includes(q) ||
        p.passNumber.toLowerCase().includes(q) ||
        (p.tariffName || '').toLowerCase().includes(q) ||
        pYear.includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortBy === 'visits') {
        return (b.visits?.length || 0) - (a.visits?.length || 0);
      }
      if (sortBy === 'name') {
        return (
          a.lastName.localeCompare(b.lastName, 'fr') ||
          a.firstName.localeCompare(b.firstName, 'fr')
        );
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return list;
  }, [seasonPasses, searchQuery, statusFilter, sortBy, ticketConfig]);

  // Detailed Stats for Single Selected Pass Modal
  const selectedPassStats = useMemo(() => {
    if (!statsModalPass) return null;
    const visits = [...(statsModalPass.visits || [])].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const now = new Date();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    let thisMonthCount = 0;
    let last7DaysCount = 0;
    const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

    for (const v of visits) {
      const d = new Date(v.timestamp);
      if (Number.isNaN(d.getTime())) continue;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        thisMonthCount += 1;
      }
      if (d.getTime() >= sevenDaysAgo) {
        last7DaysCount += 1;
      }
      const jsDay = d.getDay();
      const frIdx = jsDay === 0 ? 6 : jsDay - 1;
      weekdayCounts[frIdx] += 1;
    }

    const maxWeekday = Math.max(...weekdayCounts, 1);

    return {
      visits,
      total: visits.length,
      thisMonthCount,
      last7DaysCount,
      weekdayCounts,
      maxWeekday,
    };
  }, [statsModalPass]);

  const formatDateTimeFr = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })} à ${d.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  const handleExportAllPassesCsv = () => {
    const rows = [
      [
        'Numero_Pass',
        'Saison_Annee',
        'Nom',
        'Prenom',
        'Tarif_Pass',
        'Statut',
        'Debut_Validite',
        'Fin_De_Saison',
        'Total_Venues',
        'Derniere_Venue',
        'Notes',
      ],
    ];
    for (const p of seasonPasses) {
      const eff = getEffectiveSeasonPassStatus(p, ticketConfig);
      const pYear = resolveSeasonPassYear(p);
      const sortedV = [...(p.visits || [])].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      rows.push([
        p.passNumber,
        String(pYear),
        p.lastName,
        p.firstName,
        (p.tariffName || '').replace(/;/g, ','),
        eff === 'active'
          ? 'Actif_Saison'
          : eff === 'upcoming'
          ? `A_Venir_${pYear}`
          : eff === 'expired'
          ? 'Saison_Terminee'
          : 'Suspendu',
        resolveSeasonPassValidFrom(p),
        resolveSeasonPassValidUntil(p, ticketConfig),
        String(p.visits?.length || 0),
        sortedV[0] ? formatDateTimeFr(sortedV[0].timestamp) : '',
        (p.notes || '').replace(/;/g, ','),
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analyse_pass_saison_${getLocalTodayDateKey()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportSinglePassCsv = (pass: SeasonPass) => {
    const visits = [...(pass.visits || [])].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    const rows = [['Numero_Pass', 'Nom', 'Prenom', 'Date_Heure_Venue', 'Vendeur']];
    for (const v of visits) {
      rows.push([
        pass.passNumber,
        pass.lastName,
        pass.firstName,
        formatDateTimeFr(v.timestamp),
        v.sellerName || '',
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `venues_${pass.passNumber}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const specimenPass: SeasonPass = useMemo(() => {
    const firstExisting = seasonPasses[0];
    if (firstExisting) return firstExisting;
    return {
      id: 'specimen',
      passNumber: `PS-${currentYear}-0001`,
      qrPayload: `PARC_PASS:PS-${currentYear}-0001`,
      firstName: 'Lucas',
      lastName: 'DUPONT',
      seasonYear: currentYear,
      tariffName: passTariffs[0]?.name || 'Pass Saison Adulte',
      seasonLabel: configuredSeasonLabel,
      validFrom: todayKey,
      validUntil: configuredCurrentSeasonEndDate,
      status: 'active',
      visits: [],
      createdAt: new Date().toISOString(),
    };
  }, [
    seasonPasses,
    currentYear,
    passTariffs,
    configuredSeasonLabel,
    todayKey,
    configuredCurrentSeasonEndDate,
  ]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Pass Saison — Création, Saisons ({configuredYears.join(' / ')}), Tarifs &amp; Analyses
          </h2>
          <p className="text-xs text-slate-500">
            Créez un Pass pour les années configurées ({configuredYears.join(', ')}), ajoutez +1 an de validité en un clic et gérez vos tarifs dédiés.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => openCreateModal(configuredYears[0] ?? currentYear)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Créer un Pass ({configuredYears[0] ?? currentYear})</span>
          </button>

          {configuredYears.length > 1 && (
            <button
              type="button"
              onClick={() => openCreateModal(configuredYears[1])}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title={`Vendre dès maintenant un Pass pour la saison ${configuredYears[1]}`}
            >
              <CalendarPlus className="w-4 h-4 shrink-0" />
              <span>
                Pass {configuredYears[1]}
                {configuredYears[1] === currentYear + 1 ? ' (+1 an)' : ''}
              </span>
            </button>
          )}

          {onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4 shrink-0" />
              <span>Contrôler une entrée</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportAllPassesCsv}
            disabled={seasonPasses.length === 0}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Exporter CSV</span>
          </button>
        </div>
      </div>

      {/* Season End Date Parameter Bar by Year (add, edit & delete configured years) */}
      {onSaveTicketConfig && (
        <form
          onSubmit={handleSaveSeasonDateQuick}
          className="p-4 bg-white rounded-2xl border border-slate-200 flex flex-col xl:flex-row xl:items-end justify-between gap-4"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Dates de fin de saison par année (arrêt automatique du scan)</span>
            </div>
            <p className="text-xs text-slate-500">
              Ajoutez ou supprimez librement les années à régler : chaque Pass s’arrête à la date de fin correspondant à son année.
            </p>
            <div className="text-xs flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-slate-700">
              {configuredYears.map((yr, idx) => {
                const yrEnd = resolveSeasonEndDateForYear(yr, ticketConfig);
                const isEnded = yrEnd < todayKey;
                return (
                  <React.Fragment key={yr}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span>
                      Saison {yr} :{' '}
                      <strong
                        className={`font-mono tabular-nums ${
                          isEnded
                            ? 'text-amber-700'
                            : yr === currentYear
                            ? 'text-emerald-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {formatPassValidityDate(yrEnd)}
                      </strong>
                      {isEnded ? ' (terminée)' : yr === currentYear ? ' (active)' : ''}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5 shrink-0">
            {/* Year Selector for Season End Date with Add & Delete */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 block">
                Année à régler ({configuredYears.length})
              </label>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 min-h-[38px] flex-wrap">
                {configuredYears.map((yr) => {
                  const isSelected = configTargetYear === yr;
                  return (
                    <div
                      key={yr}
                      className={`inline-flex items-center rounded-lg transition-colors ${
                        isSelected
                          ? 'bg-white text-slate-950 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setConfigTargetYear(yr)}
                        className="pl-2.5 pr-1.5 py-1 text-xs font-bold font-mono tabular-nums cursor-pointer whitespace-nowrap"
                      >
                        {yr}
                      </button>
                      {configuredYears.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteConfigYear(yr);
                          }}
                          className="pr-1.5 pl-0.5 py-1 text-slate-400 hover:text-rose-600 cursor-pointer flex items-center justify-center"
                          title={`Supprimer l’année ${yr} des années à régler`}
                          aria-label={`Supprimer l’année ${yr}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {nextYearToAdd <= 2099 && (
                  <button
                    type="button"
                    onClick={() => handleAddConfigYear(nextYearToAdd)}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-indigo-700 hover:bg-white cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    title={`Ajouter l’année ${nextYearToAdd} aux années à régler`}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono tabular-nums">{nextYearToAdd}</span>
                  </button>
                )}

                {configuredYears.length > 0 &&
                  Math.max(...configuredYears) + 1 <= 2099 &&
                  Math.max(...configuredYears) + 1 !== nextYearToAdd && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAddConfigYear(Math.min(2099, Math.max(...configuredYears) + 1))
                      }
                      className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-600 hover:bg-white cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      title={`Ajouter l’année ${Math.max(...configuredYears) + 1}`}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span className="font-mono tabular-nums">
                        {Math.max(...configuredYears) + 1}
                      </span>
                    </button>
                  )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 block">
                Fin de saison {configTargetYear}
              </label>
              <input
                type="date"
                required
                value={seasonEndInput}
                onChange={(e) => setSeasonEndInput(e.target.value)}
                className="min-h-[38px] bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-slate-900 tabular-nums focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 block">
                Modèle mention carte
              </label>
              <input
                type="text"
                value={seasonLabelInput}
                onChange={(e) => setSeasonLabelInput(e.target.value)}
                placeholder={`Ex: SAISON ${currentYear}`}
                className="min-h-[38px] w-36 bg-slate-50 border border-slate-300 focus:border-indigo-600 focus:bg-white rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {seasonDateSavedFeedback || `Enregistrer ${configTargetYear}`}
                </span>
              </button>

              {configuredYears.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteConfigYear(configTargetYear)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  title={`Supprimer l’année ${configTargetYear} de la liste des années à régler`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Supprimer {configTargetYear}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">
            Pass Actifs / À venir (+1 an)
          </span>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
            {analyticsData.activeCount}
            {analyticsData.upcomingCount > 0 && (
              <span className="text-sm font-bold text-indigo-600">
                {' '}
                + {analyticsData.upcomingCount} à venir
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
            Sur {seasonPasses.length} abonné{seasonPasses.length > 1 ? 's' : ''} enregistré{seasonPasses.length > 1 ? 's' : ''}
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">
            Tarifs Pass configurés
          </span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {passTariffs.length}
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
            {availablePassTariffs.length} tarif{availablePassTariffs.length > 1 ? 's' : ''} en vente
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">Venues Cumulées</span>
          <div className="text-2xl font-extrabold text-indigo-600 font-mono tabular-nums">
            {analyticsData.totalVisits}
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
            Moy. {analyticsData.avgVisits.toFixed(1).replace('.', ',')} venue(s) / pass
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">Entrées Pass Aujourd’hui</span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {analyticsData.todayVisits}
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
            {analyticsData.monthVisits} ce mois-ci
          </span>
        </div>
      </div>

      {/* 4 Sub-Tabs Selector */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveSubTab('directory')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'directory'
              ? 'bg-white text-slate-950 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <IdCard className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Abonnés &amp; Création Pass ({seasonPasses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('tariffs')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'tariffs'
              ? 'bg-white text-slate-950 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Tag className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Tarifs Pass Annuels ({passTariffs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('analytics')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'analytics'
              ? 'bg-white text-slate-950 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Analyses &amp; Fréquentation</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('design')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'design'
              ? 'bg-white text-slate-950 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Design Carte, Logo &amp; Conditions</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1 : SUBSCRIBERS DIRECTORY, CREATION & MODIFICATION         */}
      {/* ============================================================== */}
      {activeSubTab === 'directory' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Rechercher par nom, prénom, année (${currentYear}, ${currentYear + 1}), tarif ou N° de Pass...`}
                className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'Tous' },
                    { id: 'active', label: 'Actifs' },
                    { id: 'upcoming', label: `À venir (${currentYear + 1}+)` },
                    { id: 'expired', label: 'Saison terminée' },
                    { id: 'suspended', label: 'Suspendus' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'visits' | 'name')}
                className="min-h-[36px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="recent">Plus récents</option>
                <option value="visits">Plus grand nombre de venues</option>
                <option value="name">Ordre alphabétique (A-Z)</option>
              </select>
            </div>
          </div>

          {filteredPasses.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto border border-indigo-100">
                <IdCard className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  {seasonPasses.length === 0
                    ? 'Aucun Pass Saison enregistré pour le moment'
                    : 'Aucun Pass Saison ne correspond à votre filtre'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {seasonPasses.length === 0
                    ? `Créez directement un Pass Saison ${currentYear} ou ${currentYear + 1} ici (avec ou sans impression) ou depuis la Caisse Billetterie.`
                    : 'Modifiez votre recherche ou changez le filtre de statut.'}
                </p>
              </div>
              {seasonPasses.length === 0 && (
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => openCreateModal(currentYear)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Créer un Pass {currentYear}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateModal(currentYear + 1)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-2 cursor-pointer"
                  >
                    <CalendarPlus className="w-4 h-4 shrink-0" />
                    <span>Vendre un Pass {currentYear + 1}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[11px]">
                    <tr>
                      <th className="p-3.5">Titulaire du Pass</th>
                      <th className="p-3.5">Tarif Pass</th>
                      <th className="p-3.5">N° Pass &amp; Saison de validité</th>
                      <th className="p-3.5 text-right">Venues</th>
                      <th className="p-3.5">Dernière venue</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPasses.map((pass) => {
                      const visitsCount = pass.visits?.length || 0;
                      const sortedVisits = [...(pass.visits || [])].sort(
                        (a, b) =>
                          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
                      );
                      const latestVisit = sortedVisits[0];
                      const passYear = resolveSeasonPassYear(pass, currentYear);
                      const effectiveStatus = getEffectiveSeasonPassStatus(pass, ticketConfig);
                      const resolvedFrom = resolveSeasonPassValidFrom(pass);
                      const resolvedUntil = resolveSeasonPassValidUntil(pass, ticketConfig);
                      const linkedTariff =
                        (pass.tariffId && passTariffs.find((t) => t.id === pass.tariffId)) ||
                        availablePassTariffs[0];

                      return (
                        <tr key={pass.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* Holder Photo & Name */}
                          <td className="p-3.5">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-none bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                                {pass.photoUrl ? (
                                  <img
                                    src={pass.photoUrl}
                                    alt={`${pass.firstName} ${pass.lastName}`}
                                    className="w-full h-full object-cover rounded-none"
                                  />
                                ) : (
                                  <span className="font-mono text-xs font-black text-slate-500">
                                    {(
                                      (pass.firstName.charAt(0) || '') +
                                      (pass.lastName.charAt(0) || '')
                                    ).toUpperCase()}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-extrabold text-slate-900 text-sm leading-tight">
                                  <span className="uppercase">{pass.lastName}</span>{' '}
                                  <span>{pass.firstName}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {effectiveStatus === 'suspended' ? (
                                    <span className="text-rose-600 font-bold">Suspendu</span>
                                  ) : effectiveStatus === 'expired' ? (
                                    <span className="text-amber-700 font-bold">
                                      Saison {passYear} terminée (scan arrêté)
                                    </span>
                                  ) : effectiveStatus === 'upcoming' ? (
                                    <span className="text-indigo-700 font-bold">
                                      Valable en {passYear} (dès le {formatPassValidityDate(resolvedFrom)})
                                    </span>
                                  ) : (
                                    <span className="text-emerald-700 font-semibold">
                                      Actif · Saison {passYear}
                                    </span>
                                  )}
                                  {pass.notes ? ` · ${pass.notes}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Tariff */}
                          <td className="p-3.5">
                            {pass.tariffName ? (
                              <div>
                                <div className="font-semibold text-slate-900">
                                  {pass.tariffName}
                                </div>
                                {typeof pass.tariffPrice === 'number' && (
                                  <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                    {pass.tariffPrice.toFixed(2).replace('.', ',')} € TTC
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">Pass Saison</span>
                            )}
                          </td>

                          {/* Pass Number & Season Year / End Date */}
                          <td className="p-3.5 font-mono tabular-nums">
                            <div className="font-extrabold text-slate-900 text-xs">
                              {pass.passNumber} · Saison {passYear}
                            </div>
                            <div
                              className={`text-[11px] ${
                                effectiveStatus === 'expired'
                                  ? 'text-amber-700 font-bold'
                                  : 'text-slate-500'
                              }`}
                            >
                              Du {formatPassValidityDate(resolvedFrom)} au{' '}
                              {formatPassValidityDate(resolvedUntil)}
                            </div>
                          </td>

                          {/* Visits Count */}
                          <td className="p-3.5 text-right font-mono tabular-nums">
                            <span className="text-sm font-black text-indigo-700">
                              {visitsCount}
                            </span>
                            <span className="text-[11px] text-slate-500 ml-1">
                              venue{visitsCount > 1 ? 's' : ''}
                            </span>
                          </td>

                          {/* Latest Visit */}
                          <td className="p-3.5 font-mono text-[11px] text-slate-600 tabular-nums">
                            {latestVisit ? (
                              <span>{formatDateTimeFr(latestVisit.timestamp)}</span>
                            ) : (
                              <span className="text-slate-400">Aucune venue</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="p-3.5">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={effectiveStatus !== 'active'}
                                onClick={() => onRecordSeasonPassEntry(pass)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-emerald-800 border border-emerald-200 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title="Enregistrer manuellement une entrée aujourd'hui"
                              >
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>+1 Entrée</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleAddOneYearToExistingPass(pass)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-800 border border-indigo-200 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title={`Ajouter 1 année de validité (prolonger sur la Saison ${passYear + 1})`}
                              >
                                <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
                                <span>+1 an ({passYear + 1})</span>
                              </button>

                              {onSendPassTariffToPos && linkedTariff && (
                                <button
                                  type="button"
                                  onClick={() => onSendPassTariffToPos(pass, linkedTariff)}
                                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-400 hover:text-slate-950 text-amber-900 border border-amber-200 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                  title="Envoyer le tarif de ce Pass en Caisse pour encaissement (sans imprimer)"
                                >
                                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                                  <span>Encaisser</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => openEditModal(pass)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title="Modifier la photo, le nom, l'année ou le tarif de cet abonné"
                              >
                                <Edit2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Modifier</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setCardModalPassId(pass.id)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-300 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title="Afficher et imprimer la carte Recto-Verso à plastifier quand vous le souhaitez"
                              >
                                <Printer className="w-3.5 h-3.5 shrink-0" />
                                <span>Carte</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setStatsModalPassId(pass.id)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                title="Voir le détail des venues de cet abonné"
                              >
                                <BarChart3 className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                                <span>Stats</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleSuspendPass(pass)}
                                className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                  effectiveStatus === 'suspended'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-white text-slate-500 border-slate-200 hover:text-amber-700 hover:border-amber-300'
                                }`}
                                title={
                                  effectiveStatus === 'suspended'
                                    ? 'Réactiver ce Pass'
                                    : 'Suspendre ce Pass'
                                }
                              >
                                {effectiveStatus === 'suspended' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Ban className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {confirmDeleteId === pass.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteSeasonPass(pass.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black cursor-pointer"
                                  >
                                    Confirmer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[34px] px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                  >
                                    Non
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(pass.id)}
                                  className="min-h-[34px] px-2 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 cursor-pointer transition-colors"
                                  title="Supprimer ce Pass Saison"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2 : DEDICATED SEASON PASS TARIFFS MANAGER                  */}
      {/* ============================================================== */}
      {activeSubTab === 'tariffs' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tarifs dédiés aux Pass Annuels / Pass Saison
              </h3>
              <p className="text-xs text-slate-500">
                Ces tarifs n’apparaissent plus dans « Tarifs &amp; Billets » ni dans la grille standard : ils sont proposés exclusivement lors de la création ou de l’encaissement d’un Pass Saison.
              </p>
            </div>

            {onSaveProduct && (
              <button
                type="button"
                onClick={openCreateTariffForm}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Nouveau tarif de Pass</span>
              </button>
            )}
          </div>

          {isTariffFormOpen && onSaveProduct && (
            <form
              onSubmit={handleSaveTariff}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  {editingTariff
                    ? `Modifier le tarif « ${editingTariff.name} »`
                    : 'Créer un nouveau tarif de Pass Saison'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setIsTariffFormOpen(false);
                    setEditingTariff(null);
                    setTariffError(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Intitulé du tarif Pass *
                  </label>
                  <input
                    type="text"
                    required
                    value={tariffName}
                    onChange={(e) => {
                      setTariffError(null);
                      setTariffName(e.target.value);
                    }}
                    placeholder="Ex: Pass Saison Adulte (12 ans et +), Pass Saison Enfant..."
                    className="w-full min-h-[40px] bg-white border border-slate-300 focus:border-indigo-600 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Prix TTC (€) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={tariffPrice}
                    onChange={(e) => {
                      setTariffError(null);
                      setTariffPrice(e.target.value);
                    }}
                    className="w-full min-h-[40px] bg-white border border-slate-300 focus:border-indigo-600 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 tabular-nums focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Taux de TVA
                  </label>
                  <select
                    value={tariffVatRate}
                    onChange={(e) => setTariffVatRate(parseFloat(e.target.value))}
                    className="w-full min-h-[40px] bg-white border border-slate-300 focus:border-indigo-600 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    {(vatRates.length > 0
                      ? vatRates
                      : [
                          { id: 'v10', label: 'TVA 10%', rate: 10 },
                          { id: 'v55', label: 'TVA 5,5%', rate: 5.5 },
                          { id: 'v20', label: 'TVA 20%', rate: 20 },
                          { id: 'v0', label: 'TVA 0%', rate: 0 },
                        ]
                    ).map((v) => (
                      <option key={v.id} value={v.rate}>
                        {v.label} ({v.rate}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Users className="w-3.5 h-3.5 text-slate-500" />
                    <span>Personnes couvertes par tarif :</span>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={tariffVisitorsPerUnit}
                      onChange={(e) =>
                        setTariffVisitorsPerUnit(Math.max(1, parseInt(e.target.value, 10) || 1))
                      }
                      className="w-16 min-h-[34px] bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-900 tabular-nums"
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tariffAvailable}
                      onChange={(e) => setTariffAvailable(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                    />
                    <span>Proposer ce tarif en vente lors de la création de Pass</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsTariffFormOpen(false);
                      setEditingTariff(null);
                      setTariffError(null);
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer"
                  >
                    {editingTariff ? 'Enregistrer le tarif' : 'Ajouter ce tarif'}
                  </button>
                </div>
              </div>

              {tariffError && (
                <p className="text-xs font-bold text-rose-700">{tariffError}</p>
              )}
            </form>
          )}

          {passTariffs.length === 0 ? (
            <div className="py-10 px-4 text-center border border-dashed border-slate-200 rounded-2xl bg-slate-50/50 space-y-2.5">
              <p className="text-sm font-bold text-slate-900">
                Aucun tarif de Pass Saison défini
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Ajoutez vos formules d’abonnement saisonnier (ex: Pass Saison Adulte, Pass Saison Enfant) pour les sélectionner lors de la création d’un Pass.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[11px]">
                    <tr>
                      <th className="p-3.5">Nom du tarif Pass Saison</th>
                      <th className="p-3.5 text-right">Prix HT</th>
                      <th className="p-3.5 text-right">TVA</th>
                      <th className="p-3.5 text-right">Prix TTC</th>
                      <th className="p-3.5 text-right">Pers.</th>
                      <th className="p-3.5">Disponibilité</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {passTariffs.map((tariff) => {
                      const priceHt = tariff.price / (1 + (tariff.vatRate || 0) / 100);
                      return (
                        <tr key={tariff.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3.5 font-bold text-slate-900">{tariff.name}</td>
                          <td className="p-3.5 text-right font-mono text-slate-600 tabular-nums">
                            {priceHt.toFixed(2).replace('.', ',')} €
                          </td>
                          <td className="p-3.5 text-right font-mono text-slate-600 tabular-nums">
                            {tariff.vatRate ?? 0}%
                          </td>
                          <td className="p-3.5 text-right font-mono font-black text-slate-900 tabular-nums">
                            {tariff.price.toFixed(2).replace('.', ',')} €
                          </td>
                          <td className="p-3.5 text-right font-mono text-slate-600 tabular-nums">
                            {tariff.visitorsPerUnit ?? 1}
                          </td>
                          <td className="p-3.5">
                            {onToggleProductAvailability ? (
                              <button
                                type="button"
                                onClick={() => onToggleProductAvailability(tariff.id)}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                                  tariff.isAvailable
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                {tariff.isAvailable ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5 shrink-0" />
                                    <span>En vente</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                                    <span>Masqué</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <span className="text-slate-600">
                                {tariff.isAvailable ? 'En vente' : 'Masqué'}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {onSaveProduct && (
                                <button
                                  type="button"
                                  onClick={() => openEditTariffForm(tariff)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-700 border border-indigo-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Edit2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Modifier</span>
                                </button>
                              )}

                              {onDeleteProduct &&
                                (confirmDeleteTariffId === tariff.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteProduct(tariff.id);
                                        setConfirmDeleteTariffId(null);
                                      }}
                                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black cursor-pointer"
                                    >
                                      Confirmer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTariffId(null)}
                                      className="min-h-[32px] px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                                    >
                                      Non
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTariffId(tariff.id)}
                                    className="min-h-[32px] px-2 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 hover:border-rose-200 cursor-pointer transition-colors"
                                    title="Supprimer ce tarif"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3 : GLOBAL SEASON PASS ANALYTICS & VENUE TRACKING          */}
      {/* ============================================================== */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">Venues sur 7 jours</span>
              <div className="text-2xl font-extrabold text-indigo-600 font-mono tabular-nums">
                {analyticsData.last7DaysVisits}
              </div>
              <span className="text-[11px] text-slate-500 block">
                Entrées scannées cette semaine
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">Venues ce mois-ci</span>
              <div className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
                {analyticsData.monthVisits}
              </div>
              <span className="text-[11px] text-slate-500 block">
                Cumul mensuel des abonnés
              </span>
            </div>

            <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-1">
              <span className="text-[11px] text-slate-500 font-medium">
                Fin de saison ({configuredYears.join(' / ')})
              </span>
              <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
                {configuredYears
                  .map((yr) => formatPassValidityDate(resolveSeasonEndDateForYear(yr, ticketConfig)))
                  .join(' · ')}
              </div>
              <span className="text-[11px] text-slate-500 block">
                Arrêt automatique du scan selon l’année du Pass
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Weekday Distribution Chart */}
            <div className="lg:col-span-6 p-5 bg-white rounded-2xl border border-slate-200 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Répartition des venues par jour de la semaine
                </h3>
                <p className="text-xs text-slate-500">
                  Jours de plus forte fréquentation des titulaires de Pass Saison
                </p>
              </div>

              <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
                {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day, idx) => {
                  const count = analyticsData.weekdayCounts[idx];
                  const pct = Math.round((count / analyticsData.maxWeekday) * 100);
                  return (
                    <div key={day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="text-[11px] font-mono font-bold text-slate-700 tabular-nums">
                        {count}
                      </span>
                      <div className="w-full bg-slate-100 rounded-md h-24 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-indigo-600 transition-all"
                          style={{ height: `${count > 0 ? Math.max(pct, 10) : 0}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">{day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Subscribers Ranking */}
            <div className="lg:col-span-6 p-5 bg-white rounded-2xl border border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Abonnés les plus assidus
                </h3>
                <p className="text-xs text-slate-500">
                  Classement par nombre de venues scannées à l’entrée
                </p>
              </div>

              {analyticsData.topHolders.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Aucun abonné enregistré pour le moment.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto pr-1">
                  {analyticsData.topHolders.map((p, idx) => {
                    const count = p.visits?.length || 0;
                    const eff = getEffectiveSeasonPassStatus(p, ticketConfig);
                    const pYear = resolveSeasonPassYear(p);
                    return (
                      <div
                        key={p.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 text-slate-400 font-mono font-bold tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">
                              <span className="uppercase">{p.lastName}</span> {p.firstName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {p.passNumber} · Saison {pYear} (fin{' '}
                              {formatPassValidityDate(resolveSeasonPassValidUntil(p, ticketConfig))})
                              {eff === 'expired' ? ' · Terminée' : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStatsModalPassId(p.id)}
                          className="font-mono font-black text-indigo-700 hover:underline tabular-nums shrink-0 cursor-pointer"
                        >
                          {count} venue{count > 1 ? 's' : ''}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Chronological Log of All Pass Visits */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Journal chronologique des entrées Pass Saison ({analyticsData.allEvents.length})
              </h3>
              <p className="text-xs text-slate-500">
                Historique complet de tous les passages scannés ou validés à l’entrée
              </p>
            </div>

            {analyticsData.allEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Aucune entrée Pass Saison scannée pour le moment.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono text-[11px] sticky top-0">
                    <tr>
                      <th className="p-3">Date &amp; Heure</th>
                      <th className="p-3">Abonné</th>
                      <th className="p-3">N° Pass</th>
                      <th className="p-3">Contrôlé par</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analyticsData.allEvents.slice(0, 100).map((ev) => (
                      <tr key={ev.visitId} className="hover:bg-slate-50">
                        <td className="p-3 font-mono text-[11px] text-slate-800 tabular-nums">
                          {formatDateTimeFr(ev.timestamp)}
                        </td>
                        <td className="p-3 font-bold text-slate-900">{ev.holderName}</td>
                        <td className="p-3 font-mono text-[11px] text-indigo-700 tabular-nums">
                          {ev.passNumber}
                        </td>
                        <td className="p-3 text-slate-500">{ev.sellerName || 'Scanette'}</td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => onRemoveSeasonPassVisit(ev.passId, ev.visitId)}
                            className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Annuler venue
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4 : CARD CUSTOMIZATION (COLORS, LOGO & VERSO TERMS)        */}
      {/* ============================================================== */}
      {activeSubTab === 'design' && (
        <form
          onSubmit={handleSaveCardDesign}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Personnalisation du Pass Saison (Recto &amp; Verso collés à bords carrés)
              </h3>
              <p className="text-xs text-slate-500">
                Personnalisez les couleurs, le logo et les conditions de vente au verso pour l’impression et la plastification.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={handleResetDefaultDesign}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Valeurs par défaut</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintPassCard(specimenPass, draftTicketConfig)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Tester l’impression Recto-Verso</span>
              </button>

              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {designSaveSuccess ? 'Enregistré' : 'Enregistrer la personnalisation'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Controls: Logo, Colors & Titles */}
            <div className="lg:col-span-5 space-y-5">
              {/* Logo Upload */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <label className="text-xs font-bold text-slate-800 block">
                  1. Logo sur la carte (Recto &amp; Verso)
                </label>

                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileSelected}
                  className="hidden"
                />

                <div className="flex items-center gap-3">
                  <div className="w-24 h-14 rounded-none bg-white border border-slate-300 flex items-center justify-center p-1.5 shrink-0 overflow-hidden">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt="Logo carte"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400">Aucun logo</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>{logoUrl ? 'Changer le logo' : 'Ajouter un logo'}</span>
                    </button>

                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>

                {logoError && (
                  <p className="text-xs font-semibold text-rose-700">{logoError}</p>
                )}
              </div>

              {/* Colors Customization */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
                <label className="text-xs font-bold text-slate-800 block">
                  2. Couleurs de la carte
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setPrimaryColor(preset.primary);
                        setAccentColor(preset.accent);
                        setHeaderTextColor(preset.headerText);
                        setBodyBgColor(preset.bodyBg);
                      }}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span
                        className="w-3 h-3 inline-block border border-slate-300"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span
                        className="w-3 h-3 inline-block border border-slate-300"
                        style={{ backgroundColor: preset.accent }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Bandeau &amp; Cadre
                    </span>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="w-7 h-7 border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-slate-800 uppercase">
                        {primaryColor}
                      </span>
                    </div>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Couleur d’accent
                    </span>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                      <input
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="w-7 h-7 border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-slate-800 uppercase">
                        {accentColor}
                      </span>
                    </div>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Texte du bandeau
                    </span>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                      <input
                        type="color"
                        value={headerTextColor}
                        onChange={(e) => setHeaderTextColor(e.target.value)}
                        className="w-7 h-7 border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-slate-800 uppercase">
                        {headerTextColor}
                      </span>
                    </div>
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Fond de la carte
                    </span>
                    <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
                      <input
                        type="color"
                        value={bodyBgColor}
                        onChange={(e) => setBodyBgColor(e.target.value)}
                        className="w-7 h-7 border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-xs font-mono text-slate-800 uppercase">
                        {bodyBgColor}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Card Titles */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Sous-titre par défaut au Recto
                  </label>
                  <input
                    type="text"
                    value={cardTitle}
                    onChange={(e) => setCardTitle(e.target.value)}
                    placeholder="PASS SAISON NOMINATIF"
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:bg-white rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Titre du Verso (Conditions de vente)
                  </label>
                  <input
                    type="text"
                    value={termsTitle}
                    onChange={(e) => setTermsTitle(e.target.value)}
                    placeholder="CONDITIONS DE VENTE ET D’UTILISATION DU PASS SAISON"
                    className="w-full min-h-[40px] bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:bg-white rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Right Controls: Terms of Sale Editor + Live Recto-Verso Square Preview */}
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>3. Conditions de vente sur le Pass Saison (imprimées au Verso)</span>
                </label>
                <textarea
                  rows={6}
                  value={termsText}
                  onChange={(e) => setTermsText(e.target.value)}
                  placeholder="Saisissez vos conditions de vente et d'utilisation (1 ligne par clause)..."
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:bg-white rounded-2xl p-3.5 text-xs text-slate-900 leading-relaxed focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Astuce : séparez chaque condition par un retour à la ligne. Elles s’ajustent automatiquement sur la vue Verso collée au Recto.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <SeasonPassCardPreview
                  pass={specimenPass}
                  qrDataUrl={specimenQrUrl}
                  ticketConfig={draftTicketConfig}
                />
              </div>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================== */}
      {/* MODAL 1 : UNIFIED CREATE / EDIT SEASON PASS IN ADMIN           */}
      {/* ============================================================== */}
      {passModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-4xl w-full p-5 sm:p-6 space-y-5 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {passModalMode === 'create'
                    ? `Créer un Pass Saison ${modalSeasonYear} (${activeModalPassNumber})`
                    : `Modifier l’abonné Pass #${activeModalPassNumber}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {modalSeasonLabel} · Valable du {formatPassValidityDate(modalEffectiveValidFrom)}{' '}
                  au {formatPassValidityDate(modalSeasonEndDate)} · Impression optionnelle
                </p>
              </div>
              <button
                type="button"
                onClick={closePassModal}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                finalizeAdminPassSubmit('save_only');
              }}
              className="flex-1 overflow-y-auto space-y-5 pr-0.5"
            >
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
                <div className="lg:col-span-6 space-y-4">
                  {/* Photo */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <label className="text-xs font-bold text-slate-800 block">
                      Photo du titulaire (optionnelle)
                    </label>
                    <div className="flex items-center gap-3.5">
                      <div className="w-20 h-20 rounded-none bg-white border-2 border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt="Titulaire"
                            className="w-full h-full object-cover rounded-none"
                          />
                        ) : (
                          <Camera className="w-6 h-6 text-slate-300" />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            cameraOpen ? stopCamera() : startCamera(cameraFacing)
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Importer photo</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => mobileCameraInputRef.current?.click()}
                          className="sm:hidden min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Appareil photo</span>
                        </button>

                        {photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoUrl('')}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                          >
                            Supprimer
                          </button>
                        )}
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
                            className="absolute top-2 right-2 min-h-[32px] px-2 rounded-lg bg-slate-900/80 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <SwitchCamera className="w-3.5 h-3.5" />
                            <span>Objectif</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handleCaptureVideoFrame}
                          className="w-full min-h-[38px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Camera className="w-4 h-4" />
                          <span>Capturer</span>
                        </button>
                      </div>
                    )}

                    {cameraError && (
                      <p className="text-xs font-semibold text-amber-800">{cameraError}</p>
                    )}
                  </div>

                  {/* Name Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Nom *</label>
                      <input
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => {
                          setFormError(null);
                          setLastName(e.target.value);
                        }}
                        placeholder="Ex: DUPONT"
                        className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 uppercase focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Prénom *</label>
                      <input
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => {
                          setFormError(null);
                          setFirstName(e.target.value);
                        }}
                        placeholder="Ex: Lucas"
                        className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-4">
                  {/* Season Year Selector (+1 year / 2027) */}
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Année / Saison de validité</span>
                      </label>

                      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 flex-wrap">
                        {configuredYears.map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => setModalSeasonYear(yr)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                              modalSeasonYear === yr
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            Saison {yr}
                            {yr === currentYear + 1 ? ' (+1 an)' : ''}
                          </button>
                        ))}
                        {!configuredYears.includes(modalSeasonYear) && (
                          <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-600 text-white whitespace-nowrap">
                            Saison {modalSeasonYear}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setModalSeasonYear((y) => Math.max(2020, y - 1))
                          }
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Année précédente"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModalSeasonYear((y) => Math.min(2099, y + 1))
                          }
                          className="p-1 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Ajouter +1 année de validité"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-indigo-900">
                      Mention carte : <strong>{modalSeasonLabel}</strong> · Valable du{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(modalEffectiveValidFrom)}
                      </strong>{' '}
                      au{' '}
                      <strong className="font-mono tabular-nums">
                        {formatPassValidityDate(modalSeasonEndDate)}
                      </strong>
                    </div>

                    {modalSeasonYear > currentYear && (
                      <label className="flex items-start gap-2 pt-0.5 text-[11px] text-indigo-950 cursor-pointer">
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
                          {currentYear} (sinon valable à partir du 01/01/{modalSeasonYear})
                        </span>
                      </label>
                    )}
                  </div>

                  {/* Dedicated Pass Tariff Selector */}
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-800 block">
                      Tarif du Pass Annuel / Saison
                    </label>
                    {passTariffs.length > 0 ? (
                      <select
                        value={selectedTariffId}
                        onChange={(e) => setSelectedTariffId(e.target.value)}
                        className="w-full min-h-[40px] bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
                      >
                        <option value="">— Sans tarif associé —</option>
                        {passTariffs.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} — {t.price.toFixed(2).replace('.', ',')} €
                            {!t.isAvailable ? ' (masqué)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Vous pouvez ajouter des tarifs dédiés dans l’onglet « Tarifs Pass Annuels ».
                      </p>
                    )}
                  </div>

                  {/* Status + Notes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Statut</label>
                      <select
                        value={passStatusInput}
                        onChange={(e) =>
                          setPassStatusInput(e.target.value as 'active' | 'suspended')
                        }
                        className="w-full min-h-[40px] bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                      >
                        <option value="active">Actif</option>
                        <option value="suspended">Suspendu manuellement</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Note interne</label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ex: 06 12 34 56 78"
                        className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <SeasonPassCardPreview
                  pass={{
                    passNumber: activeModalPassNumber,
                    firstName,
                    lastName,
                    photoUrl: photoUrl || undefined,
                    seasonYear: modalSeasonYear,
                    tariffName: selectedModalTariff?.name,
                    seasonLabel: modalSeasonLabel,
                    validFrom: modalEffectiveValidFrom,
                    validUntil: modalSeasonEndDate,
                    createdAt:
                      passModalMode === 'edit' && editingPass
                        ? editingPass.createdAt
                        : new Date().toISOString(),
                  }}
                  qrDataUrl={modalPreviewQrUrl}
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
                  onClick={closePassModal}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Annuler
                </button>

                <button
                  type="button"
                  onClick={() => finalizeAdminPassSubmit('save_and_print')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>
                    {passModalMode === 'create'
                      ? 'Créer & Imprimer la carte'
                      : 'Enregistrer & Imprimer'}
                  </span>
                </button>

                {passModalMode === 'create' &&
                  selectedModalTariff &&
                  onSendPassTariffToPos && (
                    <button
                      type="button"
                      onClick={() => finalizeAdminPassSubmit('save_and_pos')}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                      <span>Créer &amp; Encaisser en Caisse (sans imprimer)</span>
                    </button>
                  )}

                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {passModalMode === 'create'
                      ? 'Créer le Pass (sans imprimer)'
                      : 'Enregistrer les modifications'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2 : PRINTABLE RECTO-VERSO SQUARE CARD FOR LAMINATING     */}
      {/* ============================================================== */}
      {cardModalPass && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-3xl w-full p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Carte Recto-Verso à imprimer &amp; plastifier
                </h3>
                <p className="text-xs text-slate-500">
                  Bords carrés (171,2 × 54 mm ouvert · 85,6 × 54 mm une fois plié dos à dos)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardModalPassId(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <SeasonPassCardPreview
                pass={cardModalPass}
                qrDataUrl={cardModalQrUrl}
                ticketConfig={ticketConfig}
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCardModalPassId(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => handlePrintPassCard(cardModalPass)}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>Imprimer le Recto-Verso à plastifier</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3 : PER-SUBSCRIBER VISIT STATISTICS                      */}
      {/* ============================================================== */}
      {statsModalPass && selectedPassStats && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-none bg-slate-100 border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                  {statsModalPass.photoUrl ? (
                    <img
                      src={statsModalPass.photoUrl}
                      alt={statsModalPass.firstName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <IdCard className="w-6 h-6 text-indigo-600" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 truncate">
                    Statistiques — {statsModalPass.lastName.toUpperCase()}{' '}
                    {statsModalPass.firstName}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                    N° {statsModalPass.passNumber} · Saison {resolveSeasonPassYear(statsModalPass)}{' '}
                    · Fin : {formatPassValidityDate(resolveSeasonPassValidUntil(statsModalPass, ticketConfig))}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStatsModalPassId(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-5 pr-0.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Total venues</div>
                  <div className="text-2xl font-black text-indigo-600 font-mono tabular-nums">
                    {selectedPassStats.total}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Ce mois-ci</div>
                  <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                    {selectedPassStats.thisMonthCount}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">7 derniers jours</div>
                  <div className="text-2xl font-black text-emerald-700 font-mono tabular-nums">
                    {selectedPassStats.last7DaysCount}
                  </div>
                </div>
              </div>

              {/* Weekday Bars */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Fréquentation par jour de semaine</span>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
                  {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d, idx) => {
                    const c = selectedPassStats.weekdayCounts[idx];
                    const h = Math.round((c / selectedPassStats.maxWeekday) * 100);
                    return (
                      <div key={d} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-mono font-bold text-slate-700 tabular-nums">
                          {c}
                        </span>
                        <div className="w-full bg-white border border-slate-200 rounded h-16 flex items-end overflow-hidden">
                          <div
                            className="w-full bg-indigo-600"
                            style={{ height: `${c > 0 ? Math.max(h, 12) : 0}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500">{d}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Chronological Visit List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Historique détaillé des venues ({selectedPassStats.visits.length})</span>
                  </span>
                  {selectedPassStats.visits.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleExportSinglePassCsv(statsModalPass)}
                      className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Exporter CSV</span>
                    </button>
                  )}
                </div>

                {selectedPassStats.visits.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center bg-slate-50 rounded-xl border border-slate-200">
                    Aucune venue enregistrée sur ce Pass pour le moment.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {selectedPassStats.visits.map((v, i) => (
                      <div
                        key={v.id}
                        className="p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="font-mono tabular-nums text-slate-800">
                          <span className="font-bold text-indigo-700 mr-2">
                            #{selectedPassStats.visits.length - i}
                          </span>
                          <span>{formatDateTimeFr(v.timestamp)}</span>
                          {v.sellerName ? (
                            <span className="text-slate-400"> · {v.sellerName}</span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveSeasonPassVisit(statsModalPass.id, v.id)}
                          className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer shrink-0"
                        >
                          Supprimer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
