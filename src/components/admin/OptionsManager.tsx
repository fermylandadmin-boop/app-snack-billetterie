import React, { useState } from 'react';
import { ProductOptionGroup, ProductOption, ProductModule } from '../../types';
import { Plus, Edit2, Trash2, X, Sliders } from 'lucide-react';

interface OptionsManagerProps {
  optionGroups: ProductOptionGroup[];
  onSaveOptionGroup: (group: ProductOptionGroup) => void;
  onDeleteOptionGroup: (id: string) => void;
  fixedModule?: ProductModule;
}

export const OptionsManager: React.FC<OptionsManagerProps> = ({
  optionGroups,
  onSaveOptionGroup,
  onDeleteOptionGroup,
  fixedModule,
}) => {
  const [editingGroup, setEditingGroup] = useState<ProductOptionGroup | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<'single' | 'multiple'>('single');
  const [formOptions, setFormOptions] = useState<ProductOption[]>([]);

  // Add individual option line inside the group
  const [newOptName, setNewOptName] = useState('');
  const [newOptPrice, setNewOptPrice] = useState('0.00');

  const handleOpenCreate = () => {
    setEditingGroup(null);
    setFormName('');
    setFormType('multiple');
    setFormOptions([]);
    setNewOptName('');
    setNewOptPrice('0.00');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (group: ProductOptionGroup) => {
    setEditingGroup(group);
    setFormName(group.name);
    setFormType(group.type);
    setFormOptions([...group.options]);
    setNewOptName('');
    setNewOptPrice('0.00');
    setIsModalOpen(true);
  };

  const handleAddOptionItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOptName.trim()) return;

    const priceNum = parseFloat(newOptPrice.replace(',', '.')) || 0;
    setFormOptions(prev => [
      ...prev,
      {
        id: `opt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: newOptName.trim(),
        extraPrice: priceNum
      }
    ]);
    setNewOptName('');
    setNewOptPrice('0.00');
  };

  const handleRemoveOptionItem = (optId: string) => {
    setFormOptions(prev => prev.filter(o => o.id !== optId));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    // Auto-append pending option if user typed one without clicking "Ajouter" first
    const finalOptions = [...formOptions];
    if (newOptName.trim()) {
      const priceNum = parseFloat(newOptPrice.replace(',', '.')) || 0;
      finalOptions.push({
        id: `opt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: newOptName.trim(),
        extraPrice: priceNum,
      });
    }

    if (finalOptions.length === 0) return;

    const groupData: ProductOptionGroup = {
      id: editingGroup ? editingGroup.id : `grp-${Date.now()}`,
      name: formName.trim(),
      module: editingGroup?.module || fixedModule || 'snack',
      type: formType,
      options: finalOptions,
    };

    onSaveOptionGroup(groupData);
    setNewOptName('');
    setNewOptPrice('0.00');
    setIsModalOpen(false);
  };

  const activeMod: ProductModule = fixedModule || 'snack';
  const displayedGroups = fixedModule
    ? optionGroups.filter(g => (g.module || 'snack') === fixedModule)
    : optionGroups;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {activeMod === 'billetterie'
              ? 'Options & Suppléments — Billetterie'
              : 'Options & Suppléments — Snack'}
          </h2>
          <p className="text-xs text-slate-500">
            {activeMod === 'billetterie'
              ? 'Options et services proposés sur les billets et activités (casiers, gilets, options accompagnants…)'
              : 'Personnalisations demandées lors de la commande Snack (sauces, cuissons, suppléments, garnitures)'}
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto ${
            activeMod === 'billetterie'
              ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
              : 'text-slate-950 bg-amber-400 hover:bg-amber-300'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Créer un groupe d&apos;options ({activeMod === 'billetterie' ? 'Billetterie' : 'Snack'})</span>
        </button>
      </div>

      {/* Grid of Option Groups */}
      {displayedGroups.length === 0 ? (
        <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center space-y-2 shadow-xs">
          <Sliders className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-bold text-slate-700">
            Aucun groupe d&apos;options configuré pour cet espace
          </p>
          <p className="text-[11px] text-slate-500">
            Créez un groupe d&apos;options (avec ou sans supplément tarifaire) puis associez-le à vos produits.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedGroups.map((group) => (
            <div
              key={group.id}
              className="p-5 bg-white rounded-2xl border border-slate-200 space-y-4 flex flex-col justify-between shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <Sliders className={`w-3.5 h-3.5 ${activeMod === 'billetterie' ? 'text-indigo-600' : 'text-amber-600'}`} />
                    <span>{group.name}</span>
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                    {group.type === 'single' ? 'Choix unique (Radio)' : 'Choix multiple (Cumulable)'}
                  </span>
                </div>

                {/* Items in this group */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {group.options.map((opt) => (
                    <span
                      key={opt.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                    >
                      <span>{opt.name}</span>
                      {opt.extraPrice > 0 && (
                        <span className={`font-mono font-bold text-[11px] tabular-nums ${activeMod === 'billetterie' ? 'text-indigo-600' : 'text-amber-600'}`}>
                          +{opt.extraPrice.toFixed(2).replace('.', ',')} €
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {group.options.length} option{group.options.length > 1 ? 's' : ''}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(group)}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>Modifier</span>
                  </button>
                  <button
                    onClick={() => {
                      if (window.confirm(`Supprimer le groupe "${group.name}" ?`)) {
                        onDeleteOptionGroup(group.id);
                      }
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit / Create Group Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl relative max-h-[92vh] overflow-y-auto text-slate-900">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">
              {editingGroup ? 'Modifier le groupe d\'options' : 'Nouveau groupe d\'options'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Nom du groupe *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Sauces, Cuisson, Suppléments, etc."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Type de sélection</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as 'single' | 'multiple')}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                >
                  <option value="single">Choix unique (1 seule option sélectionnable)</option>
                  <option value="multiple">Choix multiple (plusieurs suppléments cumulables)</option>
                </select>
              </div>

              {/* Individual Options List */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <label className="font-bold text-slate-700 block">
                  Choix disponibles dans ce groupe ({formOptions.length}) :
                </label>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {formOptions.map((opt) => (
                    <div
                      key={opt.id}
                      className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <span className="font-bold text-slate-800">{opt.name}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-amber-600 text-xs font-semibold tabular-nums">
                          {opt.extraPrice > 0 ? `+${opt.extraPrice.toFixed(2).replace('.', ',')} €` : 'Inclus (0 €)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveOptionItem(opt.id)}
                          className="text-slate-400 hover:text-red-600 p-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Inline adder for an option */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 mt-3">
                  <div className="text-[11px] font-bold text-slate-600">Ajouter un choix :</div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newOptName}
                      onChange={(e) => setNewOptName(e.target.value)}
                      placeholder="Nom du choix (ex: Double Fromage)"
                      className="flex-1 bg-white border border-slate-200 text-slate-900 px-3 py-1.5 rounded-lg focus:outline-none focus:border-amber-400"
                    />
                    <div className="w-24">
                      <input
                        type="text"
                        value={newOptPrice}
                        onChange={(e) => setNewOptPrice(e.target.value)}
                        placeholder="0.00"
                        className="w-full bg-white border border-slate-200 text-slate-900 font-mono px-2 py-1.5 rounded-lg focus:outline-none focus:border-amber-400 text-right font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddOptionItem}
                      className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Ajouter
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={formOptions.length === 0 && !newOptName.trim()}
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Enregistrer le groupe
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
