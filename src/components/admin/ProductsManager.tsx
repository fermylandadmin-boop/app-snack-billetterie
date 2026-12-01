import React, { useState, useEffect, useMemo } from 'react';
import {
  Product,
  Category,
  ProductOptionGroup,
  ProductModule,
  SnackStockMode,
  BundleComponent,
  FormulaStep,
  VatRateConfig,
  ShoppingListItem,
} from '../../types';
import { PRESET_PRODUCT_IMAGES } from '../../data/products';
import {
  getSnackStockMode,
  getManualSupplyUnit,
  isManualSupplySnackProduct,
  MANUAL_SUPPLY_UNIT_PRESETS,
} from '../../utils/snackStockUtils';
import {
  Plus,
  Minus,
  Search,
  Edit2,
  Trash2,
  Utensils,
  Ticket,
  AlertTriangle,
  X,
  Image as ImageIcon,
  Flame,
  Layers,
  ShoppingCart,
  Lock,
  Boxes,
  Calculator,
  RotateCcw,
  Sliders,
  Users,
  ListChecks,
  Link2,
  ChefHat,
} from 'lucide-react';

interface ProductsManagerProps {
  products: Product[];
  categories: Category[];
  optionGroups: ProductOptionGroup[];
  shoppingList?: ShoppingListItem[];
  vatRates?: VatRateConfig[];
  defaultVatRate?: number;
  onSaveProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onToggleAvailability: (id: string) => void;
  onUpdateStock?: (id: string, newStock: number) => void;
  onAddToShoppingList?: (product: Product) => void;
  onToggleShoppingItem?: (product: Product, addToShopping: boolean) => void;
  fixedModule?: ProductModule;
}

type SnackSectionFilter = 'all' | SnackStockMode;

export const ProductsManager: React.FC<ProductsManagerProps> = ({
  products,
  categories,
  optionGroups,
  shoppingList = [],
  vatRates = [
    { id: 'vat-10', rate: 10, label: 'Taux intermédiaire (10%)', isDefault: true },
    { id: 'vat-55', rate: 5.5, label: 'Taux réduit (5,5%)' },
    { id: 'vat-20', rate: 20, label: 'Taux standard (20%)' },
  ],
  defaultVatRate = 10,
  onSaveProduct,
  onDeleteProduct,
  onToggleAvailability,
  onAddToShoppingList,
  onToggleShoppingItem,
  fixedModule,
}) => {
  const [search, setSearch] = useState('');
  const [selectedModule, setSelectedModule] = useState<ProductModule>(fixedModule || 'snack');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [snackSectionFilter, setSnackSectionFilter] = useState<SnackSectionFilter>('all');
  const [filterStockLow, setFilterStockLow] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmResetManualAll, setConfirmResetManualAll] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);
  // Optional: when creating a reserve pack directly from a 'no_stock' portion row, auto-link it on save
  const [pendingPortionToLinkId, setPendingPortionToLinkId] = useState<string | null>(null);

  useEffect(() => {
    if (fixedModule) {
      setSelectedModule(fixedModule);
      setSelectedCategory('all');
      setSnackSectionFilter('all');
      setConfirmResetManualAll(false);
      setConfirmDeleteProductId(null);
      if (fixedModule === 'billetterie') {
        setFilterStockLow(false);
      }
    }
  }, [fixedModule]);

  // Form state
  const [formName, setFormName] = useState('');
  const [formModule, setFormModule] = useState<ProductModule>('snack');
  const [formCategory, setFormCategory] = useState(categories[0]?.id || 'chaud');
  const [formPrice, setFormPrice] = useState('5.00');
  const [formVat, setFormVat] = useState(defaultVatRate.toString());
  const [formOptionGroups, setFormOptionGroups] = useState<string[]>([]);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formSnackStockMode, setFormSnackStockMode] = useState<SnackStockMode>('auto');
  const [formStock, setFormStock] = useState('20');
  const [formManualCount, setFormManualCount] = useState('0');
  const [formManualUnit, setFormManualUnit] = useState('paquets');
  const [formLinkedSupplyId, setFormLinkedSupplyId] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formIsSavory, setFormIsSavory] = useState(false);
  const [formulaSupplementDrafts, setFormulaSupplementDrafts] = useState<Record<string, string>>({});
  const [formIsFormula, setFormIsFormula] = useState(false);
  const [formFormulaSteps, setFormFormulaSteps] = useState<FormulaStep[]>([]);
  const [formIsBundle, setFormIsBundle] = useState(false);
  const [formBundleComponents, setFormBundleComponents] = useState<BundleComponent[]>([]);
  const [formAutoShopping, setFormAutoShopping] = useState(true);
  const [formVisitorsPerUnit, setFormVisitorsPerUnit] = useState('1');
  const [selectedComponentProduct, setSelectedComponentProduct] = useState('');
  const [componentQuantity, setComponentQuantity] = useState(1);

  const getEffectiveVisitorsPerUnit = (product: Product): number => {
    if (product.visitorsPerUnit !== undefined) return product.visitorsPerUnit;
    if (product.id === 'pass-famille') return 4;
    if (product.categoryId === 'billets-entree' || product.categoryId === 'abonnements') return 1;
    return 0;
  };

  const snackProductsAll = useMemo(
    () => products.filter((p) => p.module === 'snack'),
    [products]
  );

  const manualSupplyCatalog = useMemo(
    () => snackProductsAll.filter((p) => getSnackStockMode(p) === 'manual_supply'),
    [snackProductsAll]
  );

  const snackProductsCount = snackProductsAll.length;
  const billetterieProductsCount = products.filter(
    (p) => p.module === 'billetterie' && p.categoryId !== 'abonnements'
  ).length;

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const matchModule =
        p.module === selectedModule &&
        !(selectedModule === 'billetterie' && p.categoryId === 'abonnements');
      const matchCat = selectedCategory === 'all' || p.categoryId === selectedCategory;
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
      const mode = getSnackStockMode(p);
      const matchStock =
        !filterStockLow ||
        (mode === 'auto' && p.trackStock && (p.stock === undefined || p.stock <= 5));
      return matchModule && matchCat && matchSearch && matchStock;
    });
  }, [products, selectedModule, selectedCategory, search, filterStockLow]);

  // Split Snack products into 3 distinct blocks:
  // 1) Suivis en stock (décompte auto caisse ou formules)
  // 2) Articles vendus SANS décompte de stock (ex: Barquette de frites, Crêpe, Gaufre, Café)
  // 3) Paquets, Matières & Réserve — Comptage à la main (ex: Paquets de frites, hors caisse)
  const autoSnackProducts = useMemo(
    () => filtered.filter((p) => getSnackStockMode(p) === 'auto'),
    [filtered]
  );
  const noStockPosSnackProducts = useMemo(
    () => filtered.filter((p) => getSnackStockMode(p) === 'no_stock'),
    [filtered]
  );
  const manualSupplySnackProducts = useMemo(
    () => filtered.filter((p) => getSnackStockMode(p) === 'manual_supply'),
    [filtered]
  );

  const lowStockCount = useMemo(
    () =>
      snackProductsAll.filter(
        (p) =>
          getSnackStockMode(p) === 'auto' &&
          p.trackStock &&
          !p.isBundle &&
          !p.isFormula &&
          (p.stock === undefined || p.stock <= 5)
      ).length,
    [snackProductsAll]
  );

  const totalManualSupplyCount = useMemo(
    () => manualSupplySnackProducts.reduce((sum, p) => sum + (p.manualCount ?? 0), 0),
    [manualSupplySnackProducts]
  );

  const handleSwitchModule = (mod: ProductModule) => {
    setSelectedModule(mod);
    setSelectedCategory('all');
    setSnackSectionFilter('all');
    setConfirmResetManualAll(false);
    setConfirmDeleteProductId(null);
    if (mod === 'billetterie') {
      setFilterStockLow(false);
    }
  };

  const handleOpenCreate = (presetMode: SnackStockMode = 'auto') => {
    setEditingProduct(null);
    setPendingPortionToLinkId(null);
    setFormName('');
    setFormModule(selectedModule);
    const defaultCat =
      categories.find(
        (c) =>
          c.module === selectedModule &&
          !(selectedModule === 'billetterie' && c.id === 'abonnements')
      )?.id ||
      categories[0]?.id ||
      'chaud';
    setFormCategory(defaultCat);
    setFormPrice(
      selectedModule === 'billetterie'
        ? '10.00'
        : presetMode === 'manual_supply'
        ? '0.00'
        : presetMode === 'no_stock'
        ? '3.80'
        : '5.00'
    );
    setFormVat(defaultVatRate.toString());
    setFormOptionGroups([]);
    setFormAvailable(presetMode !== 'manual_supply');
    setFormSnackStockMode(presetMode);
    setFormStock('0');
    setFormManualCount('0');
    setFormManualUnit('paquets');
    setFormLinkedSupplyId('');
    setFormImageUrl('');
    setFormIsSavory(presetMode === 'no_stock');
    setFormIsFormula(false);
    setFormFormulaSteps([]);
    setFormulaSupplementDrafts({});
    setFormIsBundle(false);
    setFormBundleComponents([]);
    setFormAutoShopping(selectedModule === 'snack' && presetMode !== 'no_stock');
    setFormVisitorsPerUnit(selectedModule === 'billetterie' ? '1' : '0');
    setSelectedComponentProduct('');
    setComponentQuantity(1);
    setIsModalOpen(true);
  };

  // Shortcut from a Partie 2 row (e.g. "Barquette de frites") to create & link its Partie 3 pack (e.g. "Paquets de frites")
  const handleQuickCreateReservePackForPortion = (portion: Product) => {
    setEditingProduct(null);
    setPendingPortionToLinkId(portion.id);
    const cleanedBase = portion.name
      .replace(/^(barquette|cornet|portion|assiette|gobelet|tasse|coupe)\s+(de\s+|d['’])?/i, '')
      .trim();
    const suggestedName = cleanedBase
      ? `Paquets de ${cleanedBase.charAt(0).toLowerCase() + cleanedBase.slice(1)}`
      : `Paquets — ${portion.name}`;

    setFormName(suggestedName);
    setFormModule('snack');
    setFormCategory(portion.categoryId || 'chaud');
    setFormPrice('0.00');
    setFormVat('5.5');
    setFormOptionGroups([]);
    setFormAvailable(false);
    setFormSnackStockMode('manual_supply');
    setFormStock('0');
    setFormManualCount('0');
    setFormManualUnit('paquets');
    setFormLinkedSupplyId('');
    setFormImageUrl('');
    setFormIsSavory(false);
    setFormIsFormula(false);
    setFormFormulaSteps([]);
    setFormulaSupplementDrafts({});
    setFormIsBundle(false);
    setFormBundleComponents([]);
    setFormAutoShopping(true);
    setFormVisitorsPerUnit('0');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    const resolvedMode = getSnackStockMode(product);
    setEditingProduct(product);
    setPendingPortionToLinkId(null);
    setFormName(product.name);
    setFormModule(fixedModule || product.module || 'snack');
    setFormCategory(product.categoryId);
    setFormPrice(product.price.toString());
    setFormVat((product.vatRate || defaultVatRate).toString());
    setFormOptionGroups(product.optionGroupIds || []);
    setFormAvailable(resolvedMode === 'manual_supply' ? false : product.isAvailable);
    setFormSnackStockMode(resolvedMode);
    setFormStock((product.stock ?? 0).toString());
    setFormManualCount((product.manualCount ?? 0).toString());
    setFormManualUnit(getManualSupplyUnit(product));
    setFormLinkedSupplyId(product.linkedSupplyProductId || '');
    setFormImageUrl(product.imageUrl || '');
    setFormIsSavory(product.isSavory || false);
    setFormIsFormula(!!product.isFormula);
    setFormFormulaSteps(
      product.formulaSteps ? JSON.parse(JSON.stringify(product.formulaSteps)) : []
    );
    setFormulaSupplementDrafts({});
    setFormIsBundle(!!product.isBundle);
    setFormBundleComponents(product.bundleComponents || []);
    setFormAutoShopping(
      resolvedMode === 'no_stock' ? false : product.autoAddToShoppingList !== false
    );
    setFormVisitorsPerUnit(getEffectiveVisitorsPerUnit(product).toString());
    setSelectedComponentProduct('');
    setComponentQuantity(1);
    setIsModalOpen(true);
  };

  const handleUpdateManualCount = (product: Product, nextValue: number) => {
    const sanitized = Math.max(0, Math.floor(Number.isFinite(nextValue) ? nextValue : 0));
    onSaveProduct({
      ...product,
      snackStockMode: 'manual_supply',
      trackStock: false,
      isAvailable: false,
      manualCount: sanitized,
      manualUnit: getManualSupplyUnit(product),
    });
  };

  const handleUpdateManualUnitInline = (product: Product, nextUnit: string) => {
    onSaveProduct({
      ...product,
      snackStockMode: 'manual_supply',
      manualUnit: nextUnit,
    });
  };

  const handleResetAllManualCounts = () => {
    manualSupplySnackProducts.forEach((p) => {
      if ((p.manualCount ?? 0) !== 0) {
        onSaveProduct({
          ...p,
          snackStockMode: 'manual_supply',
          manualCount: 0,
        });
      }
    });
    setConfirmResetManualAll(false);
  };

  const handleQuickMoveSnackMode = (product: Product, targetMode: SnackStockMode) => {
    if (product.isBundle || product.isFormula) return;
    if (targetMode === 'auto') {
      onSaveProduct({
        ...product,
        snackStockMode: 'auto',
        trackStock: true,
        stock: product.stock ?? product.manualCount ?? 0,
        isAvailable: product.price > 0 ? true : product.isAvailable,
      });
    } else if (targetMode === 'no_stock') {
      onSaveProduct({
        ...product,
        snackStockMode: 'no_stock',
        trackStock: false,
        isAvailable: true,
        autoAddToShoppingList: false,
      });
    } else {
      onSaveProduct({
        ...product,
        snackStockMode: 'manual_supply',
        trackStock: false,
        isAvailable: false,
        price: 0,
        manualCount: product.manualCount ?? product.stock ?? 0,
        manualUnit: product.manualUnit?.trim() || 'paquets',
      });
    }
  };

  const handleAddBundleComponent = () => {
    if (!selectedComponentProduct) return;
    const target = products.find((p) => p.id === selectedComponentProduct);
    if (!target) return;
    setFormBundleComponents((prev) => {
      const exists = prev.find((c) => c.productId === target.id);
      if (exists) {
        return prev.map((c) =>
          c.productId === target.id
            ? { ...c, quantity: c.quantity + componentQuantity }
            : c
        );
      }
      return [
        ...prev,
        { productId: target.id, productName: target.name, quantity: componentQuantity },
      ];
    });
    setSelectedComponentProduct('');
    setComponentQuantity(1);
  };

  const handleRemoveBundleComponent = (index: number) => {
    setFormBundleComponents((prev) => prev.filter((_, i) => i !== index));
  };

  const handleToggleOptionGroup = (groupId: string) => {
    setFormOptionGroups((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const handlePresetFormulaSteps = () => {
    const snackCandidates = products.filter(
      (p) =>
        p.module === 'snack' &&
        !p.isFormula &&
        !p.isBundle &&
        !isManualSupplySnackProduct(p) &&
        p.id !== editingProduct?.id
    );
    const mainDishes = snackCandidates
      .filter((p) => p.categoryId === 'chaud' || p.categoryId === 'sandwichs')
      .map((p) => p.id);
    const sides = snackCandidates
      .filter((p) => p.categoryId === 'frites' || p.name.toLowerCase().includes('frite'))
      .map((p) => p.id);
    const drinks = snackCandidates
      .filter(
        (p) =>
          p.categoryId === 'boissons' ||
          p.categoryId === 'boissons-chaudes' ||
          p.categoryId === 'fraicheur'
      )
      .map((p) => p.id);

    const ts = Date.now();
    const generated: FormulaStep[] = [
      {
        id: `step-${ts}-1`,
        title: 'Choix du plat',
        productIds: mainDishes,
      },
      {
        id: `step-${ts}-2`,
        title: 'Accompagnement',
        productIds: sides,
      },
      {
        id: `step-${ts}-3`,
        title: 'Boisson au choix',
        productIds: drinks,
      },
    ];
    setFormFormulaSteps(generated);
    setFormulaSupplementDrafts({});
  };

  const handleAddEmptyFormulaStep = () => {
    setFormFormulaSteps((prev) => [
      ...prev,
      {
        id: `step-${Date.now()}-${prev.length + 1}`,
        title: `Étape ${prev.length + 1}`,
        productIds: [],
      },
    ]);
  };

  const handleUpdateFormulaStepTitle = (stepIdx: number, title: string) => {
    setFormFormulaSteps((prev) =>
      prev.map((step, i) => (i === stepIdx ? { ...step, title } : step))
    );
  };

  const handleToggleFormulaStepProduct = (stepIdx: number, prodId: string) => {
    setFormFormulaSteps((prev) =>
      prev.map((step, i) => {
        if (i !== stepIdx) return step;
        const exists = step.productIds.includes(prodId);
        const nextSupplements = { ...(step.productSupplements || {}) };
        if (exists) {
          delete nextSupplements[prodId];
        }
        return {
          ...step,
          productIds: exists
            ? step.productIds.filter((id) => id !== prodId)
            : [...step.productIds, prodId],
          productSupplements:
            Object.keys(nextSupplements).length > 0 ? nextSupplements : undefined,
        };
      })
    );
  };

  const handleSetFormulaStepProductSupplement = (
    stepIdx: number,
    prodId: string,
    amount: number
  ) => {
    const cleanAmt = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
    setFormFormulaSteps((prev) =>
      prev.map((step, i) => {
        if (i !== stepIdx) return step;
        const nextSupplements = { ...(step.productSupplements || {}) };
        if (cleanAmt > 0) {
          nextSupplements[prodId] = cleanAmt;
        } else {
          delete nextSupplements[prodId];
        }
        return {
          ...step,
          productSupplements:
            Object.keys(nextSupplements).length > 0 ? nextSupplements : undefined,
        };
      })
    );
  };

  const handleDeleteFormulaStep = (stepIdx: number) => {
    setFormFormulaSteps((prev) => prev.filter((_, i) => i !== stepIdx));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const isSnack = formModule === 'snack';
    const cleanedFormulaSteps =
      isSnack && formIsFormula
        ? formFormulaSteps
            .map((s) => {
              const validIds = s.productIds.filter(Boolean);
              const validIdSet = new Set(validIds);
              const cleanedSupplements: Record<string, number> = {};
              if (s.productSupplements) {
                for (const [pid, rawAmount] of Object.entries(s.productSupplements)) {
                  const amt = Math.round((Number(rawAmount) || 0) * 100) / 100;
                  if (validIdSet.has(pid) && amt > 0) {
                    cleanedSupplements[pid] = amt;
                  }
                }
              }
              return {
                id: s.id,
                title: s.title.trim() || 'Choix',
                productIds: validIds,
                ...(Object.keys(cleanedSupplements).length > 0
                  ? { productSupplements: cleanedSupplements }
                  : {}),
              };
            })
            .filter((s) => s.productIds.length > 0)
        : [];

    const effectiveIsFormula = isSnack && formIsFormula && cleanedFormulaSteps.length > 0;
    const effectiveIsBundle = isSnack && !effectiveIsFormula && formIsBundle;

    const resolvedSnackMode: SnackStockMode | undefined = !isSnack
      ? undefined
      : effectiveIsFormula || effectiveIsBundle
      ? 'auto'
      : formSnackStockMode;

    const isManualSupply = isSnack && resolvedSnackMode === 'manual_supply';
    const isNoStockPos = isSnack && resolvedSnackMode === 'no_stock';
    const effectiveTrackStock =
      isSnack && resolvedSnackMode === 'auto' && !effectiveIsFormula && !effectiveIsBundle;

    const priceNum = isManualSupply ? 0 : Math.max(0, parseFloat(formPrice.replace(',', '.')) || 0);
    const vatNum = parseFloat(formVat) || defaultVatRate;
    const stockNum = Math.max(0, parseInt(formStock, 10) || 0);
    const manualCountNum = Math.max(0, parseInt(formManualCount, 10) || 0);
    const cleanedUnit = (formManualUnit.trim() || 'paquets').slice(0, 40);

    const visitorsNum =
      formModule === 'billetterie'
        ? Math.max(0, parseInt(formVisitorsPerUnit, 10) || 0)
        : undefined;

    const generatedId = editingProduct
      ? editingProduct.id
      : isManualSupply
      ? `prod-manual-${Date.now()}`
      : `prod-${Date.now()}`;

    const productData: Product = {
      id: generatedId,
      name: formName.trim().slice(0, 200),
      module: formModule,
      categoryId: formCategory,
      price: priceNum,
      vatRate: vatNum,
      color:
        categories.find((c) => c.id === formCategory)?.color ||
        (formModule === 'billetterie' ? '#6366f1' : isManualSupply ? '#0d9488' : '#f59e0b'),
      isAvailable: isManualSupply ? false : formAvailable,
      trackStock: effectiveTrackStock,
      snackStockMode: resolvedSnackMode,
      stock: !isSnack
        ? undefined
        : effectiveTrackStock
        ? editingProduct && getSnackStockMode(editingProduct) === 'auto'
          ? editingProduct.stock ?? 0
          : stockNum
        : editingProduct?.stock,
      manualCount: !isSnack
        ? undefined
        : isManualSupply
        ? manualCountNum
        : editingProduct?.manualCount,
      manualUnit: isManualSupply ? cleanedUnit : undefined,
      linkedSupplyProductId:
        isNoStockPos && formLinkedSupplyId ? formLinkedSupplyId.slice(0, 128) : undefined,
      optionGroupIds:
        !isSnack || isManualSupply ? [] : formOptionGroups,
      imageUrl: formImageUrl.trim() || undefined,
      isSavory: !isSnack || isManualSupply ? false : formIsSavory,
      isFormula: effectiveIsFormula,
      formulaSteps: effectiveIsFormula ? cleanedFormulaSteps : undefined,
      isBundle: effectiveIsBundle,
      bundleComponents: effectiveIsBundle ? formBundleComponents : undefined,
      autoAddToShoppingList:
        !isSnack || effectiveIsFormula || effectiveIsBundle || isNoStockPos
          ? false
          : formAutoShopping,
      visitorsPerUnit: visitorsNum,
    };

    onSaveProduct(productData);

    // If created via "+ Créer paquet réserve" from a Partie 2 portion (ex: Barquette de frites), link it immediately!
    if (pendingPortionToLinkId && isManualSupply) {
      const targetPortion = products.find((p) => p.id === pendingPortionToLinkId);
      if (targetPortion) {
        onSaveProduct({
          ...targetPortion,
          snackStockMode: 'no_stock',
          trackStock: false,
          linkedSupplyProductId: productData.id,
        });
      }
      setPendingPortionToLinkId(null);
    }

    setSelectedModule(fixedModule || formModule);
    setIsModalOpen(false);
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 600;
        let width = img.width;
        let height = img.height;

        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);
        setFormImageUrl(compressedBase64);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const renderShoppingCell = (product: Product) => {
    if (product.isBundle || product.isFormula || getSnackStockMode(product) === 'no_stock') {
      return <span className="text-[10px] text-slate-400 font-mono">—</span>;
    }
    const isPendingInShopping = shoppingList.some(
      (s) => s.productId === product.id && !s.isPurchased
    );
    return (
      <div className="flex items-center justify-center">
        <label
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
          title={
            isPendingInShopping
              ? "Article dans la liste de commande (reste coché tant que la commande n'a pas été validée)"
              : 'Cocher pour ajouter à la commande fournisseur'
          }
        >
          <input
            type="checkbox"
            checked={isPendingInShopping}
            onChange={() => {
              if (onToggleShoppingItem) {
                onToggleShoppingItem(product, !isPendingInShopping);
              } else if (onAddToShoppingList && !isPendingInShopping) {
                onAddToShoppingList(product);
              }
            }}
            aria-label={`Ajouter ${product.name} à la commande`}
            className="w-4.5 h-4.5 rounded border-slate-300 text-amber-500 focus:ring-0 cursor-pointer accent-amber-500"
          />
        </label>
      </div>
    );
  };

  const renderDeleteControl = (product: Product) => {
    if (confirmDeleteProductId === product.id) {
      return (
        <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-1.5 py-0.5">
          <span className="text-[10px] font-bold text-rose-800 whitespace-nowrap">Suppr. ?</span>
          <button
            type="button"
            onClick={() => {
              onDeleteProduct(product.id);
              setConfirmDeleteProductId(null);
            }}
            className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
          >
            Oui
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteProductId(null)}
            className="px-1.5 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold border border-slate-200 cursor-pointer"
          >
            Non
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteProductId(product.id)}
        className="p-1.5 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
        title="Supprimer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    );
  };

  const showSectionAuto = snackSectionFilter === 'all' || snackSectionFilter === 'auto';
  const showSectionNoStock = snackSectionFilter === 'all' || snackSectionFilter === 'no_stock';
  const showSectionManualSupply =
    snackSectionFilter === 'all' || snackSectionFilter === 'manual_supply';

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {selectedModule === 'snack'
              ? 'Carte & Produits — Snack du Parc'
              : 'Carte & Produits — Billetterie & Activités'}
          </h2>
          <p className="text-xs text-slate-500">
            {selectedModule === 'snack'
              ? '3 parties séparées : 1) Articles suivis auto · 2) Portions vendues sans décompte (ex : barquette de frites) · 3) Paquets & matières comptés à la main'
              : 'Gérez vos tarifs d’entrée, pass famille et activités (les tarifs de Pass Annuels / Saison se gèrent dans l’onglet « Pass Saison »)'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            handleOpenCreate(
              selectedModule === 'snack' && snackSectionFilter !== 'all'
                ? snackSectionFilter
                : 'auto'
            )
          }
          className={`px-4 py-2.5 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 self-start sm:self-auto whitespace-nowrap ${
            selectedModule === 'billetterie'
              ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
              : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>
            {selectedModule === 'snack'
              ? 'Ajouter au catalogue Snack'
              : 'Ajouter un billet / activité'}
          </span>
        </button>
      </div>

      {/* Filters & Optional Module Switcher */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3 shadow-xs">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
          {!fixedModule && (
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchModule('snack')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                  selectedModule === 'snack'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Utensils className="w-3.5 h-3.5 text-amber-500" />
                <span>Carte Snack</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {snackProductsCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchModule('billetterie')}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                  selectedModule === 'billetterie'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Ticket className="w-3.5 h-3.5 text-indigo-500" />
                <span>Billetterie</span>
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {billetterieProductsCount}
                </span>
              </button>
            </div>
          )}

          {/* Search */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                selectedModule === 'snack'
                  ? 'Rechercher un article, une barquette, un paquet en réserve...'
                  : 'Rechercher un billet ou une activité...'
              }
              className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 pl-9 pr-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 placeholder-slate-400"
            />
          </div>

          {/* Category selector for current module only */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-xs text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 cursor-pointer"
          >
            <option value="all">Toutes les catégories</option>
            {categories
              .filter(
                (c) =>
                  c.module === selectedModule &&
                  !(selectedModule === 'billetterie' && c.id === 'abonnements')
              )
              .sort((a, b) => a.order - b.order)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>

          {/* Low Stock Filter (Snack only) */}
          {selectedModule === 'snack' && (
            <button
              type="button"
              onClick={() => {
                const next = !filterStockLow;
                setFilterStockLow(next);
                if (next) setSnackSectionFilter('auto');
              }}
              className={`px-3 py-2 text-xs font-bold rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                filterStockLow
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="tabular-nums">Stocks faibles ({lowStockCount})</span>
            </button>
          )}
        </div>

        {/* Interactive 3-Part Segmented Filter Bar (Snack only) */}
        {selectedModule === 'snack' && (
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setSnackSectionFilter('all');
                setFilterStockLow(false);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                snackSectionFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Toutes les parties ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => setSnackSectionFilter('auto')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                snackSectionFilter === 'auto'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1. Stock auto caisse ({autoSnackProducts.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSnackSectionFilter('no_stock');
                setFilterStockLow(false);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                snackSectionFilter === 'no_stock'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2. Vendus sans décompte ({noStockPosSnackProducts.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSnackSectionFilter('manual_supply');
                setFilterStockLow(false);
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                snackSectionFilter === 'manual_supply'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3. Paquets comptés à la main ({manualSupplySnackProducts.length})
            </button>
          </div>
        )}
      </div>

      {/* Low stock warning banner (Snack only) */}
      {selectedModule === 'snack' && lowStockCount > 0 && (
        <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Alerte Stock Snack :</strong> {lowStockCount} produit(s) suivi(s) en stock sont
              à ≤ 5 unités.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !filterStockLow;
              setFilterStockLow(next);
              setSnackSectionFilter(next ? 'auto' : 'all');
            }}
            className="text-xs font-bold text-amber-800 underline hover:text-amber-950 cursor-pointer shrink-0 whitespace-nowrap"
          >
            {filterStockLow ? 'Voir toute la carte Snack' : 'Filtrer les stocks faibles'}
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* VUE SNACK : 3 PARTIES DISTINCTES                                  */}
      {/* ================================================================= */}
      {selectedModule === 'snack' ? (
        <div className="space-y-8">
          {/* =============================================================== */}
          {/* PARTIE 1 : PRODUITS VENDUS & SUIVIS EN STOCK (DÉCOMPTE AUTO)    */}
          {/* =============================================================== */}
          {showSectionAuto && (
            <section className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
              <div className="p-4 sm:px-5 bg-slate-50/90 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                    <Boxes className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">
                        01. Produits suivis en stock (décompte auto caisse)
                      </h3>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        · {autoSnackProducts.length} article{autoSnackProducts.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Vendus en caisse et décomptés 1 par 1 automatiquement à chaque encaissement · Stock ajusté via Inventaire ou Arrivages
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenCreate('auto')}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shadow-2xs whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Nouvel article suivi</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                    <tr>
                      <th
                        className="p-3 text-center w-24"
                        title="Cocher pour ajouter à la commande. Reste coché tant que la commande n'a pas été validée"
                      >
                        Commande
                      </th>
                      <th className="p-3">Photo</th>
                      <th className="p-3">Nom du produit</th>
                      <th className="p-3">Catégorie</th>
                      <th className="p-3 text-center">Stock actuel</th>
                      <th className="p-3 text-right">Prix TTC</th>
                      <th className="p-3 text-center">TVA</th>
                      <th className="p-3 text-center">État</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {autoSnackProducts.map((product) => {
                      const category = categories.find((c) => c.id === product.categoryId);
                      const isOutOfStock =
                        product.trackStock && (product.stock === undefined || product.stock <= 0);
                      const isLowStock =
                        product.trackStock &&
                        product.stock !== undefined &&
                        product.stock > 0 &&
                        product.stock <= 5;

                      return (
                        <tr key={product.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="p-3 text-center">{renderShoppingCell(product)}</td>

                          <td className="p-3">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                          </td>

                          <td className="p-3 min-w-[180px] sm:min-w-[220px]">
                            <div className="font-bold text-slate-900 break-words leading-snug">{product.name}</div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-slate-500">
                              {product.isSavory && (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                  <Flame className="w-3 h-3 shrink-0" />
                                  <span>Salé (KDS Cuisine)</span>
                                </span>
                              )}
                              {product.isFormula && (
                                <>
                                  {product.isSavory && <span aria-hidden="true">·</span>}
                                  <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                    <ListChecks className="w-3 h-3 shrink-0" />
                                    <span>
                                      Formule pas à pas ({product.formulaSteps?.length || 0} étapes
                                      {(() => {
                                        const suppCount = (product.formulaSteps || []).reduce(
                                          (sum, st) =>
                                            sum +
                                            Object.values(st.productSupplements || {}).filter(
                                              (v) => Number(v) > 0
                                            ).length,
                                          0
                                        );
                                        return suppCount > 0
                                          ? ` · ${suppCount} suppl. configuré${suppCount > 1 ? 's' : ''}`
                                          : '';
                                      })()}
                                      )
                                    </span>
                                  </span>
                                </>
                              )}
                              {product.isBundle && !product.isFormula && (
                                <>
                                  {product.isSavory && <span aria-hidden="true">·</span>}
                                  <span
                                    className="inline-flex items-center gap-1 text-indigo-700 font-semibold"
                                    title={product.bundleComponents
                                      ?.map((c) => `${c.quantity}x ${c.productName || c.productId}`)
                                      .join(', ')}
                                  >
                                    <Layers className="w-3 h-3 shrink-0" />
                                    <span>
                                      Formule fixe ({product.bundleComponents?.length || 0} ingr.)
                                    </span>
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="p-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: category?.color || '#f59e0b' }}
                              />
                              <span>{category?.name || product.categoryId}</span>
                            </span>
                          </td>

                          <td className="p-3 text-center">
                            {product.isFormula ? (
                              <span className="text-[11px] text-amber-800 font-mono tabular-nums whitespace-nowrap">
                                Pas à pas ({product.formulaSteps?.length || 0} étapes)
                              </span>
                            ) : product.isBundle ? (
                              <span className="text-[11px] text-indigo-700 font-mono whitespace-nowrap">
                                Selon composants
                              </span>
                            ) : (
                              <span
                                className={`font-mono font-bold text-xs px-2.5 py-1 rounded-lg border inline-block tabular-nums whitespace-nowrap ${
                                  isOutOfStock
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : isLowStock
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-50 text-slate-800 border-slate-200'
                                }`}
                                title="Stock en magasin (modifiable via Inventaire ou Arrivages)"
                              >
                                {product.stock ?? 0} unités
                              </span>
                            )}
                          </td>

                          <td className="p-3 font-mono font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">
                            {product.price.toFixed(2).replace('.', ',')} €
                          </td>
                          <td className="p-3 font-mono text-center text-slate-500 tabular-nums">
                            {product.vatRate || defaultVatRate}%
                          </td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => onToggleAvailability(product.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                product.isAvailable
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                              }`}
                            >
                              {product.isAvailable ? 'En vente' : 'Masqué'}
                            </button>
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              {!product.isBundle && !product.isFormula && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickMoveSnackMode(product, 'no_stock')}
                                  className="px-2 py-1 hover:bg-orange-50 rounded-lg text-[10px] font-bold text-slate-500 hover:text-orange-700 border border-transparent hover:border-orange-200 transition-colors cursor-pointer whitespace-nowrap"
                                  title="Basculer en article vendu sans décompte de stock (ex: portion/barquette)"
                                >
                                  Sans décompte
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(product)}
                                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                title="Modifier le produit"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {renderDeleteControl(product)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {autoSnackProducts.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-xs text-slate-500">
                          Aucun produit suivi en stock automatique ne correspond aux filtres actuels.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* =============================================================== */}
          {/* PARTIE 2 : ARTICLES VENDUS SANS DÉCOMPTE DE STOCK (PORTIONS)    */}
          {/* Ex: Barquette de frites, Crêpe, Gaufre, Café...                 */}
          {/* =============================================================== */}
          {showSectionNoStock && (
            <section className="border border-orange-200/90 rounded-2xl overflow-hidden bg-white shadow-xs">
              <div className="p-4 sm:px-5 bg-orange-50/50 border-b border-orange-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-800 border border-orange-200 flex items-center justify-center shrink-0">
                    <ChefHat className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">
                        02. Articles vendus sans décompte de stock (portions &amp; préparations)
                      </h3>
                      <span className="text-xs text-orange-800 font-mono tabular-nums">
                        · {noStockPosSnackProducts.length} article
                        {noStockPosSnackProducts.length > 1 ? 's' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Vendus en caisse (ex : <strong>Barquette de frites</strong>, crêpe, gaufre, café) mais <strong>jamais décomptés à l’unité</strong> · Vous comptez uniquement vos paquets en réserve dans la partie 03 ci-dessous
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenCreate('no_stock')}
                  className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto shadow-2xs whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Nouvel article sans décompte</span>
                </button>
              </div>

              {filterStockLow ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
                  <p>
                    Le filtre « Stocks faibles » est actif. Ces portions ne se décomptent jamais en caisse.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilterStockLow(false)}
                    className="text-orange-700 font-bold underline cursor-pointer"
                  >
                    Désactiver le filtre pour voir les portions sans décompte
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                      <tr>
                        <th className="p-3">Photo</th>
                        <th className="p-3">Article vendu en caisse</th>
                        <th className="p-3">Catégorie</th>
                        <th className="p-3">Paquet / réserve associé (informatif)</th>
                        <th className="p-3 text-right">Prix TTC</th>
                        <th className="p-3 text-center">TVA</th>
                        <th className="p-3 text-center">État</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {noStockPosSnackProducts.map((product) => {
                        const category = categories.find((c) => c.id === product.categoryId);
                        const linkedSupply = product.linkedSupplyProductId
                          ? products.find((p) => p.id === product.linkedSupplyProductId)
                          : undefined;

                        return (
                          <tr
                            key={product.id}
                            className="hover:bg-orange-50/20 transition-colors"
                          >
                            <td className="p-3">
                              {product.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                                  <ImageIcon className="w-4 h-4" />
                                </div>
                              )}
                            </td>

                            <td className="p-3 min-w-[180px] sm:min-w-[220px]">
                              <div className="font-bold text-slate-900 break-words leading-snug">{product.name}</div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-slate-500">
                                <span>Aucun décompte en caisse</span>
                                {product.isSavory && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                      <Flame className="w-3 h-3 shrink-0" />
                                      <span>Salé (KDS Cuisine)</span>
                                    </span>
                                  </>
                                )}
                                {product.optionGroupIds && product.optionGroupIds.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{product.optionGroupIds.length} option(s)</span>
                                  </>
                                )}
                              </div>
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: category?.color || '#ea580c' }}
                                />
                                <span>{category?.name || product.categoryId}</span>
                              </span>
                            </td>

                            {/* Informative Reserve Link (zero deduction on sale) */}
                            <td className="p-3">
                              {linkedSupply ? (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800">
                                    <Link2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                    <span>{linkedSupply.name}</span>
                                  </span>
                                  <span className="text-[11px] font-mono text-slate-600 tabular-nums whitespace-nowrap">
                                    · {linkedSupply.manualCount ?? 0}{' '}
                                    {getManualSupplyUnit(linkedSupply)}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[11px] text-slate-400">
                                    Portion libre (hors inventaire)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickCreateReservePackForPortion(product)}
                                    className="px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                    title="Créer un paquet / matière à compter à la main en partie 03 pour cette portion"
                                  >
                                    + Créer paquet réserve
                                  </button>
                                </div>
                              )}
                            </td>

                            <td className="p-3 font-mono font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">
                              {product.price.toFixed(2).replace('.', ',')} €
                            </td>
                            <td className="p-3 font-mono text-center text-slate-500 tabular-nums">
                              {product.vatRate || defaultVatRate}%
                            </td>
                            <td className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => onToggleAvailability(product.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                                  product.isAvailable
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                                }`}
                              >
                                {product.isAvailable ? 'En vente' : 'Masqué'}
                              </button>
                            </td>
                            <td className="p-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleQuickMoveSnackMode(product, 'auto')}
                                  className="px-2 py-1 hover:bg-amber-50 rounded-lg text-[10px] font-bold text-slate-500 hover:text-amber-800 border border-transparent hover:border-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                                  title="Basculer vers le suivi de stock automatique 1 par 1"
                                >
                                  Stock auto
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(product)}
                                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                  title="Modifier l'article"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                {renderDeleteControl(product)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {noStockPosSnackProducts.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-8 text-center">
                            <div className="max-w-md mx-auto space-y-2">
                              <p className="text-xs font-bold text-slate-700">
                                Aucun article vendu sans décompte de stock pour le moment
                              </p>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                Ajoutez ici vos portions préparées (ex :{' '}
                                <strong>Barquette de frites</strong>, crêpes, gaufres, cafés) pour les
                                vendre en caisse sans qu’elles ne décomptent un stock unitaire.
                              </p>
                              <button
                                type="button"
                                onClick={() => handleOpenCreate('no_stock')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Créer une portion sans décompte</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* =============================================================== */}
          {/* PARTIE 3 : PAQUETS, MATIÈRES & RÉSERVE — COMPTAGE À LA MAIN     */}
          {/* Ex: Paquets de frites, sacs, cartons, poches... (Hors caisse)   */}
          {/* =============================================================== */}
          {showSectionManualSupply && (
            <section className="border border-teal-200/90 rounded-2xl overflow-hidden bg-white shadow-xs">
              <div className="p-4 sm:px-5 bg-teal-50/50 border-b border-teal-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 border border-teal-200 flex items-center justify-center shrink-0">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">
                        03. Paquets, Matières &amp; Réserve — Comptage à la main (hors caisse)
                      </h3>
                      <span className="text-xs text-teal-800 font-mono tabular-nums">
                        · {manualSupplySnackProducts.length} référence
                        {manualSupplySnackProducts.length > 1 ? 's' : ''} · Total compté :{' '}
                        {totalManualSupplyCount}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Conditionnements comptés à la main (ex : <strong>Paquets de frites</strong>, sacs, cartons, poches à crêpes…) · Non affichés sur l’écran client · Synchronisés avec l’Inventaire, les Commandes et les Arrivages
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {totalManualSupplyCount > 0 &&
                    (confirmResetManualAll ? (
                      <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-rose-200">
                        <span className="text-[11px] font-bold text-rose-700">
                          Remettre tout à 0 ?
                        </span>
                        <button
                          type="button"
                          onClick={handleResetAllManualCounts}
                          className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded-md text-[11px] font-bold cursor-pointer"
                        >
                          Oui
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetManualAll(false)}
                          className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-bold cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmResetManualAll(true)}
                        className="px-3 py-1.5 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Tout remettre à 0</span>
                      </button>
                    ))}

                  <button
                    type="button"
                    onClick={() => handleOpenCreate('manual_supply')}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Nouveau paquet / matière à compter</span>
                  </button>
                </div>
              </div>

              {filterStockLow ? (
                <div className="p-6 text-center text-xs text-slate-500 space-y-1.5">
                  <p>
                    Le filtre « Stocks faibles » est actif. Désactivez-le pour afficher vos paquets comptés à la main.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilterStockLow(false)}
                    className="text-teal-700 font-bold underline cursor-pointer"
                  >
                    Afficher les paquets comptés à la main
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                      <tr>
                        <th
                          className="p-3 text-center w-24"
                          title="Cocher pour ajouter ce paquet / matière à la liste de courses fournisseur"
                        >
                          Commande
                        </th>
                        <th className="p-3">Paquet / Matière en réserve</th>
                        <th className="p-3">Catégorie</th>
                        <th className="p-3 text-center">Comptage à la main</th>
                        <th className="p-3">Unité</th>
                        <th className="p-3">Portions caisse rattachées</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {manualSupplySnackProducts.map((product) => {
                        const category = categories.find((c) => c.id === product.categoryId);
                        const count = product.manualCount ?? 0;
                        const unit = getManualSupplyUnit(product);
                        const linkedPortions = snackProductsAll.filter(
                          (p) =>
                            getSnackStockMode(p) === 'no_stock' &&
                            p.linkedSupplyProductId === product.id
                        );

                        return (
                          <tr key={product.id} className="hover:bg-teal-50/20 transition-colors">
                            <td className="p-3 text-center">{renderShoppingCell(product)}</td>

                            <td className="p-3 min-w-[180px] sm:min-w-[220px]">
                              <div className="font-bold text-slate-900 break-words leading-snug">{product.name}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Réserve interne · Non affiché sur la caisse client
                              </div>
                            </td>

                            <td className="p-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: category?.color || '#0d9488' }}
                                />
                                <span>{category?.name || product.categoryId}</span>
                              </span>
                            </td>

                            {/* Interactive Manual Counter */}
                            <td className="p-3">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateManualCount(product, count - 1)}
                                  disabled={count <= 0}
                                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                                  title="Retirer 1"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>

                                <input
                                  type="number"
                                  min="0"
                                  value={count}
                                  onChange={(e) =>
                                    handleUpdateManualCount(
                                      product,
                                      parseInt(e.target.value, 10) || 0
                                    )
                                  }
                                  className="w-16 text-center font-mono font-extrabold text-xs py-1.5 px-1.5 rounded-lg border border-teal-300 bg-teal-50/40 text-slate-900 focus:outline-none focus:border-teal-600 tabular-nums"
                                />

                                <button
                                  type="button"
                                  onClick={() => handleUpdateManualCount(product, count + 1)}
                                  className="w-8 h-8 rounded-lg bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                                  title="Ajouter 1"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>

                                {count > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateManualCount(product, 0)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Remettre ce compteur à 0"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* Quick Unit Selector */}
                            <td className="p-3">
                              <select
                                value={
                                  MANUAL_SUPPLY_UNIT_PRESETS.includes(unit) ? unit : unit
                                }
                                onChange={(e) =>
                                  handleUpdateManualUnitInline(product, e.target.value)
                                }
                                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 focus:outline-none focus:border-teal-500 cursor-pointer"
                              >
                                {!MANUAL_SUPPLY_UNIT_PRESETS.includes(unit) && (
                                  <option value={unit}>{unit}</option>
                                )}
                                {MANUAL_SUPPLY_UNIT_PRESETS.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* Linked POS portions */}
                            <td className="p-3">
                              {linkedPortions.length > 0 ? (
                                <div className="text-xs text-slate-700">
                                  {linkedPortions.map((lp) => lp.name).join(' · ')}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Aucune portion rattachée
                                </span>
                              )}
                            </td>

                            <td className="p-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(product)}
                                  className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                                  title="Modifier le paquet / matière"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                {renderDeleteControl(product)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                      {manualSupplySnackProducts.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-8 text-center">
                            <div className="max-w-md mx-auto space-y-2">
                              <p className="text-xs font-bold text-slate-700">
                                Aucun paquet ou matière première compté à la main pour le moment
                              </p>
                              <p className="text-[11px] text-slate-500 leading-relaxed">
                                Ajoutez ici vos conditionnements de réserve (ex :{' '}
                                <strong>Paquets de frites</strong>, poches à crêpes, sacs, cartons)
                                pour les compter à la main sans les afficher sur la caisse client.
                              </p>
                              <button
                                type="button"
                                onClick={() => handleOpenCreate('manual_supply')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Ajouter un paquet à compter à la main</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* ================================================================= */
        /* VUE BILLETTERIE : CATALOGUE ENTRÉES & ACTIVITÉS                   */
        /* ================================================================= */
        <section className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
          <div className="p-4 sm:px-5 bg-indigo-50/40 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                <Ticket className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Billets d’entrée &amp; Activités (hors Pass Saison)
                  </h3>
                  <span className="text-xs text-indigo-700 font-mono tabular-nums">
                    · {filtered.length} tarif{filtered.length > 1 ? 's' : ''}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Prestations et tickets imprimés sur l’imprimante Billetterie · Les tarifs de Pass Annuels / Saison se gèrent dans l’onglet « Pass Saison »
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
                <tr>
                  <th className="p-3">Photo</th>
                  <th className="p-3">Nom du billet / activité</th>
                  <th className="p-3">Catégorie</th>
                  <th className="p-3 text-center">Entrées Parc</th>
                  <th className="p-3 text-right">Prix TTC</th>
                  <th className="p-3 text-center">TVA</th>
                  <th className="p-3 text-center">État</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((product) => {
                  const category = categories.find((c) => c.id === product.categoryId);
                  const visitors = getEffectiveVisitorsPerUnit(product);

                  return (
                    <tr key={product.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-3">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover bg-slate-100 border border-slate-200"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </td>
                      <td className="p-3 min-w-[180px] sm:min-w-[220px] font-bold text-slate-900 break-words leading-snug">{product.name}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: category?.color || '#6366f1' }}
                          />
                          <span>{category?.name || product.categoryId}</span>
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {visitors > 0 ? (
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-indigo-700 text-[11px] tabular-nums whitespace-nowrap">
                            <Users className="w-3 h-3 shrink-0" />
                            <span>+{visitors} pers.</span>
                          </span>
                        ) : (
                          <span className="font-mono text-slate-400 text-[11px] whitespace-nowrap">
                            Activité (0)
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">
                        {product.price.toFixed(2).replace('.', ',')} €
                      </td>
                      <td className="p-3 font-mono text-center text-slate-500 tabular-nums">
                        {product.vatRate || defaultVatRate}%
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleAvailability(product.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                            product.isAvailable
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                          }`}
                        >
                          {product.isAvailable ? 'En vente' : 'Masqué'}
                        </button>
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(product)}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                            title="Modifier le tarif"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {renderDeleteControl(product)}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-xs text-slate-500">
                      Aucun tarif Billetterie ne correspond à cette recherche.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* MODAL : CRÉATION / ÉDITION PRODUIT, PORTION OU PAQUET RÉSERVE     */}
      {/* ================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto text-slate-900">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setPendingPortionToLinkId(null);
              }}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {editingProduct
                  ? 'Modifier la fiche Snack / Billetterie'
                  : formModule === 'snack' && formSnackStockMode === 'manual_supply'
                  ? 'Nouveau paquet / matière à compter à la main'
                  : formModule === 'snack' && formSnackStockMode === 'no_stock'
                  ? 'Nouvel article vendu sans décompte de stock'
                  : 'Créer un nouveau produit'}
              </h3>
              {pendingPortionToLinkId && (
                <p className="text-xs text-teal-700 font-medium mt-0.5">
                  Ce paquet sera automatiquement associé à votre portion en partie 02 (sans décompte auto en caisse).
                </p>
              )}
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {/* Module selection: Snack vs Billetterie (hidden if locked by section) */}
              {!fixedModule && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Espace *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormModule('snack');
                        const firstSnack = categories.find((c) => c.module === 'snack')?.id;
                        if (firstSnack) setFormCategory(firstSnack);
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        formModule === 'snack'
                          ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Utensils className="w-3.5 h-3.5" />
                      <span>Snack du Parc</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormModule('billetterie');
                        setFormIsFormula(false);
                        setFormIsBundle(false);
                        setFormIsSavory(false);
                        setFormOptionGroups([]);
                        const firstBillet = categories.find(
                          (c) => c.module === 'billetterie' && c.id !== 'abonnements'
                        )?.id;
                        if (firstBillet) setFormCategory(firstBillet);
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        formModule === 'billetterie'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Billetterie &amp; Activités</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 3-MODE SELECTOR FOR SNACK ITEMS */}
              {formModule === 'snack' && !formIsBundle && !formIsFormula && (
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
                  <label className="font-bold text-slate-800 block">
                    Dans quelle partie du Snack classer cette référence ? *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormSnackStockMode('auto');
                        setFormAvailable(true);
                        if (parseFloat(formPrice) === 0) setFormPrice('5.00');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        formSnackStockMode === 'auto'
                          ? 'bg-white border-amber-400 ring-1 ring-amber-400/50 shadow-2xs'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Boxes className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>1. Suivi stock auto</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Vendu en caisse + décompté 1 par 1 (boisson, burger…)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormSnackStockMode('no_stock');
                        setFormAvailable(true);
                        setFormAutoShopping(false);
                        if (parseFloat(formPrice) === 0) setFormPrice('3.80');
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        formSnackStockMode === 'no_stock'
                          ? 'bg-white border-orange-500 ring-1 ring-orange-500/50 shadow-2xs'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <ChefHat className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <span>2. Sans décompte</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Vendu en caisse sans décompter (ex : barquette de frites)
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormSnackStockMode('manual_supply');
                        setFormAvailable(false);
                        setFormAutoShopping(true);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        formSnackStockMode === 'manual_supply'
                          ? 'bg-white border-teal-500 ring-1 ring-teal-500/50 shadow-2xs'
                          : 'bg-white/70 border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Calculator className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>3. Paquet / Matière</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1 leading-snug">
                        Hors caisse · Compté à la main (ex : paquets de frites)
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Name & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">
                    {formModule === 'snack' && formSnackStockMode === 'manual_supply'
                      ? 'Nom du paquet / matière *'
                      : formModule === 'snack' && formSnackStockMode === 'no_stock'
                      ? 'Nom de la portion vendue *'
                      : 'Nom du produit *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder={
                      formModule === 'snack' && formSnackStockMode === 'manual_supply'
                        ? 'Ex: Paquets de frites 2,5 kg'
                        : formModule === 'snack' && formSnackStockMode === 'no_stock'
                        ? 'Ex: Barquette de frites'
                        : 'Ex: Burger Bacon Cheddar'
                    }
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Catégorie *</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    {categories
                      .filter(
                        (c) =>
                          c.module === formModule &&
                          !(formModule === 'billetterie' && c.id === 'abonnements')
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Price & VAT — hidden for 'manual_supply' reserve packs since they aren't sold to customers */}
              {!(formModule === 'snack' && formSnackStockMode === 'manual_supply') && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Prix de vente TTC (€) *</label>
                    <input
                      type="text"
                      required
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono font-bold px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-bold text-slate-700 block">Taux de TVA (%) *</label>
                    <select
                      value={formVat}
                      onChange={(e) => setFormVat(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-xl focus:outline-none focus:border-amber-400 font-mono font-bold cursor-pointer"
                    >
                      {vatRates.map((v) => (
                        <option key={v.id} value={v.rate}>
                          {v.rate}% {v.isDefault ? '(Défaut)' : ''} - {v.label.substring(0, 30)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* MODE-SPECIFIC DETAILS FOR SNACK                           */}
              {/* ========================================================= */}
              {formModule === 'snack' && (
                <>
                  {/* PARTIE 1 DETAILS: AUTO STOCK + FORMULAS */}
                  {formSnackStockMode === 'auto' && (
                    <>
                      {!formIsFormula && !formIsBundle && (
                        <div className="p-3 bg-amber-50/40 rounded-xl border border-amber-200/70">
                          {editingProduct && getSnackStockMode(editingProduct) === 'auto' ? (
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-700 block">
                                Stock unitaire actuel :
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  disabled
                                  value={`${formStock} unités`}
                                  className="w-full bg-slate-100 border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-slate-600 cursor-not-allowed tabular-nums"
                                />
                                <span
                                  className="p-2 bg-slate-200 text-slate-600 rounded-lg"
                                  title="Verrouillé"
                                >
                                  <Lock className="w-4 h-4" />
                                </span>
                              </div>
                              <p className="text-[10px] text-amber-800 font-medium">
                                Pour corriger ce stock réel, utilisez l’onglet{' '}
                                <strong>Inventaire</strong> ou saisissez un{' '}
                                <strong>Arrivage</strong>.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-700 block">
                                Stock unitaire initial :
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={formStock}
                                onChange={(e) => setFormStock(e.target.value)}
                                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400 tabular-nums"
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Formule pas à pas */}
                      <div className="p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <label className="font-bold text-amber-950 flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formIsFormula}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setFormIsFormula(checked);
                                if (checked) {
                                  setFormIsBundle(false);
                                  if (formFormulaSteps.length === 0) {
                                    handlePresetFormulaSteps();
                                  }
                                }
                              }}
                              className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                            />
                            <ListChecks className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Formule pas à pas (choix guidé étape par étape en caisse)</span>
                          </label>
                        </div>

                        {formIsFormula && (
                          <div className="space-y-3 pt-2 border-t border-amber-200/70">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[11px] text-amber-900">
                                À chaque étape, le vendeur choisit 1 produit (les articles suivis auto seront décomptés, les portions sans décompte comme la barquette de frites ne seront pas décomptées).
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={handlePresetFormulaSteps}
                                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                >
                                  Modèle 3 étapes (Plat + Frites + Boisson)
                                </button>
                                <button
                                  type="button"
                                  onClick={handleAddEmptyFormulaStep}
                                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Étape</span>
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              {formFormulaSteps.map((step, sIdx) => {
                                const candidateProducts = products.filter(
                                  (p) =>
                                    p.module === 'snack' &&
                                    !p.isFormula &&
                                    !p.isBundle &&
                                    !isManualSupplySnackProduct(p) &&
                                    p.id !== editingProduct?.id
                                );
                                return (
                                  <div
                                    key={step.id}
                                    className="p-3 bg-white rounded-xl border border-amber-200 space-y-2"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 flex-1">
                                        <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-mono font-black text-[10px] shrink-0">
                                          ÉTAPE {sIdx + 1}
                                        </span>
                                        <input
                                          type="text"
                                          value={step.title}
                                          onChange={(e) =>
                                            handleUpdateFormulaStepTitle(sIdx, e.target.value)
                                          }
                                          placeholder="Titre (ex: Choix du plat, Accompagnement...)"
                                          className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:border-amber-400"
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteFormulaStep(sIdx)}
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                                        title="Supprimer cette étape"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="space-y-1">
                                      <span className="block text-[11px] font-semibold text-slate-600">
                                        1. Cliquez sur les produits proposés à cette étape :
                                      </span>
                                      <div className="max-h-48 overflow-y-auto flex flex-wrap gap-1.5 pt-0.5">
                                        {candidateProducts.map((cand) => {
                                          const selected = step.productIds.includes(cand.id);
                                          const candSupp = Number(
                                            step.productSupplements?.[cand.id] || 0
                                          );
                                          return (
                                            <button
                                              key={cand.id}
                                              type="button"
                                              onClick={() =>
                                                handleToggleFormulaStepProduct(sIdx, cand.id)
                                              }
                                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 text-left leading-snug ${
                                                selected
                                                  ? 'bg-slate-900 text-white border-slate-900'
                                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                              }`}
                                            >
                                              <span className="break-words">{cand.name}</span>
                                              {selected && candSupp > 0 && (
                                                <span className="font-mono text-[10px] text-amber-300 tabular-nums shrink-0">
                                                  +{candSupp.toFixed(2).replace('.', ',')}€
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {step.productIds.length > 0 && (
                                      <div className="pt-2 border-t border-slate-100 space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                          <span className="font-semibold text-slate-700">
                                            2. Supplément éventuel par produit sur cette étape :
                                          </span>
                                          <span className="text-slate-400">
                                            0 € = inclus dans le prix de la formule
                                          </span>
                                        </div>

                                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/70 overflow-hidden">
                                          {step.productIds.map((prodId) => {
                                            const prodObj = products.find((p) => p.id === prodId);
                                            if (!prodObj) return null;
                                            const draftKey = `${step.id}::${prodId}`;
                                            const currentSupp = Number(
                                              step.productSupplements?.[prodId] || 0
                                            );
                                            const inputVal =
                                              formulaSupplementDrafts[draftKey] !== undefined
                                                ? formulaSupplementDrafts[draftKey]
                                                : currentSupp > 0
                                                ? currentSupp.toString()
                                                : '';

                                            return (
                                              <div
                                                key={prodId}
                                                className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                              >
                                                <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 sm:flex-1">
                                                  <span className="font-bold text-slate-900 leading-snug break-words">
                                                    {prodObj.name}
                                                  </span>
                                                  <span className="text-[10px] text-slate-400 font-mono tabular-nums whitespace-nowrap">
                                                    (carte {prodObj.price.toFixed(2).replace('.', ',')}€)
                                                  </span>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0 flex-wrap">
                                                  {[0, 0.5, 1, 1.5, 2].map((preset) => {
                                                    const isActive =
                                                      Math.abs(currentSupp - preset) < 0.005;
                                                    return (
                                                      <button
                                                        key={preset}
                                                        type="button"
                                                        onClick={() => {
                                                          setFormulaSupplementDrafts((prev) => {
                                                            const next = { ...prev };
                                                            delete next[draftKey];
                                                            return next;
                                                          });
                                                          handleSetFormulaStepProductSupplement(
                                                            sIdx,
                                                            prodId,
                                                            preset
                                                          );
                                                        }}
                                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold transition-colors cursor-pointer tabular-nums border ${
                                                          isActive
                                                            ? preset === 0
                                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                                              : 'bg-amber-400 text-slate-950 border-amber-500'
                                                            : 'bg-white hover:bg-slate-100 text-slate-600 border-slate-200'
                                                        }`}
                                                      >
                                                        {preset === 0
                                                          ? 'Inclus'
                                                          : `+${preset
                                                              .toFixed(preset % 1 === 0 ? 0 : 2)
                                                              .replace('.', ',')}€`}
                                                      </button>
                                                    );
                                                  })}

                                                  <div className="flex items-center bg-white border border-slate-300 focus-within:border-amber-500 rounded-lg px-2 py-0.5">
                                                    <span className="text-[11px] font-mono font-bold text-amber-700 mr-1">
                                                      +
                                                    </span>
                                                    <input
                                                      type="text"
                                                      inputMode="decimal"
                                                      value={inputVal}
                                                      onChange={(e) => {
                                                        const raw = e.target.value;
                                                        setFormulaSupplementDrafts((prev) => ({
                                                          ...prev,
                                                          [draftKey]: raw,
                                                        }));
                                                        const parsed = parseFloat(
                                                          raw.replace(',', '.')
                                                        );
                                                        handleSetFormulaStepProductSupplement(
                                                          sIdx,
                                                          prodId,
                                                          Number.isFinite(parsed) && parsed > 0
                                                            ? parsed
                                                            : 0
                                                        );
                                                      }}
                                                      onBlur={() => {
                                                        setFormulaSupplementDrafts((prev) => {
                                                          const next = { ...prev };
                                                          delete next[draftKey];
                                                          return next;
                                                        });
                                                      }}
                                                      placeholder="0,00"
                                                      aria-label={`Supplément en euros pour ${prodObj.name}`}
                                                      className="w-12 text-right font-mono font-bold text-[11px] text-slate-900 bg-transparent focus:outline-none tabular-nums"
                                                    />
                                                    <span className="text-[11px] font-mono text-slate-500 ml-1">
                                                      €
                                                    </span>
                                                  </div>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Formule fixe (bundle) */}
                      {!formIsFormula && (
                        <div className="p-3.5 bg-indigo-50/60 rounded-2xl border border-indigo-200/80 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className="font-bold text-indigo-950 flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={formIsBundle}
                                onChange={(e) => setFormIsBundle(e.target.checked)}
                                className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
                              />
                              <span>Formule fixe (décompte automatique d’articles fixes)</span>
                            </label>
                          </div>

                          {formIsBundle && (
                            <div className="space-y-2 pt-1 border-t border-indigo-200/60">
                              <div className="flex items-center gap-2">
                                <select
                                  value={selectedComponentProduct}
                                  onChange={(e) => setSelectedComponentProduct(e.target.value)}
                                  className="flex-1 bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-indigo-400"
                                >
                                  <option value="">-- Choisir un article --</option>
                                  {products
                                    .filter(
                                      (p) =>
                                        p.module === 'snack' &&
                                        !p.isBundle &&
                                        !p.isFormula &&
                                        !isManualSupplySnackProduct(p) &&
                                        p.id !== editingProduct?.id
                                    )
                                    .map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}{' '}
                                        {p.trackStock
                                          ? `(Stock: ${p.stock ?? 0})`
                                          : '(Sans décompte)'}
                                      </option>
                                    ))}
                                </select>

                                <div className="flex items-center gap-1">
                                  <span className="text-[11px] text-slate-500 font-medium">Qté :</span>
                                  <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={componentQuantity}
                                    onChange={(e) =>
                                      setComponentQuantity(
                                        Math.max(1, parseInt(e.target.value, 10) || 1)
                                      )
                                    }
                                    className="w-14 bg-white border border-indigo-200 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-center tabular-nums"
                                  />
                                </div>

                                <button
                                  type="button"
                                  onClick={handleAddBundleComponent}
                                  disabled={!selectedComponentProduct}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold rounded-lg text-xs cursor-pointer"
                                >
                                  Ajouter
                                </button>
                              </div>

                              {formBundleComponents.length > 0 && (
                                <div className="space-y-1 pt-1">
                                  {formBundleComponents.map((comp, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between p-1.5 bg-white rounded-lg border border-indigo-200 text-xs"
                                    >
                                      <span className="font-bold text-slate-800">
                                        {comp.quantity}x {comp.productName || comp.productId}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveBundleComponent(idx)}
                                        className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {/* PARTIE 2 DETAILS: NO_STOCK POS PORTION (ex: Barquette de frites) */}
                  {formSnackStockMode === 'no_stock' && (
                    <div className="p-3.5 bg-orange-50/60 rounded-2xl border border-orange-200/80 space-y-2.5">
                      <div className="flex items-start gap-2">
                        <ChefHat className="w-4 h-4 text-orange-600 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-900">
                            Vendu en caisse sans décompter de stock unitaire
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Idéal pour une <strong>barquette de frites</strong>, crêpe, gaufre ou boisson préparée : chaque vente encaisse le montant sans décompter de stock article par article.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-orange-200/60">
                        <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>
                            Paquet / matière associée en réserve (facultatif, repère visuel uniquement)
                          </span>
                        </label>
                        <select
                          value={formLinkedSupplyId}
                          onChange={(e) => setFormLinkedSupplyId(e.target.value)}
                          className="w-full bg-white border border-orange-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-orange-400 cursor-pointer"
                        >
                          <option value="">
                            -- Aucun paquet rattaché (ou je le créerai ensuite en partie 03) --
                          </option>
                          {manualSupplyCatalog.map((mp) => (
                            <option key={mp.id} value={mp.id}>
                              {mp.name} ({mp.manualCount ?? 0} {getManualSupplyUnit(mp)} comptés à la
                              main)
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* PARTIE 3 DETAILS: MANUAL SUPPLY PACKS (ex: Paquets de frites) */}
                  {formSnackStockMode === 'manual_supply' && (
                    <div className="p-3.5 bg-teal-50/60 rounded-2xl border border-teal-200/90 space-y-3">
                      <div className="flex items-start gap-2">
                        <Calculator className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold text-slate-900">
                            Conditionnement / matière compté à la main (hors caisse)
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Cet élément n’apparaîtra pas sur l’écran de vente client. Vous le comptez à la main dans la partie 03 ou dans l’onglet Inventaire.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-teal-200/60">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700 block">
                            Quantité actuelle comptée à la main :
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={formManualCount}
                            onChange={(e) => setFormManualCount(e.target.value)}
                            className="w-full bg-white border border-teal-300 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 focus:outline-none focus:border-teal-600 tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-700 block">
                            Unité de comptage :
                          </label>
                          <input
                            type="text"
                            value={formManualUnit}
                            onChange={(e) => setFormManualUnit(e.target.value)}
                            placeholder="paquets, sacs, cartons..."
                            className="w-full bg-white border border-teal-300 rounded-xl px-3 py-2 font-semibold text-slate-900 focus:outline-none focus:border-teal-600"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {MANUAL_SUPPLY_UNIT_PRESETS.map((presetUnit) => (
                          <button
                            key={presetUnit}
                            type="button"
                            onClick={() => setFormManualUnit(presetUnit)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              formManualUnit === presetUnit
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-teal-50'
                            }`}
                          >
                            {presetUnit}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Savory KDS flag (for POS items only: 'auto' and 'no_stock') */}
                  {formSnackStockMode !== 'manual_supply' && (
                    <div className="flex items-center justify-between p-2.5 bg-amber-50/70 rounded-xl border border-amber-200/60">
                      <div className="flex items-center gap-2">
                        <Flame className="w-4 h-4 text-orange-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900 block">
                            Plat Salé / Préparé chaud
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Envoyé en direct sur l’écran cuisine &amp; imprimante cuisine
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={formIsSavory}
                        onChange={(e) => setFormIsSavory(e.target.checked)}
                        className="rounded text-amber-500 focus:ring-0 cursor-pointer w-4 h-4"
                      />
                    </div>
                  )}

                  {/* Auto-shopping surveillance (for physical 'auto' and 'manual_supply' items) */}
                  {formSnackStockMode !== 'no_stock' && !formIsFormula && !formIsBundle && (
                    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <div className="flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4 text-amber-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900 block">
                            Suivi dans la liste de courses fournisseur
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Permet de cocher directement cet article / paquet pour la prochaine commande
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={formAutoShopping}
                        onChange={(e) => setFormAutoShopping(e.target.checked)}
                        className="rounded text-amber-500 focus:ring-0 cursor-pointer w-4 h-4"
                      />
                    </div>
                  )}
                </>
              )}

              {/* BILLETTERIE SPECIFIC: VISITORS COUNTED IN PARK */}
              {formModule === 'billetterie' && (
                <div className="p-3.5 bg-indigo-50/60 rounded-2xl border border-indigo-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-bold text-indigo-950 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-600" />
                      <span>Personnes comptées dans le parc par billet vendu</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={formVisitorsPerUnit}
                      onChange={(e) => setFormVisitorsPerUnit(e.target.value)}
                      className="w-20 bg-white border border-indigo-300 rounded-lg px-2.5 py-1.5 text-center font-mono font-bold text-indigo-950 focus:outline-none focus:border-indigo-500 tabular-nums"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-indigo-800">
                      Ex: 1 pour entrée individuelle, 4 pour Pass Famille, 0 pour pédalo/manège
                    </span>
                    <div className="flex items-center gap-1">
                      {[0, 1, 2, 4].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFormVisitorsPerUnit(val.toString())}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                            formVisitorsPerUnit === val.toString()
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                          }`}
                        >
                          {val === 0 ? '0 (Activité)' : `+${val}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Option groups selector strictly for POS Snack products */}
              {formModule === 'snack' &&
                formSnackStockMode !== 'manual_supply' &&
                optionGroups.filter((g) => (g.module || 'snack') === 'snack').length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <Sliders className="w-3.5 h-3.5 text-slate-600" />
                      <span>Options &amp; Suppléments proposés en caisse</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {optionGroups
                        .filter((g) => (g.module || 'snack') === 'snack')
                        .map((group) => {
                          const isSelected = formOptionGroups.includes(group.id);
                          return (
                            <button
                              key={group.id}
                              type="button"
                              onClick={() => handleToggleOptionGroup(group.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {group.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

              {/* Image Picker (only needed for POS-sold items) */}
              {!(formModule === 'snack' && formSnackStockMode === 'manual_supply') && (
                <div className="space-y-2">
                  <label className="font-bold text-slate-700 block">Illustration photo</label>

                  <div className="flex items-center gap-3">
                    {formImageUrl ? (
                      <img
                        src={formImageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}

                    <div className="flex-1 space-y-1">
                      <input
                        type="url"
                        value={formImageUrl}
                        onChange={(e) => setFormImageUrl(e.target.value)}
                        placeholder="URL de l'image..."
                        className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-1.5 rounded-lg text-xs focus:outline-none focus:border-amber-400"
                      />
                      <label className="inline-block text-[10px] text-amber-700 font-bold hover:underline cursor-pointer">
                        <span>Ou importer une photo depuis votre appareil</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImageFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-400 block font-medium">
                      Photos prêtes à l’emploi :
                    </span>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {PRESET_PRODUCT_IMAGES.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setFormImageUrl(preset.url);
                            if (preset.isSavory && formModule === 'snack') setFormIsSavory(true);
                          }}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[10px] text-slate-700 whitespace-nowrap cursor-pointer shrink-0 font-medium"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Form buttons */}
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setPendingPortionToLinkId(null);
                  }}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2.5 font-bold text-xs rounded-xl transition-colors cursor-pointer shadow-xs ${
                    formModule === 'snack' && formSnackStockMode === 'manual_supply'
                      ? 'bg-teal-600 hover:bg-teal-500 text-white'
                      : formModule === 'snack' && formSnackStockMode === 'no_stock'
                      ? 'bg-orange-600 hover:bg-orange-500 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  }`}
                >
                  {editingProduct
                    ? 'Enregistrer les modifications'
                    : formModule === 'snack' && formSnackStockMode === 'manual_supply'
                    ? 'Ajouter ce paquet / matière'
                    : formModule === 'snack' && formSnackStockMode === 'no_stock'
                    ? 'Créer cet article sans décompte'
                    : 'Créer le produit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
