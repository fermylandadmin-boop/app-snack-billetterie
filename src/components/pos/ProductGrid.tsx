import React, { useState, useEffect, useMemo } from 'react';
import { Product, Category, ProductOptionGroup, ProductModule, OrderItem } from '../../types';
import { isManualSupplySnackProduct } from '../../utils/snackStockUtils';
import { Search, Plus, Minus, Sliders, X, Utensils, Layers, IdCard } from 'lucide-react';

interface ProductGridProps {
  products: Product[];
  categories: Category[];
  optionGroups: ProductOptionGroup[];
  activeModule: ProductModule;
  onChangeModule: (module: ProductModule) => void;
  onAddProduct: (product: Product) => void;
  onDecrementProduct?: (product: Product) => void;
  onRequestOptions: (product: Product) => void;
  onRequestFormula?: (product: Product) => void;
  onOpenCreateSeasonPass?: () => void;
  cartItems?: OrderItem[];
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  categories,
  activeModule,
  onAddProduct,
  onDecrementProduct,
  onRequestOptions,
  onRequestFormula,
  onOpenCreateSeasonPass,
  cartItems = [],
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Reset category filter automatically when switching register in PosHeader
  useEffect(() => {
    setActiveCategoryId('all');
  }, [activeModule]);

  // Map of productId -> total quantity currently in the active cart (excluding scanned Billetweb barcodes)
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cartItems) {
      if (item.billetwebBarcode || item.billetwebAttendeeId) continue;
      map.set(item.product.id, (map.get(item.product.id) || 0) + item.quantity);
    }
    return map;
  }, [cartItems]);

  // Set of hidden category IDs so hidden categories & their products stay off the POS screen
  const hiddenCategoryIds = useMemo(() => {
    const set = new Set<string>();
    for (const cat of categories) {
      if (cat.isHidden) {
        set.add(cat.id);
      }
    }
    return set;
  }, [categories]);

  // 1. Filter by active module (Snack or Billetterie), exclude hidden categories and dedicated Season Pass tariffs ('abonnements')
  const moduleCategories = useMemo(
    () =>
      categories
        .filter(
          (c) =>
            c.module === activeModule &&
            !c.isHidden &&
            !(activeModule === 'billetterie' && c.id === 'abonnements')
        )
        .sort((a, b) => a.order - b.order),
    [categories, activeModule]
  );

  useEffect(() => {
    if (
      activeCategoryId !== 'all' &&
      (hiddenCategoryIds.has(activeCategoryId) ||
        (activeModule === 'billetterie' && activeCategoryId === 'abonnements'))
    ) {
      setActiveCategoryId('all');
    }
  }, [activeCategoryId, hiddenCategoryIds, activeModule]);

  const moduleProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          p.module === activeModule &&
          p.isAvailable &&
          !isManualSupplySnackProduct(p) &&
          !hiddenCategoryIds.has(p.categoryId) &&
          !(activeModule === 'billetterie' && p.categoryId === 'abonnements')
      ),
    [products, activeModule, hiddenCategoryIds]
  );

  // 2. Filter by category & search
  const filteredProducts = moduleProducts.filter((product) => {
    const matchesCategory = activeCategoryId === 'all' || product.categoryId === activeCategoryId;
    const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleProductClick = (product: Product) => {
    if (product.trackStock && (product.stock === undefined || product.stock <= 0)) {
      return;
    }

    const isGuidedFormula = Boolean(
      product.module !== 'billetterie' &&
        product.isFormula &&
        product.formulaSteps &&
        product.formulaSteps.length > 0
    );
    if (isGuidedFormula && onRequestFormula) {
      onRequestFormula(product);
      return;
    }

    const hasOptions =
      product.module !== 'billetterie' &&
      product.optionGroupIds &&
      product.optionGroupIds.length > 0;
    if (hasOptions) {
      onRequestOptions(product);
    } else {
      onAddProduct(product);
    }
  };

  const hasItemsInCart = cartItems.length > 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 px-2.5 pt-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5">
      {/* Search & Category Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
        <div className="relative flex-1 sm:max-w-xs lg:max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeModule === 'snack'
                ? 'Rechercher snack (burger, crêpe...)'
                : 'Rechercher billet, activité...'
            }
            className="w-full min-h-[40px] bg-white border border-slate-200 text-sm sm:text-xs text-slate-900 pl-9 pr-8 py-2 rounded-xl focus:outline-none focus:border-amber-400 placeholder-slate-400 shadow-2xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              aria-label="Effacer la recherche"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Dedicated Billetterie CTA: Créer un Pass Saison */}
        {activeModule === 'billetterie' && onOpenCreateSeasonPass && (
          <button
            type="button"
            onClick={onOpenCreateSeasonPass}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer shrink-0 whitespace-nowrap"
          >
            <IdCard className="w-4 h-4 shrink-0" />
            <span>Créer un Pass Saison</span>
          </button>
        )}

        {/* Dynamic Category Tabs (edge-to-edge swipeable on mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-2.5 px-2.5 sm:mx-0 sm:px-0 py-0.5 flex-1">
          <button
            type="button"
            onClick={() => setActiveCategoryId('all')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
              activeCategoryId === 'all'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Tous ({moduleProducts.length})
          </button>

          {moduleCategories.map((cat) => {
            const countInCat = moduleProducts.filter((p) => p.categoryId === cat.id).length;
            const isActive = activeCategoryId === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryId(cat.id)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span>{cat.name}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    isActive ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {countInCat}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Grid of Product Buttons */}
      <div
        className={`flex-1 overflow-y-auto pr-0.5 ${
          hasItemsInCart ? 'pb-20 lg:pb-3' : 'pb-4 lg:pb-3'
        }`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {filteredProducts.map((product) => {
            const cat = categories.find((c) => c.id === product.categoryId);
            const isGuidedFormula = Boolean(
              product.module !== 'billetterie' &&
                product.isFormula &&
                product.formulaSteps &&
                product.formulaSteps.length > 0
            );
            const hasOptions = Boolean(
              product.module !== 'billetterie' &&
                product.optionGroupIds &&
                product.optionGroupIds.length > 0
            );
            const isOutOfStock =
              product.trackStock && (product.stock === undefined || product.stock <= 0);
            const isLowStock =
              product.trackStock &&
              product.stock !== undefined &&
              product.stock > 0 &&
              product.stock <= 5;
            const inCartQty = cartQtyMap.get(product.id) || 0;

            return (
              <div
                key={product.id}
                role="button"
                tabIndex={isOutOfStock ? -1 : 0}
                aria-disabled={isOutOfStock}
                onClick={() => {
                  if (!isOutOfStock) handleProductClick(product);
                }}
                onKeyDown={(e) => {
                  if (!isOutOfStock && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleProductClick(product);
                  }
                }}
                className={`p-2.5 sm:p-3 bg-white hover:bg-slate-50 border rounded-2xl flex flex-col justify-between text-left transition-transform duration-100 group relative overflow-hidden shadow-2xs ${
                  isOutOfStock
                    ? 'opacity-45 cursor-not-allowed border-slate-200 bg-slate-100'
                    : inCartQty > 0
                    ? activeModule === 'billetterie'
                      ? 'cursor-pointer border-indigo-400 ring-1 ring-indigo-400/50'
                      : 'cursor-pointer border-amber-400 ring-1 ring-amber-400/60'
                    : isLowStock
                    ? 'cursor-pointer border-amber-300 hover:border-amber-400'
                    : 'cursor-pointer border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Category top hairline */}
                <div
                  className="absolute top-0 left-0 right-0 h-1"
                  style={{
                    backgroundColor:
                      cat?.color || (activeModule === 'billetterie' ? '#6366f1' : '#f59e0b'),
                  }}
                />

                {/* In-Cart Quantity Badge (Instant feedback on mobile!) */}
                {inCartQty > 0 && (
                  <span
                    className={`absolute top-2.5 right-2.5 z-10 min-w-[24px] h-6 px-1.5 rounded-lg text-[11px] font-mono font-black flex items-center justify-center shadow-xs tabular-nums ${
                      activeModule === 'billetterie'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {inCartQty}x
                  </span>
                )}

                {/* Optional Product Image */}
                {product.imageUrl && (
                  <div className="w-full h-20 sm:h-28 rounded-xl overflow-hidden bg-slate-100 mb-2 relative shrink-0">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      loading="lazy"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    {product.isSavory && (
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2 py-1 flex items-center gap-1 text-[10px] font-semibold text-amber-200">
                        <Utensils className="w-2.5 h-2.5 shrink-0" />
                        <span>Salé</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1 pt-0.5">
                  {/* Clean Unboxed Metadata Line (shown only when relevant metadata exists) */}
                  {((!product.imageUrl && product.isSavory) ||
                    product.trackStock ||
                    (isGuidedFormula && !isOutOfStock) ||
                    (hasOptions && !isOutOfStock)) && (
                    <div className="flex items-center gap-1 text-[10px] text-slate-400 truncate pr-6">
                      {!product.imageUrl && product.isSavory && (
                        <span className="text-amber-700 font-semibold shrink-0">Salé</span>
                      )}

                      {product.trackStock && (
                        <>
                          {!product.imageUrl && product.isSavory && <span aria-hidden="true">·</span>}
                          <span
                            className={`font-mono tabular-nums shrink-0 ${
                              isOutOfStock
                                ? 'text-rose-600 font-bold'
                                : isLowStock
                                ? 'text-amber-700 font-bold'
                                : 'text-slate-500'
                            }`}
                          >
                            {isOutOfStock ? 'Rupture' : `Stock ${product.stock}`}
                          </span>
                        </>
                      )}

                      {isGuidedFormula && !isOutOfStock ? (
                        <>
                          {((!product.imageUrl && product.isSavory) || product.trackStock) && (
                            <span aria-hidden="true">·</span>
                          )}
                          <span className="inline-flex items-center gap-0.5 text-amber-700 font-semibold shrink-0">
                            <Layers className="w-2.5 h-2.5" />
                            <span>{product.formulaSteps!.length} étapes</span>
                          </span>
                        </>
                      ) : (
                        hasOptions &&
                        !isOutOfStock && (
                          <>
                            {((!product.imageUrl && product.isSavory) || product.trackStock) && (
                              <span aria-hidden="true">·</span>
                            )}
                            <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium shrink-0">
                              <Sliders className="w-2.5 h-2.5" />
                              <span>Options</span>
                            </span>
                          </>
                        )
                      )}
                    </div>
                  )}

                  <div
                    className={`text-xs sm:text-sm font-bold text-slate-900 leading-snug break-words ${
                      !product.imageUrl && inCartQty > 0 ? 'pr-7' : ''
                    }`}
                  >
                    {product.name}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-1.5 mt-auto">
                  <span className="text-xs sm:text-base font-extrabold text-slate-900 font-mono tabular-nums whitespace-nowrap">
                    {product.price.toFixed(2).replace('.', ',')} €
                  </span>

                  <div
                    className="inline-flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={inCartQty <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDecrementProduct?.(product);
                      }}
                      aria-label={`Retirer 1 ${product.name}`}
                      title={
                        inCartQty > 0
                          ? `Retirer 1 ${product.name} du panier`
                          : 'Cet article n’est pas dans le panier'
                      }
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                        inCartQty > 0
                          ? 'bg-rose-50 hover:bg-rose-500 text-rose-700 hover:text-white border border-rose-200 cursor-pointer active:scale-95'
                          : 'bg-slate-100 text-slate-300 cursor-not-allowed'
                      }`}
                    >
                      <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>

                    {inCartQty > 0 && (
                      <span className="min-w-[18px] text-center text-xs font-mono font-black text-slate-900 tabular-nums">
                        {inCartQty}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isOutOfStock) handleProductClick(product);
                      }}
                      aria-label={`Ajouter 1 ${product.name}`}
                      title={`Ajouter 1 ${product.name} au panier`}
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                        isOutOfStock
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : activeModule === 'billetterie'
                          ? 'bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-700 border border-indigo-200/70 cursor-pointer active:scale-95'
                          : 'bg-amber-100/80 hover:bg-amber-400 hover:text-slate-950 text-amber-900 border border-amber-300/60 cursor-pointer active:scale-95'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredProducts.length === 0 && (
          <div className="py-16 text-center space-y-2 px-4">
            <p className="text-xs text-slate-500">
              Aucun produit actif ne correspond à cette recherche dans cet espace.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategoryId('all');
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-amber-700 font-bold hover:bg-amber-50 cursor-pointer"
            >
              Afficher tous les articles
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
