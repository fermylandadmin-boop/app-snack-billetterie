import React, { useState, useEffect, useMemo } from 'react';
import {
  FormulaStep,
  Product,
  ProductOptionGroup,
  SelectedOption,
  SelectedFormulaChoice,
} from '../../types';
import { isManualSupplySnackProduct } from '../../utils/snackStockUtils';
import { getFormulaStepProductExtra } from '../../utils/orderRevenue';
import {
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  MessageSquare,
  Utensils,
  Sliders,
} from 'lucide-react';

interface FormulaWizardModalProps {
  product: Product | null;
  allProducts: Product[];
  optionGroups: ProductOptionGroup[];
  initialSelections?: SelectedFormulaChoice[];
  initialOptions?: SelectedOption[];
  initialNotes?: string;
  submitLabel?: string;
  onClose: () => void;
  onConfirm: (
    product: Product,
    formulaSelections: SelectedFormulaChoice[],
    selectedOptions: SelectedOption[],
    notes: string
  ) => void;
}

export const FormulaWizardModal: React.FC<FormulaWizardModalProps> = ({
  product,
  allProducts,
  optionGroups,
  initialSelections,
  initialOptions,
  initialNotes,
  submitLabel,
  onClose,
  onConfirm,
}) => {
  const [stepChoices, setStepChoices] = useState<Record<string, Product>>({});
  const [currentScreen, setCurrentScreen] = useState<number>(0);
  const [selectedOptions, setSelectedOptions] = useState<SelectedOption[]>([]);
  const [notes, setNotes] = useState<string>('');

  const validSteps = useMemo(() => {
    if (!product?.formulaSteps) return [];
    return product.formulaSteps.filter((s) => s.productIds && s.productIds.length > 0);
  }, [product]);

  // Initialize choices when opening for new or edited item
  useEffect(() => {
    if (!product) return;

    const initialMap: Record<string, Product> = {};
    if (initialSelections && initialSelections.length > 0) {
      for (const sel of initialSelections) {
        const matched = allProducts.find((p) => p.id === sel.productId);
        if (matched) {
          initialMap[sel.stepId] = matched;
        }
      }
    } else {
      // Auto-preselect if a step only has 1 available item (e.g. Accompagnement -> Frites)
      for (const step of validSteps) {
        const availableCandidates = step.productIds
          .map((id) => allProducts.find((p) => p.id === id))
          .filter(
            (p): p is Product =>
              Boolean(p) &&
              p!.isAvailable &&
              !isManualSupplySnackProduct(p!) &&
              (!p!.trackStock || (p!.stock !== undefined && p!.stock > 0))
          );
        if (availableCandidates.length === 1) {
          initialMap[step.id] = availableCandidates[0];
        }
      }
    }

    setStepChoices(initialMap);
    setSelectedOptions(initialOptions ? [...initialOptions] : []);
    setNotes(initialNotes || '');

    // Start on the first step without a pre-selected choice, or step 0
    if (initialSelections && initialSelections.length > 0) {
      setCurrentScreen(validSteps.length);
    } else {
      const firstUnfilledIdx = validSteps.findIndex((s) => !initialMap[s.id]);
      setCurrentScreen(firstUnfilledIdx >= 0 ? firstUnfilledIdx : Math.max(0, validSteps.length - 1));
    }
  }, [product, validSteps, allProducts, initialSelections, initialOptions, initialNotes]);

  // Compute merged option groups from formula itself + chosen sub-products
  const relevantOptionGroups = useMemo(() => {
    if (!product) return [];
    const groupIds = new Set<string>(product.optionGroupIds || []);
    for (const step of validSteps) {
      const chosen = stepChoices[step.id];
      if (chosen?.optionGroupIds) {
        for (const gid of chosen.optionGroupIds) {
          groupIds.add(gid);
        }
      }
    }
    return optionGroups.filter((og) => groupIds.has(og.id));
  }, [product, validSteps, stepChoices, optionGroups]);

  // Ensure single-choice option groups have a sensible default selection
  useEffect(() => {
    if (relevantOptionGroups.length === 0) return;
    setSelectedOptions((prev) => {
      let changed = false;
      const next = [...prev];

      for (const group of relevantOptionGroups) {
        if (group.type === 'single' && group.options.length > 0) {
          const alreadyHas = next.some((o) => o.groupId === group.id);
          if (!alreadyHas) {
            const freeOpt = group.options.find((o) => o.extraPrice === 0) || group.options[0];
            next.push({
              groupId: group.id,
              groupName: group.name,
              optionId: freeOpt.id,
              optionName: freeOpt.name,
              extraPrice: freeOpt.extraPrice,
            });
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [relevantOptionGroups]);

  if (!product) return null;

  const isSummaryScreen = currentScreen >= validSteps.length;
  const activeStep = !isSummaryScreen ? validSteps[currentScreen] : null;

  const allStepsChosen = validSteps.every((s) => Boolean(stepChoices[s.id]));

  const handleChooseProductForStep = (stepId: string, chosenProd: Product) => {
    const updated = { ...stepChoices, [stepId]: chosenProd };
    setStepChoices(updated);

    // Automatically advance to the next unfilled step, or to the summary/options screen
    const nextUnfilledIdx = validSteps.findIndex((s, idx) => idx > currentScreen && !updated[s.id]);
    if (nextUnfilledIdx >= 0) {
      setCurrentScreen(nextUnfilledIdx);
    } else {
      const anyEarlierUnfilled = validSteps.findIndex((s) => !updated[s.id]);
      if (anyEarlierUnfilled >= 0) {
        setCurrentScreen(anyEarlierUnfilled);
      } else {
        setCurrentScreen(validSteps.length);
      }
    }
  };

  const handleToggleOption = (
    group: ProductOptionGroup,
    opt: { id: string; name: string; extraPrice: number }
  ) => {
    if (group.type === 'single') {
      setSelectedOptions((prev) => [
        ...prev.filter((o) => o.groupId !== group.id),
        {
          groupId: group.id,
          groupName: group.name,
          optionId: opt.id,
          optionName: opt.name,
          extraPrice: opt.extraPrice,
        },
      ]);
    } else {
      const exists = selectedOptions.some(
        (o) => o.groupId === group.id && o.optionId === opt.id
      );
      if (exists) {
        setSelectedOptions((prev) =>
          prev.filter((o) => !(o.groupId === group.id && o.optionId === opt.id))
        );
      } else {
        setSelectedOptions((prev) => [
          ...prev,
          {
            groupId: group.id,
            groupName: group.name,
            optionId: opt.id,
            optionName: opt.name,
            extraPrice: opt.extraPrice,
          },
        ]);
      }
    }
  };

  const getStepSupplementForProduct = (step: FormulaStep, prodId: string): number => {
    if (step.productSupplements && prodId in step.productSupplements) {
      return getFormulaStepProductExtra(step, prodId);
    }
    const existingChoice = initialSelections?.find(
      (s) => s.stepId === step.id && s.productId === prodId
    );
    if (existingChoice?.extraPrice && existingChoice.extraPrice > 0) {
      return existingChoice.extraPrice;
    }
    return getFormulaStepProductExtra(step, prodId);
  };

  const validGroupIdsSet = new Set(relevantOptionGroups.map((g) => g.id));
  const activeSelectedOptions = selectedOptions.filter((o) => validGroupIdsSet.has(o.groupId));
  const formulaStepsExtraTotal = validSteps.reduce((sum, step) => {
    const chosen = stepChoices[step.id];
    return sum + (chosen ? getStepSupplementForProduct(step, chosen.id) : 0);
  }, 0);
  const optionsExtraTotal = activeSelectedOptions.reduce((sum, o) => sum + o.extraPrice, 0);
  const extraTotal = formulaStepsExtraTotal + optionsExtraTotal;
  const finalPrice = product.price + extraTotal;

  const handleFinalConfirm = () => {
    if (!allStepsChosen) return;
    const selections: SelectedFormulaChoice[] = validSteps.map((step) => {
      const chosen = stepChoices[step.id];
      const stepExtra = getStepSupplementForProduct(step, chosen.id);
      return {
        stepId: step.id,
        stepTitle: step.title.replace(/^\d+[\.\-\)]\s*/, '').trim() || step.title,
        productId: chosen.id,
        productName: chosen.name,
        isSavory: Boolean(chosen.isSavory),
        ...(stepExtra > 0 ? { extraPrice: stepExtra } : {}),
      };
    });

    onConfirm(product, selections, activeSelectedOptions, notes.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-900 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-slate-200 bg-white shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold">
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Formule pas à pas</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {isSummaryScreen
                    ? 'Validation & Options'
                    : `Étape ${currentScreen + 1} sur ${validSteps.length}`}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug break-words mt-0.5">
                {product.name}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right">
                <span className="block text-base sm:text-lg font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                  {finalPrice.toFixed(2).replace('.', ',')} €
                </span>
                {extraTotal > 0 && (
                  <span className="block text-[10px] font-mono text-amber-700 font-semibold tabular-nums whitespace-nowrap">
                    Base {product.price.toFixed(2).replace('.', ',')}€ +{' '}
                    {extraTotal.toFixed(2).replace('.', ',')}€ suppl.
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="min-w-[40px] min-h-[40px] -mr-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Interactive Stepper Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {validSteps.map((step, idx) => {
              const chosen = stepChoices[step.id];
              const chosenExtra = chosen ? getStepSupplementForProduct(step, chosen.id) : 0;
              const isCurrent = currentScreen === idx;
              const cleanLabel = step.title.replace(/^\d+[\.\-\)]\s*/, '').trim() || step.title;

              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setCurrentScreen(idx)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                    isCurrent
                      ? 'bg-slate-900 text-white border-slate-900'
                      : chosen
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="font-mono tabular-nums text-[11px]">{idx + 1}.</span>
                  <span>
                    {chosen ? chosen.name : cleanLabel}
                  </span>
                  {chosen && chosenExtra > 0 && (
                    <span
                      className={`font-mono tabular-nums text-[10px] shrink-0 ${
                        isCurrent ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      +{chosenExtra.toFixed(2).replace('.', ',')}€
                    </span>
                  )}
                  {chosen && !isCurrent && (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                if (allStepsChosen) setCurrentScreen(validSteps.length);
              }}
              disabled={!allStepsChosen}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                isSummaryScreen
                  ? 'bg-amber-400 text-slate-950 border-amber-500 cursor-pointer'
                  : allStepsChosen
                  ? 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50 cursor-pointer'
                  : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Options &amp; Récap</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/60 space-y-4">
          {!isSummaryScreen && activeStep ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-slate-900">{activeStep.title}</h4>
                <span className="text-xs text-slate-500">Touchez un article pour continuer</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
                {activeStep.productIds.map((prodId) => {
                  const candidate = allProducts.find((p) => p.id === prodId);
                  if (!candidate || isManualSupplySnackProduct(candidate)) return null;

                  const isAlreadyInitialChoice = Boolean(
                    initialSelections?.some(
                      (s) => s.stepId === activeStep.id && s.productId === candidate.id
                    )
                  );
                  const isOutOfStock =
                    !isAlreadyInitialChoice &&
                    (!candidate.isAvailable ||
                      (candidate.trackStock &&
                        (candidate.stock === undefined || candidate.stock <= 0)));
                  const isSelected = stepChoices[activeStep.id]?.id === candidate.id;
                  const candidateExtra = getStepSupplementForProduct(activeStep, candidate.id);

                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => handleChooseProductForStep(activeStep.id, candidate)}
                      className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all relative overflow-hidden ${
                        isOutOfStock
                          ? 'opacity-45 cursor-not-allowed bg-slate-100 border-slate-200'
                          : isSelected
                          ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-500 cursor-pointer'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 cursor-pointer active:scale-[0.98]'
                      }`}
                    >
                      {candidate.imageUrl ? (
                        <div className="w-full h-20 sm:h-24 rounded-xl overflow-hidden bg-slate-100 mb-2 relative shrink-0 flex items-center justify-center">
                          <img
                            src={candidate.imageUrl}
                            alt={candidate.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                          <Utensils className="w-5 h-5 text-slate-300 absolute -z-0" />
                        </div>
                      ) : null}

                      <div className="space-y-1">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 leading-snug break-words">
                          {candidate.name}
                        </div>
                        <div className="flex items-center flex-wrap gap-1.5 text-[11px] font-mono tabular-nums">
                          {candidateExtra > 0 ? (
                            <span className="text-amber-700 font-extrabold">
                              +{candidateExtra.toFixed(2).replace('.', ',')} €
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">Inclus</span>
                          )}
                          {candidate.trackStock && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={
                                  isOutOfStock
                                    ? 'text-rose-600 font-bold'
                                    : candidate.stock !== undefined && candidate.stock <= 5
                                    ? 'text-amber-700 font-bold'
                                    : 'text-slate-500'
                                }
                              >
                                {isOutOfStock ? 'Rupture' : `Stock ${candidate.stock}`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <div className="mt-2 pt-1.5 border-t border-amber-200 flex items-center gap-1 text-[11px] font-bold text-amber-900">
                          <Check className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>Sélectionné</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* FINAL SUMMARY, MERGED OPTIONS & KITCHEN NOTE */
            <div className="space-y-4">
              {/* Summary of Chosen Items */}
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {validSteps.map((step, idx) => {
                  const chosen = stepChoices[step.id];
                  const chosenExtra = chosen ? getStepSupplementForProduct(step, chosen.id) : 0;
                  const cleanTitle = step.title.replace(/^\d+[\.\-\)]\s*/, '').trim() || step.title;
                  return (
                    <div
                      key={step.id}
                      className="p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-slate-500">{cleanTitle} : </span>
                        <strong className="text-slate-900 font-bold">
                          {chosen ? chosen.name : 'Non choisi'}
                        </strong>
                        {chosen && chosenExtra > 0 && (
                          <span className="ml-1.5 font-mono text-[11px] font-bold text-amber-700 tabular-nums">
                            (+{chosenExtra.toFixed(2).replace('.', ',')} €)
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentScreen(idx)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Modifier
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Merged Option Groups (Cuisson, Sauces, Suppléments, Parfums...) */}
              {relevantOptionGroups.length > 0 && (
                <div className="space-y-3">
                  {relevantOptionGroups.map((group) => (
                    <div
                      key={group.id}
                      className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">{group.name}</span>
                        <span className="text-[11px] text-slate-500">
                          {group.type === 'single' ? '1 choix' : 'Choix multiples'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {group.options.map((opt) => {
                          const isChecked = activeSelectedOptions.some(
                            (o) => o.groupId === group.id && o.optionId === opt.id
                          );
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleToggleOption(group, opt)}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs transition-colors flex items-center justify-between gap-1.5 cursor-pointer ${
                                isChecked
                                  ? 'bg-amber-400 text-slate-950 border-amber-500 font-bold'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200 font-medium'
                              }`}
                            >
                              <span className="truncate">{opt.name}</span>
                              {opt.extraPrice > 0 && (
                                <span className="font-mono text-[11px] tabular-nums shrink-0">
                                  +{opt.extraPrice.toFixed(2).replace('.', ',')}€
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Kitchen Note */}
              <div className="p-3.5 bg-white rounded-2xl border border-slate-200 space-y-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Consigne cuisine / commentaire (facultatif)</span>
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Sans oignons, sauce à part, bien cuit..."
                  className="w-full min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (currentScreen > 0) {
                setCurrentScreen(currentScreen - 1);
              } else {
                onClose();
              }
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>{currentScreen > 0 ? 'Étape précédente' : 'Annuler'}</span>
          </button>

          <div className="flex items-center gap-2">
            {!isSummaryScreen && stepChoices[activeStep?.id || ''] && (
              <button
                type="button"
                onClick={() => setCurrentScreen(currentScreen + 1)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Suivant</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            {(isSummaryScreen || allStepsChosen) && (
              <button
                type="button"
                disabled={!allStepsChosen}
                onClick={handleFinalConfirm}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  {submitLabel ||
                    `Ajouter la formule (${finalPrice.toFixed(2).replace('.', ',')} €)`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
