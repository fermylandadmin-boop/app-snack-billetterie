import React, { useState } from 'react';
import { Product, ProductOptionGroup, SelectedOption } from '../../types';
import { getVisibleSelectedOptions } from '../../utils/printUtils';
import { X, Plus, Check } from 'lucide-react';

interface ProductOptionsModalProps {
  product: Product;
  optionGroups: ProductOptionGroup[];
  isOpen: boolean;
  initialSelectedOptions?: SelectedOption[];
  initialNotes?: string;
  isEditing?: boolean;
  onClose: () => void;
  onConfirm: (product: Product, selectedOptions: SelectedOption[], notes?: string) => void;
}

export const ProductOptionsModal: React.FC<ProductOptionsModalProps> = ({
  product,
  optionGroups,
  isOpen,
  initialSelectedOptions,
  initialNotes,
  isEditing = false,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  const relevantGroups = optionGroups.filter((g) => product.optionGroupIds?.includes(g.id));

  const [notes, setNotes] = useState(initialNotes || '');

  // Never auto-select options or supplements by default
  const [selectedMap, setSelectedMap] = useState<{ [groupId: string]: string[] }>(() => {
    const initial: { [groupId: string]: string[] } = {};
    relevantGroups.forEach((g) => {
      initial[g.id] = [];
    });

    if (initialSelectedOptions && initialSelectedOptions.length > 0) {
      initialSelectedOptions.forEach((opt) => {
        if (!initial[opt.groupId]) initial[opt.groupId] = [];
        initial[opt.groupId].push(opt.optionId);
      });
    }
    return initial;
  });

  const handleToggleOption = (group: ProductOptionGroup, optionId: string) => {
    setSelectedMap((prev) => {
      const current = prev[group.id] || [];
      if (group.type === 'single') {
        if (current.includes(optionId)) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [optionId] };
      } else {
        if (current.includes(optionId)) {
          return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
        } else {
          return { ...prev, [group.id]: [...current, optionId] };
        }
      }
    });
  };

  let extraPrice = 0;
  const rawSelectedOptions: SelectedOption[] = [];

  relevantGroups.forEach((group) => {
    const selectedIds = selectedMap[group.id] || [];
    selectedIds.forEach((optId) => {
      const opt = group.options.find((o) => o.id === optId);
      if (opt) {
        extraPrice += opt.extraPrice;
        rawSelectedOptions.push({
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionName: opt.name,
          extraPrice: opt.extraPrice,
        });
      }
    });
  });

  const flatSelectedOptions = getVisibleSelectedOptions(rawSelectedOptions);
  const finalUnitPrice = product.price + extraPrice;

  const handleValidate = () => {
    onConfirm(
      product,
      flatSelectedOptions.length > 0 ? flatSelectedOptions : [],
      notes.trim() || undefined
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-4 pb-5 sm:p-6 space-y-4 shadow-2xl relative max-h-[92dvh] flex flex-col text-slate-900 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <span className="text-[11px] font-bold text-amber-700 block">
              {isEditing ? "Modifier l'article" : 'Options & Suppléments (Facultatif)'}
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug break-words">
              {product.name}
            </h3>
            <p className="text-xs text-slate-500">
              Base :{' '}
              <span className="font-mono text-slate-800 font-bold tabular-nums">
                {product.price.toFixed(2).replace('.', ',')} €
              </span>
              <span className="text-slate-400"> · Seuls les choix cochés sont ajoutés</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0 -mr-1"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Options Body */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5">
          {relevantGroups.map((group) => {
            const currentSelected = selectedMap[group.id] || [];

            return (
              <div key={group.id} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">{group.name}</span>
                  <div className="flex items-center gap-2">
                    {currentSelected.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedMap((prev) => ({ ...prev, [group.id]: [] }))}
                        className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 underline cursor-pointer"
                      >
                        Décocher
                      </button>
                    )}
                    <span className="text-[10px] text-slate-400 font-mono">
                      {group.type === 'single' ? '0 ou 1 choix' : '0 ou plusieurs'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {group.options.map((option) => {
                    const isSelected = currentSelected.includes(option.id);

                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleToggleOption(group, option.id)}
                        className={`min-h-[44px] p-2.5 rounded-xl border text-left text-xs transition-colors flex items-center justify-between gap-1.5 cursor-pointer active:scale-[0.98] ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950 border-amber-400 font-bold shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="leading-snug break-words">{option.name}</span>
                        {option.extraPrice > 0 ? (
                          <span
                            className={`text-[11px] font-mono tabular-nums shrink-0 ${
                              isSelected
                                ? 'text-slate-950 font-bold'
                                : 'text-amber-700 font-semibold'
                            }`}
                          >
                            +{option.extraPrice.toFixed(2).replace('.', ',')}€
                          </span>
                        ) : (
                          isSelected && <Check className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Remarque spéciale / Consigne Cuisine */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 block">
              Consigne spéciale ou allergie (cuisine) :
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Sans oignons, bien cuit, sauce à part..."
              className="w-full min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm sm:text-xs text-slate-900 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <div className="text-[11px] text-slate-500 font-medium">Prix unitaire :</div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono tabular-nums">
              {finalUnitPrice.toFixed(2).replace('.', ',')} €
            </div>
          </div>

          <button
            type="button"
            onClick={handleValidate}
            className="min-h-[46px] px-5 py-2.5 text-xs font-extrabold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            {isEditing ? <Check className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
            <span>
              {isEditing
                ? 'Valider'
                : flatSelectedOptions.length > 0
                ? `Ajouter (${flatSelectedOptions.length} opt.)`
                : 'Ajouter au panier'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
