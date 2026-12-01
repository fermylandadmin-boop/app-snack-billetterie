import React, { useState, useMemo, useEffect } from 'react';
import {
  Product,
  Category,
  InventorySession,
  InventoryAdjustmentItem,
  StockOutflowRecord,
} from '../../types';
import {
  getSnackStockMode,
  getManualSupplyUnit,
  isPhysicalInventorySnackProduct,
  MANUAL_SUPPLY_UNIT_PRESETS,
} from '../../utils/snackStockUtils';
import {
  Boxes,
  Search,
  Plus,
  Minus,
  CheckCircle2,
  History,
  RotateCcw,
  X,
  PackageMinus,
  Check,
  ClipboardList,
  AlertCircle,
} from 'lucide-react';

interface InventoryManagerProps {
  products: Product[];
  categories: Category[];
  inventories: InventorySession[];
  stockOutflows: StockOutflowRecord[];
  securityCode?: string;
  onUpdateStock: (productId: string, newStock: number) => void;
  onBatchUpdateStock: (updates: { id: string; stock: number }[]) => void;
  onBatchUpdateManualCount?: (updates: { id: string; manualCount: number }[]) => void;
  onSaveProduct?: (product: Product) => void;
  onSaveInventorySession: (session: InventorySession) => void;
  onSaveStockOutflow: (outflow: StockOutflowRecord) => void;
}

type CountModeFilter = 'all' | 'auto' | 'manual';

export const InventoryManager: React.FC<InventoryManagerProps> = ({
  products,
  categories,
  inventories,
  stockOutflows,
  onUpdateStock,
  onBatchUpdateStock,
  onBatchUpdateManualCount,
  onSaveProduct,
  onSaveInventorySession,
  onSaveStockOutflow,
}) => {
  // Active inventory sub-view: 'count' | 'history' | 'outflows'
  const [activeSubTab, setActiveSubTab] = useState<'count' | 'history' | 'outflows'>('count');

  // Search & Filter for counting
  const [search, setSearch] = useState('');
  const [countModeFilter, setCountModeFilter] = useState<CountModeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sessionNotes, setSessionNotes] = useState('');
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);

  // Inline feedback banner (replaces browser alert)
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  // Physical Snack references only ('auto' stock + 'manual_supply' packs; excludes Billetterie, bundles, and 'no_stock' POS portions like Barquette de frites)
  const inventoryProducts = useMemo(() => {
    return products.filter((p) => isPhysicalInventorySnackProduct(p));
  }, [products]);

  const snackCategories = useMemo(() => {
    return categories
      .filter((c) => c.module !== 'billetterie')
      .sort((a, b) => a.order - b.order);
  }, [categories]);

  const getProductBaseline = (p: Product): number => {
    return getSnackStockMode(p) === 'manual_supply' ? (p.manualCount ?? 0) : (p.stock ?? 0);
  };

  // Counted quantities map: { productId: number }
  const [countedStock, setCountedStock] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    products.forEach((p) => {
      if (isPhysicalInventorySnackProduct(p)) {
        init[p.id] =
          getSnackStockMode(p) === 'manual_supply' ? (p.manualCount ?? 0) : (p.stock ?? 0);
      }
    });
    return init;
  });

  // Ensure newly added or newly toggled products have an initial entry in countedStock
  useEffect(() => {
    setCountedStock((prev) => {
      let changed = false;
      const next = { ...prev };
      inventoryProducts.forEach((p) => {
        if (next[p.id] === undefined) {
          next[p.id] = getProductBaseline(p);
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [inventoryProducts]);

  const autoStockProductsCount = useMemo(
    () => inventoryProducts.filter((p) => getSnackStockMode(p) === 'auto').length,
    [inventoryProducts]
  );

  const manualProductsCount = useMemo(
    () => inventoryProducts.filter((p) => getSnackStockMode(p) === 'manual_supply').length,
    [inventoryProducts]
  );

  const filteredProducts = useMemo(() => {
    return inventoryProducts.filter((p) => {
      const isManual = getSnackStockMode(p) === 'manual_supply';
      const matchMode =
        countModeFilter === 'all' ||
        (countModeFilter === 'manual' && isManual) ||
        (countModeFilter === 'auto' && !isManual);
      const matchCat = selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      return matchMode && matchCat && matchSearch;
    });
  }, [inventoryProducts, countModeFilter, selectedCategory, search]);

  // Discrepancy / updates calculations across both Stock Auto and Manual Count products
  const discrepancies = useMemo(() => {
    let positive = 0;
    let negative = 0;
    let totalAdjusted = 0;
    let manualUpdated = 0;

    inventoryProducts.forEach((p) => {
      const baseline = getProductBaseline(p);
      const counted = countedStock[p.id];
      if (counted !== undefined && counted !== baseline) {
        totalAdjusted++;
        if (getSnackStockMode(p) === 'manual_supply') {
          manualUpdated++;
        }
        const diff = counted - baseline;
        if (diff > 0) positive += diff;
        else negative += Math.abs(diff);
      }
    });

    return { positive, negative, totalAdjusted, manualUpdated };
  }, [inventoryProducts, countedStock]);

  const handleUpdateCounted = (productId: string, val: number) => {
    setCountedStock((prev) => ({
      ...prev,
      [productId]: Math.max(0, val),
    }));
  };

  const handleDeltaCounted = (productId: string, delta: number) => {
    const prod = inventoryProducts.find((p) => p.id === productId);
    const fallback = prod ? getProductBaseline(prod) : 0;
    const current = countedStock[productId] ?? fallback;
    handleUpdateCounted(productId, current + delta);
  };

  const handleResetToTheoretical = () => {
    const reset: Record<string, number> = {};
    inventoryProducts.forEach((p) => {
      reset[p.id] = getProductBaseline(p);
    });
    setCountedStock(reset);
    setConfirmApplyOpen(false);
    setFeedbackBanner({
      type: 'info',
      message: 'Les saisies ont été réinitialisées sur les stocks et derniers relevés enregistrés.',
    });
  };

  const executeApplyInventory = () => {
    const adjustedItems: InventoryAdjustmentItem[] = [];
    const stockUpdates: { id: string; stock: number }[] = [];
    const manualUpdates: { id: string; manualCount: number }[] = [];

    inventoryProducts.forEach((p) => {
      const isManual = getSnackStockMode(p) === 'manual_supply';
      const baseline = getProductBaseline(p);
      const counted = countedStock[p.id];
      if (counted !== undefined && counted !== baseline) {
        const diff = counted - baseline;
        adjustedItems.push({
          productId: p.id,
          productName: p.name,
          categoryName: categories.find((c) => c.id === p.categoryId)?.name,
          oldStock: baseline,
          newStock: counted,
          difference: diff,
          isManualCount: isManual,
        });
        if (isManual) {
          manualUpdates.push({ id: p.id, manualCount: counted });
        } else {
          stockUpdates.push({ id: p.id, stock: counted });
        }
      }
    });

    if (adjustedItems.length === 0) {
      setConfirmApplyOpen(false);
      setFeedbackBanner({
        type: 'info',
        message: 'Aucun écart ni changement de relevé constaté.',
      });
      return;
    }

    if (stockUpdates.length > 0) {
      onBatchUpdateStock(stockUpdates);
    }

    if (manualUpdates.length > 0) {
      if (onBatchUpdateManualCount) {
        onBatchUpdateManualCount(manualUpdates);
      } else if (onSaveProduct) {
        manualUpdates.forEach((u) => {
          const target = inventoryProducts.find((p) => p.id === u.id);
          if (target) {
            onSaveProduct({ ...target, manualCount: u.manualCount });
          }
        });
      }
    }

    const sessionRecord: InventorySession = {
      id: `inv-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      notes: sessionNotes.trim() || undefined,
      items: adjustedItems,
      totalAdjustedCount: adjustedItems.length,
      createdAt: new Date().toISOString(),
    };

    onSaveInventorySession(sessionRecord);
    setSessionNotes('');
    setConfirmApplyOpen(false);
    setFeedbackBanner({
      type: 'success',
      message: `Inventaire validé : ${adjustedItems.length} article(s) mis à jour et archivés dans l'historique.`,
    });
  };

  // ==============================================================
  // MODAL: GESTION / AJOUT DES PRODUITS COMPTÉS À LA MAIN
  // ==============================================================
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualModalTab, setManualModalTab] = useState<'create' | 'existing'>('create');
  const [newManualName, setNewManualName] = useState('');
  const [newManualCategoryId, setNewManualCategoryId] = useState('');
  const [newManualInitialQty, setNewManualInitialQty] = useState('0');
  const [newManualUnit, setNewManualUnit] = useState('paquets');
  const [existingModalSearch, setExistingModalSearch] = useState('');
  const [manualFormError, setManualFormError] = useState<string | null>(null);

  const handleOpenManualModal = () => {
    setNewManualName('');
    setNewManualCategoryId(snackCategories[0]?.id || 'chaud');
    setNewManualInitialQty('0');
    setNewManualUnit('paquets');
    setExistingModalSearch('');
    setManualFormError(null);
    setManualModalTab('create');
    setIsManualModalOpen(true);
  };

  const handleCreateManualProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveProduct) return;

    const trimmedName = newManualName.trim();
    if (!trimmedName) {
      setManualFormError('Veuillez saisir le nom du paquet ou de la matière à compter à la main.');
      return;
    }

    const initialQty = Math.max(0, parseInt(newManualInitialQty, 10) || 0);
    const cleanedUnit = (newManualUnit.trim() || 'paquets').slice(0, 40);

    const created: Product = {
      id: `prod-manual-${Date.now()}`,
      name: trimmedName,
      module: 'snack',
      categoryId: newManualCategoryId || snackCategories[0]?.id || 'chaud',
      price: 0,
      vatRate: 5.5,
      isAvailable: false,
      trackStock: false,
      snackStockMode: 'manual_supply',
      manualCount: initialQty,
      manualUnit: cleanedUnit,
      autoAddToShoppingList: true,
      isBundle: false,
    };

    onSaveProduct(created);
    setCountedStock((prev) => ({
      ...prev,
      [created.id]: initialQty,
    }));
    setIsManualModalOpen(false);
    setFeedbackBanner({
      type: 'success',
      message: `Référence « ${created.name} » ajoutée aux paquets comptés à la main (${initialQty} ${cleanedUnit}).`,
    });
  };

  const handleToggleProductCountMode = (product: Product) => {
    if (!onSaveProduct) return;
    const currentlyManual = getSnackStockMode(product) === 'manual_supply';
    const currentVal =
      countedStock[product.id] ??
      (currentlyManual ? (product.manualCount ?? 0) : (product.stock ?? 0));

    if (currentlyManual) {
      onSaveProduct({
        ...product,
        snackStockMode: 'auto',
        trackStock: true,
        stock: currentVal,
      });
    } else {
      onSaveProduct({
        ...product,
        snackStockMode: 'manual_supply',
        trackStock: false,
        isAvailable: false,
        price: 0,
        manualCount: currentVal,
        manualUnit: product.manualUnit?.trim() || 'paquets',
      });
    }

    setCountedStock((prev) => ({
      ...prev,
      [product.id]: currentVal,
    }));
  };

  // ==============================================================
  // SORTIE DE STOCK DIRECTE (SANS CODE PIN)
  // ==============================================================
  const [isOutflowModalOpen, setIsOutflowModalOpen] = useState(false);
  const [outflowProductId, setOutflowProductId] = useState('');
  const [outflowQuantity, setOutflowQuantity] = useState('1');
  const [outflowReason, setOutflowReason] = useState('casse');
  const [outflowReasonDetail, setOutflowReasonDetail] = useState('');
  const [outflowError, setOutflowError] = useState<string | null>(null);

  const handleOpenOutflowModal = () => {
    setOutflowProductId(inventoryProducts[0]?.id || '');
    setOutflowQuantity('1');
    setOutflowReason('casse');
    setOutflowReasonDetail('');
    setOutflowError(null);
    setIsOutflowModalOpen(true);
  };

  const handleConfirmOutflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outflowProductId) return;
    const targetProduct = inventoryProducts.find((p) => p.id === outflowProductId);
    if (!targetProduct) return;

    const qty = parseInt(outflowQuantity, 10);
    if (isNaN(qty) || qty <= 0) {
      setOutflowError('Veuillez indiquer une quantité valide supérieure à 0.');
      return;
    }

    const currentVal = getProductBaseline(targetProduct);
    const nextVal = Math.max(0, currentVal - qty);

    if (getSnackStockMode(targetProduct) === 'manual_supply') {
      if (onBatchUpdateManualCount) {
        onBatchUpdateManualCount([{ id: targetProduct.id, manualCount: nextVal }]);
      } else if (onSaveProduct) {
        onSaveProduct({ ...targetProduct, manualCount: nextVal });
      }
    } else {
      onUpdateStock(targetProduct.id, nextVal);
    }

    setCountedStock((prev) => ({
      ...prev,
      [targetProduct.id]: nextVal,
    }));

    const record: StockOutflowRecord = {
      id: `outflow-${Date.now()}`,
      date: new Date().toISOString(),
      productId: targetProduct.id,
      productName: targetProduct.name,
      quantity: qty,
      reason: outflowReason,
      reasonDetail: outflowReasonDetail.trim() || undefined,
      authorizedByCode: true,
      createdAt: new Date().toISOString(),
    };

    onSaveStockOutflow(record);
    setIsOutflowModalOpen(false);
    setFeedbackBanner({
      type: 'success',
      message: `Sortie enregistrée : ${qty} × ${targetProduct.name} déstocké(s).`,
    });
  };

  const modalFilteredExistingProducts = useMemo(() => {
    const q = existingModalSearch.trim().toLowerCase();
    if (!q) return inventoryProducts;
    return inventoryProducts.filter((p) => p.name.toLowerCase().includes(q));
  }, [inventoryProducts, existingModalSearch]);

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Inventaire Physique &amp; Produits Comptés à la Main
          </h2>
          <p className="text-xs text-slate-500">
            Relevé des stocks Snack suivis automatiquement et des produits comptés à la main (les billets immatériels sont exclus)
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onSaveProduct && (
            <button
              type="button"
              onClick={handleOpenManualModal}
              className="px-3.5 py-2.5 text-xs font-bold text-teal-950 bg-teal-400 hover:bg-teal-300 rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95"
            >
              <ClipboardList className="w-4 h-4" />
              <span>+ Produits comptés à la main</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenOutflowModal}
            className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95"
          >
            <PackageMinus className="w-4 h-4 text-amber-400" />
            <span>Sortie de Stock (Perte / Casse)</span>
          </button>
        </div>
      </div>

      {/* Dismissible Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedbackBanner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
            )}
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="p-1 rounded-lg hover:bg-black/5 text-current cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab('count')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'count'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Boxes className="w-4 h-4 shrink-0" />
          <span>Saisie d&apos;Inventaire &amp; Comptage Main</span>
          {discrepancies.totalAdjusted > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-950 text-white font-mono font-bold tabular-nums">
              {discrepancies.totalAdjusted}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'history'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span>Historique des Inventaires ({inventories.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('outflows')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${
            activeSubTab === 'outflows'
              ? 'bg-amber-400 text-slate-950 shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <PackageMinus className="w-4 h-4 shrink-0" />
          <span>Journal des Sorties ({stockOutflows.length})</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* 1. SAISIE D'INVENTAIRE & COMPTAGE                             */}
      {/* ============================================================== */}
      {activeSubTab === 'count' && (
        <div className="space-y-4">
          {/* Summary / Discrepancy KPI Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="space-y-0.5">
              <span className="text-[11px] text-slate-500 font-medium">
                Articles physiques suivis
              </span>
              <div className="text-lg sm:text-xl font-bold font-mono text-slate-900 tabular-nums">
                {inventoryProducts.length} réf.
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                {autoStockProductsCount} auto · {manualProductsCount} à la main
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-slate-500 font-medium">
                Changements / Écarts saisis
              </span>
              <div className="text-lg sm:text-xl font-bold font-mono text-amber-600 tabular-nums">
                {discrepancies.totalAdjusted} modifié(s)
              </div>
              {discrepancies.manualUpdated > 0 && (
                <div className="text-[11px] text-teal-700 font-medium tabular-nums">
                  dont {discrepancies.manualUpdated} compté(s) main
                </div>
              )}
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-slate-500 font-medium">
                Excédents / Entrées (+)
              </span>
              <div className="text-lg sm:text-xl font-bold font-mono text-emerald-600 tabular-nums">
                +{discrepancies.positive} u.
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[11px] text-slate-500 font-medium">
                Pertes / Consommations (-)
              </span>
              <div className="text-lg sm:text-xl font-bold font-mono text-rose-600 tabular-nums">
                -{discrepancies.negative} u.
              </div>
            </div>
          </div>

          {/* Filters & Actions */}
          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un produit Snack ou réserve..."
                  className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 pl-9 pr-3 py-2 rounded-xl focus:outline-none focus:border-amber-400"
                />
              </div>

              <select
                value={countModeFilter}
                onChange={(e) => setCountModeFilter(e.target.value as CountModeFilter)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                <option value="all">Tous modes ({inventoryProducts.length})</option>
                <option value="auto">Stock auto caisse ({autoStockProductsCount})</option>
                <option value="manual">Comptés à la main ({manualProductsCount})</option>
              </select>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer sm:max-w-[180px] truncate"
              >
                <option value="all">Toutes catégories Snack</option>
                {snackCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={handleResetToTheoretical}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                title="Rétablir les comptages sur les valeurs enregistrées"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>
            </div>
          </div>

          {/* Counting Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                  <tr>
                    <th className="p-3.5">Article</th>
                    <th className="p-3.5">Mode de suivi</th>
                    <th className="p-3.5 text-center">Stock / Dernier Relevé</th>
                    <th className="p-3.5 text-center font-bold text-slate-900">
                      Quantité Comptée
                    </th>
                    <th className="p-3.5 text-center">Écart / Variation</th>
                    <th className="p-3.5 text-right">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 space-y-2">
                        <div>Aucun article correspondant pour ce filtre d&apos;inventaire.</div>
                        {countModeFilter === 'manual' && onSaveProduct && (
                          <button
                            type="button"
                            onClick={handleOpenManualModal}
                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 font-bold text-xs hover:bg-teal-100 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Ajouter un produit compté à la main</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const isManual = getSnackStockMode(p) === 'manual_supply';
                      const unitLabel = getManualSupplyUnit(p);
                      const baseline = getProductBaseline(p);
                      const counted = countedStock[p.id] ?? baseline;
                      const diff = counted - baseline;
                      const cat = categories.find((c) => c.id === p.categoryId);

                      return (
                        <tr
                          key={p.id}
                          className={`hover:bg-slate-50/80 transition-colors ${
                            diff !== 0 ? 'bg-amber-50/30' : ''
                          }`}
                        >
                          <td className="p-3.5 font-bold text-slate-900">
                            <div className="flex items-center gap-2.5">
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                                  <Boxes className="w-4 h-4" />
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-slate-900">{p.name}</span>
                                  {isManual && (
                                    <span className="text-[10px] font-medium text-teal-700">
                                      ({unitLabel})
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-normal text-slate-500 flex items-center gap-1.5 mt-0.5">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: cat?.color || '#64748b' }}
                                  />
                                  <span>{cat?.name || 'Général'}</span>
                                  {p.isSavory && (
                                    <span className="text-orange-700 font-semibold">· Salé</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Mode (Stock auto vs Paquet compté à la main) */}
                          <td className="p-3.5">
                            <span
                              className={`text-[11px] font-semibold ${
                                isManual ? 'text-teal-700' : 'text-slate-700'
                              }`}
                            >
                              {isManual ? `Compté main (${unitLabel})` : 'Stock auto caisse'}
                            </span>
                          </td>

                          {/* Baseline: Theoretical Stock or Previous Manual Count */}
                          <td className="p-3.5 text-center font-mono tabular-nums">
                            <span
                              className={`inline-block px-3 py-1 rounded-lg border font-bold ${
                                isManual
                                  ? 'bg-teal-50/70 text-teal-900 border-teal-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {baseline} {unitLabel}
                            </span>
                            <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                              {isManual ? 'dernier relevé' : 'théorique'}
                            </div>
                          </td>

                          {/* Counted Stock Input with quick +/- buttons */}
                          <td className="p-3.5 text-center">
                            <div className="inline-flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
                              <button
                                type="button"
                                onClick={() => handleDeltaCounted(p.id, -5)}
                                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center border border-slate-200 cursor-pointer tabular-nums"
                                title="-5"
                              >
                                -5
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeltaCounted(p.id, -1)}
                                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center border border-slate-200 cursor-pointer"
                                title="-1"
                              >
                                <Minus className="w-3 h-3" />
                              </button>

                              <input
                                type="number"
                                min="0"
                                value={counted}
                                onChange={(e) =>
                                  handleUpdateCounted(p.id, parseInt(e.target.value, 10) || 0)
                                }
                                className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-center font-mono font-bold text-xs text-slate-900 focus:outline-none focus:border-amber-400 tabular-nums"
                              />

                              <button
                                type="button"
                                onClick={() => handleDeltaCounted(p.id, 1)}
                                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center border border-slate-200 cursor-pointer"
                                title="+1"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeltaCounted(p.id, 5)}
                                className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold text-[10px] flex items-center justify-center border border-slate-200 cursor-pointer tabular-nums"
                                title="+5"
                              >
                                +5
                              </button>
                            </div>
                          </td>

                          {/* Difference */}
                          <td className="p-3.5 text-center font-mono font-black text-xs tabular-nums">
                            {diff === 0 ? (
                              <span className="text-slate-400">0</span>
                            ) : diff > 0 ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                                +{diff}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                                {diff}
                              </span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="p-3.5 text-right whitespace-nowrap">
                            {diff === 0 ? (
                              <span className="text-slate-400 text-[11px]">
                                {isManual ? 'Relevé inchangé' : 'Conforme'}
                              </span>
                            ) : isManual ? (
                              <span className="text-teal-700 font-bold text-[11px]">
                                Nouveau relevé
                              </span>
                            ) : diff > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">
                                Excédent
                              </span>
                            ) : (
                              <span className="text-rose-700 font-bold text-[11px]">
                                Manquant
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Validation Bottom Footer */}
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex-1 w-full sm:w-auto">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notes ou motif de la session d&apos;inventaire :
              </label>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Ex: Inventaire fin de journée, relevé pains & boissons..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
              />
            </div>

            {!confirmApplyOpen ? (
              <button
                type="button"
                onClick={() => setConfirmApplyOpen(true)}
                disabled={discrepancies.totalAdjusted === 0}
                className="px-6 py-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-95 shrink-0 w-full sm:w-auto"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Valider &amp; Enregistrer l&apos;Inventaire ({discrepancies.totalAdjusted})
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmApplyOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={executeApplyInventory}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Confirmer ({discrepancies.totalAdjusted} art.)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. HISTORIQUE DES SESSIONS D'INVENTAIRE                       */}
      {/* ============================================================== */}
      {activeSubTab === 'history' && (
        <div className="space-y-4">
          {inventories.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 space-y-2">
              <History className="w-8 h-8 mx-auto opacity-30" />
              <p className="text-xs">Aucune session d&apos;inventaire archivée pour le moment.</p>
            </div>
          ) : (
            inventories.map((session) => (
              <div
                key={session.id}
                className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">
                        Session d&apos;inventaire du{' '}
                        {new Date(session.createdAt).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                        {session.totalAdjustedCount} article(s) mis à jour
                      </span>
                    </div>
                    {session.notes && (
                      <p className="text-xs text-slate-500 mt-0.5">Note : {session.notes}</p>
                    )}
                  </div>

                  <span className="text-xs text-slate-400 font-mono tabular-nums">
                    {new Date(session.createdAt).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                  {session.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="truncate pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 truncate">
                            {it.productName}
                          </span>
                          {it.isManualCount && (
                            <span className="text-[10px] font-semibold text-teal-700 shrink-0">
                              · Main
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                          {it.oldStock} → {it.newStock}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold text-xs shrink-0 px-2 py-0.5 rounded-md tabular-nums ${
                          it.difference > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {it.difference > 0 ? `+${it.difference}` : it.difference}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. JOURNAL DES SORTIES DE STOCK                              */}
      {/* ============================================================== */}
      {activeSubTab === 'outflows' && (
        <div className="space-y-4">
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                  <tr>
                    <th className="p-3.5">Date &amp; Heure</th>
                    <th className="p-3.5">Article déstocké</th>
                    <th className="p-3.5 text-center font-bold text-slate-900">
                      Quantité sortie
                    </th>
                    <th className="p-3.5">Motif</th>
                    <th className="p-3.5">Détail / Notes</th>
                    <th className="p-3.5 text-right">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockOutflows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        Aucune sortie de stock enregistrée.
                      </td>
                    </tr>
                  ) : (
                    stockOutflows.map((record) => {
                      const reasonLabels: Record<string, { label: string; color: string }> = {
                        casse: {
                          label: 'Casse / Dégradation',
                          color: 'bg-rose-50 text-rose-700 border-rose-200',
                        },
                        perime: {
                          label: 'DLC Dépassée / Périmé',
                          color: 'bg-orange-50 text-orange-700 border-orange-200',
                        },
                        consommation: {
                          label: 'Repas équipe / Personnel',
                          color: 'bg-blue-50 text-blue-700 border-blue-200',
                        },
                        degustation: {
                          label: 'Offert / Dégustation',
                          color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                        },
                        perte: {
                          label: 'Perte / Écart inexpliqué',
                          color: 'bg-purple-50 text-purple-700 border-purple-200',
                        },
                        autre: {
                          label: 'Autre motif',
                          color: 'bg-slate-100 text-slate-700 border-slate-200',
                        },
                      };
                      const rInfo = reasonLabels[record.reason] || {
                        label: record.reason,
                        color: 'bg-slate-100 text-slate-700 border-slate-200',
                      };

                      return (
                        <tr key={record.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3.5 font-mono text-slate-500 text-[11px] tabular-nums">
                            {new Date(record.date).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>

                          <td className="p-3.5 font-bold text-slate-900">{record.productName}</td>

                          <td className="p-3.5 text-center font-mono font-black text-rose-600 tabular-nums">
                            -{record.quantity}
                          </td>

                          <td className="p-3.5">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-lg border text-[10px] font-bold ${rInfo.color}`}
                            >
                              {rInfo.label}
                            </span>
                          </td>

                          <td className="p-3.5 text-slate-600 italic">
                            {record.reasonDetail || '—'}
                          </td>

                          <td className="p-3.5 text-right font-mono text-[10px]">
                            <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-bold">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Sortie validée</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: PRODUITS COMPTÉS À LA MAIN (CRÉATION OU BASCULE)        */}
      {/* ============================================================== */}
      {isManualModalOpen && onSaveProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Produits comptés à la main
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Ajoutez un produit hors stock auto ou basculez un article Snack existant
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => {
                  setManualModalTab('create');
                  setManualFormError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  manualModalTab === 'create'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nouveau produit à compter
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualModalTab('existing');
                  setManualFormError(null);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  manualModalTab === 'existing'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Articles Snack existants ({inventoryProducts.length})
              </button>
            </div>

            {manualModalTab === 'create' ? (
              <form onSubmit={handleCreateManualProduct} className="space-y-3.5 text-xs">
                {manualFormError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                    {manualFormError}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nom du paquet ou matière première :
                  </label>
                  <input
                    type="text"
                    required
                    value={newManualName}
                    onChange={(e) => setNewManualName(e.target.value)}
                    placeholder="Ex: Paquets de frites 2,5 kg, Poches à crêpes, Sacs de farine..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Catégorie Snack :
                    </label>
                    <select
                      value={newManualCategoryId}
                      onChange={(e) => setNewManualCategoryId(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-teal-500 cursor-pointer"
                    >
                      {snackCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Quantité actuelle :
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={newManualInitialQty}
                      onChange={(e) => setNewManualInitialQty(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900 focus:outline-none focus:border-teal-500 tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Unité :
                    </label>
                    <input
                      type="text"
                      value={newManualUnit}
                      onChange={(e) => setNewManualUnit(e.target.value)}
                      placeholder="paquets, sacs..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-semibold text-slate-900 focus:outline-none focus:border-teal-500"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {MANUAL_SUPPLY_UNIT_PRESETS.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setNewManualUnit(u)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        newManualUnit === u
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-teal-50'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  Ce paquet / matière restera hors de l’écran client de la caisse et apparaîtra automatiquement dans la partie 03 de la Carte Snack ainsi que dans l’Inventaire.
                </p>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(false)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                  >
                    Ajouter à l&apos;inventaire
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col space-y-3 text-xs">
                <div className="relative shrink-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={existingModalSearch}
                    onChange={(e) => setExistingModalSearch(e.target.value)}
                    placeholder="Rechercher un article Snack..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-slate-900 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {modalFilteredExistingProducts.map((prod) => {
                    const isManual = getSnackStockMode(prod) === 'manual_supply';
                    return (
                      <div
                        key={prod.id}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {isManual
                              ? `Compté à la main · Relevé : ${prod.manualCount ?? 0} ${getManualSupplyUnit(prod)}`
                              : `Stock auto caisse · Théorique : ${prod.stock ?? 0} unités`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleProductCountMode(prod)}
                          className={`px-3 py-1.5 rounded-lg border font-bold text-[11px] shrink-0 cursor-pointer transition-colors ${
                            isManual
                              ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-500'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300'
                          }`}
                        >
                          {isManual ? '✓ Compté à la main' : 'Passer en compté main'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-1 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsManualModalOpen(false)}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer"
                  >
                    Terminé
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: SORTIE DE STOCK DIRECTE SANS AUCUN CODE                 */}
      {/* ============================================================== */}
      {isOutflowModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                  <PackageMinus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Sortie de Stock Directe</h3>
                  <p className="text-[11px] text-slate-500">
                    Casse, DLC dépassée, repas équipe ou perte
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOutflowModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmOutflow} className="space-y-3.5 text-xs">
              {outflowError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {outflowError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Article Snack à déstocker :
                </label>
                <select
                  value={outflowProductId}
                  onChange={(e) => setOutflowProductId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {inventoryProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (
                      {getSnackStockMode(p) === 'manual_supply'
                        ? `Compté main : ${p.manualCount ?? 0} ${getManualSupplyUnit(p)}`
                        : `Stock : ${p.stock ?? 0} unités`}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Quantité à sortir :
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={outflowQuantity}
                    onChange={(e) => setOutflowQuantity(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Motif de la sortie :
                  </label>
                  <select
                    value={outflowReason}
                    onChange={(e) => setOutflowReason(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-900 focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    <option value="casse">Casse / Emballage abîmé</option>
                    <option value="perime">DLC Dépassée / Périmé</option>
                    <option value="consommation">Repas équipe / Personnel</option>
                    <option value="degustation">Offert client / Dégustation</option>
                    <option value="perte">Perte / Écart inexpliqué</option>
                    <option value="autre">Autre motif</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Détails / Précisions (facultatif) :
                </label>
                <input
                  type="text"
                  value={outflowReasonDetail}
                  onChange={(e) => setOutflowReasonDetail(e.target.value)}
                  placeholder="Ex: Bouteille tombée, carton écrasé, DLC..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsOutflowModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Confirmer le déstockage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
