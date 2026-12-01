import React, { useState, useEffect } from 'react';
import { Category, Product, ProductModule } from '../../types';
import { Plus, Edit2, Trash2, X, Utensils, Ticket, Eye, EyeOff } from 'lucide-react';

interface CategoriesManagerProps {
  categories: Category[];
  products: Product[];
  onSaveCategory: (category: Category) => void;
  onDeleteCategory: (id: string) => void;
  fixedModule?: ProductModule;
}

const COLOR_PRESETS = [
  // Chauds & Énergiques
  { label: 'Ambre / Miel', hex: '#d97706' },
  { label: 'Or / Jaune', hex: '#ca8a04' },
  { label: 'Orange Chaud', hex: '#ea580c' },
  { label: 'Orange Vif', hex: '#f97316' },
  { label: 'Rouge Tomate', hex: '#dc2626' },
  { label: 'Bordeaux / Rubis', hex: '#991b1b' },
  // Roses & Violets
  { label: 'Rose Framboise', hex: '#db2777' },
  { label: 'Rose Poudré', hex: '#e11d48' },
  { label: 'Fuchsia', hex: '#c026d3' },
  { label: 'Violet Électrique', hex: '#9333ea' },
  { label: 'Pourpre', hex: '#7e22ce' },
  { label: 'Indigo Intense', hex: '#4f46e5' },
  // Bleus & Océan
  { label: 'Bleu Roi', hex: '#2563eb' },
  { label: 'Bleu Ciel', hex: '#0284c7' },
  { label: 'Cyan / Azur', hex: '#0891b2' },
  { label: 'Sarcelle / Teal', hex: '#0d9488' },
  // Verts & Fraîcheur
  { label: 'Émeraude', hex: '#059669' },
  { label: 'Vert Frais', hex: '#16a34a' },
  { label: 'Citron Vert / Lime', hex: '#65a30d' },
  { label: 'Vert Forêt', hex: '#15803d' },
  // Neutres & Minéraux
  { label: 'Kaki / Bronze', hex: '#854d0e' },
  { label: 'Chocolat / Café', hex: '#78350f' },
  { label: 'Ardoise Foncée', hex: '#334155' },
  { label: 'Noir Charbon', hex: '#1e293b' },
];

export const CategoriesManager: React.FC<CategoriesManagerProps> = ({
  categories,
  products,
  onSaveCategory,
  onDeleteCategory,
  fixedModule,
}) => {
  const [selectedModule, setSelectedModule] = useState<ProductModule>(fixedModule || 'snack');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formId, setFormId] = useState('');
  const [formModule, setFormModule] = useState<ProductModule>(fixedModule || 'snack');
  const [formColor, setFormColor] = useState('#d97706');
  const [formOrder, setFormOrder] = useState('1');
  const [formIsHidden, setFormIsHidden] = useState(false);

  useEffect(() => {
    if (fixedModule) {
      setSelectedModule(fixedModule);
      setDeleteError(null);
    }
  }, [fixedModule]);

  const handleOpenCreate = () => {
    setEditingCategory(null);
    setFormName('');
    setFormId('');
    setFormModule(selectedModule);
    setFormColor(selectedModule === 'billetterie' ? '#6366f1' : '#d97706');
    const moduleCats = categories.filter(
      c => c.module === selectedModule && !(selectedModule === 'billetterie' && c.id === 'abonnements')
    );
    setFormOrder((moduleCats.length + 1).toString());
    setFormIsHidden(false);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (category: Category) => {
    setEditingCategory(category);
    setFormName(category.name);
    setFormId(category.id);
    setFormModule(fixedModule || category.module || 'snack');
    setFormColor(category.color || '#d97706');
    setFormOrder((category.order || 1).toString());
    setFormIsHidden(Boolean(category.isHidden));
    setIsModalOpen(true);
  };

  const handleToggleVisibility = (category: Category) => {
    onSaveCategory({
      ...category,
      isHidden: !category.isHidden,
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const rawSlug = (formId.trim() || formName.trim())
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const slug = rawSlug || `cat-${Date.now()}`;

    const catData: Category = {
      id: editingCategory ? editingCategory.id : slug,
      name: formName.trim(),
      module: fixedModule || formModule,
      color: formColor,
      order: parseInt(formOrder, 10) || categories.length + 1,
      isHidden: formIsHidden,
    };

    onSaveCategory(catData);
    setSelectedModule(fixedModule || formModule);
    setIsModalOpen(false);
  };

  const snackCatsCount = categories.filter(c => c.module === 'snack').length;
  const billetterieCatsCount = categories.filter(
    c => c.module === 'billetterie' && c.id !== 'abonnements'
  ).length;

  const sortedCategories = [...categories]
    .filter(c => c.module === selectedModule && !(selectedModule === 'billetterie' && c.id === 'abonnements'))
    .sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {selectedModule === 'snack'
              ? 'Catégories — Snack du Parc'
              : 'Catégories — Billetterie & Activités'}
          </h2>
          <p className="text-xs text-slate-500">
            {selectedModule === 'snack'
              ? 'Organisez et masquez ou affichez les catégories sur la caisse Snack (les articles d’une catégorie masquée sont également cachés en caisse)'
              : 'Organisez et masquez ou affichez les catégories sur la caisse Billetterie (les tarifs d’une catégorie masquée sont également cachés en caisse)'}
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto ${
            selectedModule === 'billetterie'
              ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
              : 'text-slate-950 bg-amber-400 hover:bg-amber-300'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle catégorie {selectedModule === 'snack' ? 'Snack' : 'Billetterie'}</span>
        </button>
      </div>

      {/* Module Selector: Only displayed if not locked by Macro-Section */}
      {!fixedModule && (
        <div className="flex items-center justify-between flex-wrap gap-3 p-3 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setSelectedModule('snack');
                setDeleteError(null);
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                selectedModule === 'snack'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Utensils className="w-3.5 h-3.5 text-amber-500" />
              <span>Carte Snack</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 tabular-nums">
                {snackCatsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedModule('billetterie');
                setDeleteError(null);
              }}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                selectedModule === 'billetterie'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-3.5 h-3.5 text-indigo-500" />
              <span>Billetterie</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 tabular-nums">
                {billetterieCatsCount}
              </span>
            </button>
          </div>

          <span className="text-xs text-slate-500 pr-2">
            Affichage des catégories <strong>{selectedModule === 'snack' ? 'Snack du Parc' : 'Billetterie & Activités'}</strong>
          </span>
        </div>
      )}

      {deleteError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{deleteError}</span>
          <button onClick={() => setDeleteError(null)} className="text-rose-600 hover:text-rose-900 cursor-pointer p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px]">
            <tr>
              <th className="p-3">Ordre</th>
              <th className="p-3">Couleur</th>
              <th className="p-3">Nom de la catégorie</th>
              <th className="p-3">Identifiant</th>
              <th className="p-3 text-center">Articles associés</th>
              <th className="p-3 text-center">Affichage Caisse</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedCategories.map(cat => {
              const productCount = products.filter(p => p.categoryId === cat.id).length;
              const isHidden = Boolean(cat.isHidden);

              return (
                <tr
                  key={cat.id}
                  className={`transition-colors ${
                    isHidden ? 'bg-slate-50/80 opacity-75 hover:opacity-100' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <td className="p-3 font-mono text-slate-500 font-bold tabular-nums">
                    #{cat.order}
                  </td>
                  <td className="p-3">
                    <span 
                      className="w-5 h-5 rounded-md inline-block border border-slate-200 shadow-xs"
                      style={{ backgroundColor: cat.color }}
                    />
                  </td>
                  <td className="p-3 font-bold text-slate-900">
                    <span className={isHidden ? 'line-through text-slate-500' : 'text-slate-900'}>
                      {cat.name}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-slate-500 text-[11px]">
                    {cat.id}
                  </td>
                  <td className="p-3 text-center font-mono text-slate-600 tabular-nums">
                    {productCount} produit{productCount > 1 ? 's' : ''}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(cat)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        isHidden
                          ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      }`}
                      title={
                        isHidden
                          ? 'Cliquer pour réafficher cette catégorie sur la caisse'
                          : 'Cliquer pour masquer cette catégorie sur la caisse'
                      }
                    >
                      {isHidden ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                          <span>Masquée</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>Visible</span>
                        </>
                      )}
                    </button>
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(cat)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        title={isHidden ? 'Afficher en caisse' : 'Masquer en caisse'}
                      >
                        {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(cat)}
                        className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        title="Modifier"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (productCount > 0) {
                            setDeleteError(`Impossible de supprimer "${cat.name}" car ${productCount} produit(s) y sont rattachés. Vous pouvez la masquer en caisse ou déplacer ses produits d'abord.`);
                            return;
                          }
                          if (window.confirm(`Supprimer la catégorie "${cat.name}" ?`)) {
                            onDeleteCategory(cat.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {sortedCategories.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  Aucune catégorie enregistrée dans cet espace.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Category Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl relative text-slate-900">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">
              {editingCategory ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
            </h3>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              {/* Module selection (hidden if locked by section) */}
              {!fixedModule && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Espace de vente *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormModule('snack');
                        setFormColor('#d97706');
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        formModule === 'snack' ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Utensils className="w-3.5 h-3.5" />
                      <span>Snack du Parc</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFormModule('billetterie');
                        setFormColor('#6366f1');
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        formModule === 'billetterie' ? 'bg-indigo-500 text-white border-indigo-500 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      <span>Billetterie &amp; Activités</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Nom de la catégorie *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Salades & Fraîcheur"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Identifiant unique (slug)</label>
                  <input
                    type="text"
                    disabled={!!editingCategory}
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    placeholder="ex: salades"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Ordre d'affichage</label>
                  <input
                    type="number"
                    min="1"
                    value={formOrder}
                    onChange={(e) => setFormOrder(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {/* Color Presets & Custom Picker */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 block">Couleur d'accentuation</label>
                  <span className="text-[11px] font-mono font-bold text-slate-500 uppercase">{formColor}</span>
                </div>

                {/* Color Swatches Grid */}
                <div className="grid grid-cols-8 gap-1.5 p-2 bg-slate-50 rounded-xl border border-slate-200">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setFormColor(preset.hex)}
                      className={`h-7 rounded-md transition-all cursor-pointer border border-black/10 relative ${
                        formColor.toLowerCase() === preset.hex.toLowerCase() 
                          ? 'ring-2 ring-slate-900 ring-offset-1 scale-105 z-10 shadow-xs' 
                          : 'opacity-85 hover:opacity-100 hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                      title={`${preset.label} (${preset.hex})`}
                    />
                  ))}
                </div>

                {/* Custom Color Input & Hex field */}
                <div className="flex items-center gap-3 p-2 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2 flex-1">
                    <label className="relative flex items-center justify-center w-8 h-8 rounded-lg border border-slate-300 cursor-pointer overflow-hidden shadow-xs shrink-0" style={{ backgroundColor: formColor }}>
                      <input
                        type="color"
                        value={formColor}
                        onChange={(e) => setFormColor(e.target.value)}
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                        title="Pipette couleur personnalisée"
                      />
                    </label>
                    <span className="text-xs text-slate-600 font-medium">Couleur personnalisée (Pipette)</span>
                  </div>

                  <div className="flex items-center gap-1 font-mono text-xs">
                    <span className="text-slate-400">#</span>
                    <input
                      type="text"
                      maxLength={7}
                      value={formColor.startsWith('#') ? formColor.slice(1) : formColor}
                      onChange={(e) => {
                        const val = e.target.value.replace(/[^0-9a-fA-F]/g, '');
                        setFormColor(`#${val}`);
                      }}
                      placeholder="d97706"
                      className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-md font-bold text-slate-800 uppercase focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Live Preview on POS Tab */}
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 font-medium">Aperçu en caisse :</span>
                  <span 
                    className={`px-3 py-1 rounded-lg text-xs font-black text-white shadow-xs inline-block ${
                      formIsHidden ? 'opacity-45 line-through' : ''
                    }`}
                    style={{ backgroundColor: formColor }}
                  >
                    {formName || 'Nom de la catégorie'}
                  </span>
                  {formIsHidden && (
                    <span className="text-[11px] font-bold text-slate-500">(Masquée en caisse)</span>
                  )}
                </div>
              </div>

              {/* Visibility Toggle in Modal */}
              <label className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-800 block">
                    Masquer cette catégorie sur l’écran de caisse
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Cache l’onglet et ses articles sur la caisse sans rien supprimer
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={formIsHidden}
                  onChange={(e) => setFormIsHidden(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-500 focus:ring-0 cursor-pointer shrink-0"
                />
              </label>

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
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
