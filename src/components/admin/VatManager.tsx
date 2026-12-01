import React, { useState } from 'react';
import { VatRateConfig } from '../../types';
import { Percent, Plus, Edit2, Trash2, CheckCircle2, Star, AlertCircle, X, HelpCircle, Sparkles } from 'lucide-react';

interface VatManagerProps {
  vatRates: VatRateConfig[];
  onSaveVatRate: (rate: VatRateConfig) => void;
  onDeleteVatRate: (id: string) => void;
  onSetDefaultVatRate: (id: string) => void;
}

export const VatManager: React.FC<VatManagerProps> = ({
  vatRates,
  onSaveVatRate,
  onDeleteVatRate,
  onSetDefaultVatRate,
}) => {
  const [editingRate, setEditingRate] = useState<VatRateConfig | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formRate, setFormRate] = useState('10');
  const [formLabel, setFormLabel] = useState('');
  const [formIsDefault, setFormIsDefault] = useState(false);

  const handleOpenCreate = () => {
    setEditingRate(null);
    setFormRate('10');
    setFormLabel('');
    setFormIsDefault(vatRates.length === 0);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rate: VatRateConfig) => {
    setEditingRate(rate);
    setFormRate(rate.rate.toString());
    setFormLabel(rate.label);
    setFormIsDefault(!!rate.isDefault);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const rateNum = parseFloat(formRate.replace(',', '.'));
    if (isNaN(rateNum) || rateNum < 0) return;
    if (!formLabel.trim()) return;

    const rateConfig: VatRateConfig = {
      id: editingRate ? editingRate.id : `vat-${Date.now()}`,
      rate: rateNum,
      label: formLabel.trim(),
      isDefault: formIsDefault,
    };

    onSaveVatRate(rateConfig);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Gestion des Taux de TVA</h2>
          <p className="text-xs text-slate-500">
            Configurez les taux de TVA applicables aux articles et définissez le taux appliqué par défaut
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un Taux de TVA</span>
        </button>
      </div>

      {/* Main Grid / List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {vatRates.map((item) => (
          <div
            key={item.id}
            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
              item.isDefault
                ? 'bg-white border-amber-400 ring-2 ring-amber-400/20 shadow-md'
                : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-xs'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-amber-50 text-amber-700 font-mono font-black text-lg flex items-center justify-center min-w-[3.5rem] border border-amber-200/60">
                    {item.rate} %
                  </span>
                  <div>
                    {item.isDefault ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                        <span>TVA par Défaut</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium">Taux configurable</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Modifier ce taux"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {!item.isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Supprimer le taux de TVA à ${item.rate}% ?`)) {
                          onDeleteVatRate(item.id);
                        }
                      }}
                      className="p-1.5 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                      title="Supprimer ce taux"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                {item.label}
              </p>
            </div>

            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
              {item.isDefault ? (
                <div className="flex items-center gap-1.5 text-xs text-amber-800 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-amber-600" />
                  <span>Appliqué automatiquement aux nouveaux produits</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetDefaultVatRate(item.id)}
                  className="text-xs font-bold text-slate-600 hover:text-slate-900 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5 text-slate-400" />
                  <span>Définir comme TVA par défaut</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Fiscal Guidance Information Card */}
      <div className="p-5 bg-slate-100/70 rounded-2xl border border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <HelpCircle className="w-4 h-4 text-amber-600" />
          <span>Rappels fiscaux pour parcs de loisirs &amp; points de vente restauration :</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600 leading-relaxed">
          <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
            <span className="font-bold text-slate-900 font-mono">TVA 10 % (Consommation immédiate)</span>
            <p className="text-[11px] text-slate-500">
              Plats chauds préparés (burgers, frites, sandwichs chauds, crêpes), boissons servies au verre et consommations sur place.
            </p>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
            <span className="font-bold text-slate-900 font-mono">TVA 5,5 % (Emporté &amp; Billetterie)</span>
            <p className="text-[11px] text-slate-500">
              Boissons non alcoolisées dans leurs emballages d'origine hermétiques (canettes 33cl, bouteilles d'eau 50cl fermées) et droits d'entrée du parc.
            </p>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
            <span className="font-bold text-slate-900 font-mono">TVA 20 % (Standard)</span>
            <p className="text-[11px] text-slate-500">
              Boissons alcoolisées (bières, cidres), confiseries emballées spécifiques, souvenirs du parc et produits non alimentaires.
            </p>
          </div>
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingRate ? 'Modifier le Taux de TVA' : 'Ajouter un Taux de TVA'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pourcentage de TVA (%) :</label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    required
                    value={formRate}
                    onChange={(e) => setFormRate(e.target.value)}
                    placeholder="Ex: 10 ou 5.5"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-400 pl-3 pr-8"
                  />
                  <Percent className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Libellé explicatif :</label>
                <input
                  type="text"
                  required
                  value={formLabel}
                  onChange={(e) => setFormLabel(e.target.value)}
                  placeholder="Ex: Taux intermédiaire (10%) - Snacking & consommation immédiate"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-2 p-3 bg-amber-50/70 rounded-xl border border-amber-200/80">
                <input
                  type="checkbox"
                  id="vat-default-check"
                  checked={formIsDefault}
                  onChange={(e) => setFormIsDefault(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                />
                <label htmlFor="vat-default-check" className="text-xs text-slate-800 font-bold cursor-pointer">
                  Définir comme taux par défaut pour les nouveaux produits
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
