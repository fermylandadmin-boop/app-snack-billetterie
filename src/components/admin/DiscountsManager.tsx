import React, { useState } from 'react';
import { PredefinedDiscount } from '../../types';
import { Tag, Plus, Edit2, Trash2, CheckCircle2, Percent, DollarSign, Euro, Sparkles, X } from 'lucide-react';

interface DiscountsManagerProps {
  discounts: PredefinedDiscount[];
  onSaveDiscount: (discount: PredefinedDiscount) => void;
  onDeleteDiscount: (id: string) => void;
}

export const DiscountsManager: React.FC<DiscountsManagerProps> = ({
  discounts,
  onSaveDiscount,
  onDeleteDiscount,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDiscount, setEditingDiscount] = useState<PredefinedDiscount | null>(null);

  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<'percent' | 'fixed'>('percent');
  const [formValue, setFormValue] = useState('10');
  const [formEnabled, setFormEnabled] = useState(true);

  const handleOpenCreate = () => {
    setEditingDiscount(null);
    setFormName('');
    setFormType('percent');
    setFormValue('10');
    setFormEnabled(true);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (d: PredefinedDiscount) => {
    setEditingDiscount(d);
    setFormName(d.name);
    setFormType(d.type);
    setFormValue(d.value.toString());
    setFormEnabled(d.isEnabled !== false);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    const valNum = parseFloat(formValue.replace(',', '.'));
    if (isNaN(valNum) || valNum <= 0) return;

    const discountData: PredefinedDiscount = {
      id: editingDiscount ? editingDiscount.id : `disc-${Date.now()}`,
      name: formName.trim(),
      type: formType,
      value: valNum,
      isEnabled: formEnabled,
    };

    onSaveDiscount(discountData);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Tag className="w-5 h-5 text-amber-500" />
            <span>Remises &amp; Réductions Préenregistrées</span>
          </h2>
          <p className="text-xs text-slate-500">
            Créez des remises rapides en pourcentage (%) ou en euros (€) à appliquer en 1 clic lors de l'encaissement
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une remise</span>
        </button>
      </div>

      {/* Grid of Discounts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {discounts.map((discount) => (
          <div
            key={discount.id}
            className={`p-4 bg-white rounded-2xl border transition-all flex flex-col justify-between ${
              discount.isEnabled !== false
                ? 'border-slate-200/90 shadow-xs hover:border-slate-300'
                : 'border-slate-200/60 opacity-60 bg-slate-50/50'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className={`p-2 rounded-xl font-mono font-black text-sm flex items-center justify-center min-w-[3rem] border ${
                    discount.type === 'percent'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}>
                    {discount.type === 'percent' ? `-${discount.value} %` : `-${discount.value.toFixed(2)} €`}
                  </span>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 leading-tight">
                      {discount.name}
                    </h4>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {discount.type === 'percent' ? 'Remise en pourcentage' : 'Montant fixe déduit'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(discount)}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Modifier"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Supprimer la remise "${discount.name}" ?`)) {
                        onDeleteDiscount(discount.id);
                      }
                    }}
                    className="p-1.5 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                discount.isEnabled !== false
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-500'
              }`}>
                {discount.isEnabled !== false ? 'Active sur la caisse' : 'Désactivée'}
              </span>

              <button
                type="button"
                onClick={() => {
                  onSaveDiscount({
                    ...discount,
                    isEnabled: !(discount.isEnabled !== false)
                  });
                }}
                className="text-[11px] font-bold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                {discount.isEnabled !== false ? 'Désactiver' : 'Activer'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Guidance Card */}
      <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-200/80 flex items-start gap-3 text-xs text-amber-950">
        <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <span className="font-bold">Application sur le ticket :</span>
          <p className="text-amber-900/90 leading-relaxed">
            Ces remises apparaissent directement sur le ticket de caisse lors de la prise de commande. Vos serveurs ou caissiers peuvent également saisir une remise personnalisée <strong>mise à la main</strong> (ex: geste commercial ponctuel ou remise négociée).
          </p>
        </div>
      </div>

      {/* Modal Create/Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingDiscount ? 'Modifier la remise' : 'Ajouter une remise préenregistrée'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nom de la remise *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Personnel / Staff, Partenaire, Geste commercial..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Type de remise *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormType('percent')}
                    className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                      formType === 'percent'
                        ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" />
                    <span>Pourcentage (%)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormType('fixed')}
                    className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                      formType === 'fixed'
                        ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Euro className="w-3.5 h-3.5" />
                    <span>Montant fixe (€)</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {formType === 'percent' ? 'Valeur de la réduction (%)' : 'Montant déduit (€)'} *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={formType === 'percent' ? 100 : 1000}
                  required
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  placeholder={formType === 'percent' ? 'Ex: 20' : 'Ex: 5.00'}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono font-bold text-sm text-slate-900 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  id="disc-enabled"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="rounded text-amber-500 focus:ring-0 cursor-pointer"
                />
                <label htmlFor="disc-enabled" className="text-xs font-bold text-slate-800 cursor-pointer">
                  Activer immédiatement sur la caisse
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
