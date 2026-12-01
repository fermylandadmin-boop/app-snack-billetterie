import React, { useState } from 'react';
import { PaymentMethodConfig } from '../../types';
import { CreditCard, Banknote, Ticket, Plus, Check, X, Edit2, Trash2, Smartphone, Receipt } from 'lucide-react';

interface PaymentMethodsManagerProps {
  paymentMethods: PaymentMethodConfig[];
  onTogglePaymentMethod: (id: string) => void;
  onAddPaymentMethod: (method: PaymentMethodConfig) => void;
  onUpdatePaymentMethod: (method: PaymentMethodConfig) => void;
  onDeletePaymentMethod: (id: string) => void;
}

export const PaymentMethodsManager: React.FC<PaymentMethodsManagerProps> = ({
  paymentMethods,
  onTogglePaymentMethod,
  onAddPaymentMethod,
  onUpdatePaymentMethod,
  onDeletePaymentMethod,
}) => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<PaymentMethodConfig | null>(null);

  // Create form state
  const [newName, setNewName] = useState('');
  const [newRequiresChange, setNewRequiresChange] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editRequiresChange, setEditRequiresChange] = useState(false);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const slug = newName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') || `mode_${Date.now()}`;

    const newMethod: PaymentMethodConfig = {
      id: slug,
      name: newName.trim(),
      isEnabled: true,
      requiresChangeCalc: newRequiresChange,
    };

    onAddPaymentMethod(newMethod);
    setNewName('');
    setNewRequiresChange(false);
    setIsCreateModalOpen(false);
  };

  const handleOpenEdit = (method: PaymentMethodConfig) => {
    setEditingMethod(method);
    setEditName(method.name);
    setEditRequiresChange(!!method.requiresChangeCalc);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMethod || !editName.trim()) return;

    onUpdatePaymentMethod({
      ...editingMethod,
      name: editName.trim(),
      requiresChangeCalc: editRequiresChange,
    });
    setEditingMethod(null);
  };

  const handleDelete = (method: PaymentMethodConfig) => {
    if (paymentMethods.length <= 1) {
      alert('Impossible de supprimer le dernier moyen de paiement restant. La caisse doit en conserver au moins un.');
      return;
    }
    if (window.confirm(`Supprimer définitivement le mode de règlement "${method.name}" ?\nIl ne sera plus proposé lors des futurs encaissements.`)) {
      onDeletePaymentMethod(method.id);
    }
  };

  const getMethodIcon = (id: string) => {
    const lower = id.toLowerCase();
    if (lower.includes('cb') || lower.includes('carte') || lower.includes('card')) {
      return <CreditCard className="w-5 h-5 text-sky-600" />;
    }
    if (lower.includes('espece') || lower.includes('cash') || lower.includes('liquide')) {
      return <Banknote className="w-5 h-5 text-emerald-600" />;
    }
    if (lower.includes('resto') || lower.includes('ancv') || lower.includes('ticket') || lower.includes('cheque')) {
      return <Ticket className="w-5 h-5 text-amber-600" />;
    }
    if (lower.includes('lydia') || lower.includes('mobile') || lower.includes('phone') || lower.includes('paylib')) {
      return <Smartphone className="w-5 h-5 text-purple-600" />;
    }
    return <Receipt className="w-5 h-5 text-indigo-600" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Modes de Règlement Acceptés</h2>
          <p className="text-xs text-slate-500">
            Activez, renommez, ajoutez ou supprimez les moyens de paiement disponibles pour les encaissements sur la caisse
          </p>
        </div>

        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un mode</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {paymentMethods.map((method) => (
          <div
            key={method.id}
            className={`p-5 bg-white rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs ${
              method.isEnabled ? 'border-slate-200' : 'border-slate-200/60 opacity-70 bg-slate-50/50'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                {getMethodIcon(method.id)}
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>{method.name}</span>
                </h4>
                <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Code : {method.id} {method.requiresChangeCalc ? '· Rendu monnaie actif' : ''}
                </div>
              </div>
            </div>

            {/* Actions: Enable Toggle, Edit Name, Delete */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                onClick={() => onTogglePaymentMethod(method.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  method.isEnabled
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200'
                }`}
                title={method.isEnabled ? 'Désactiver' : 'Activer'}
              >
                <span className={`w-2 h-2 rounded-full ${method.isEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span>{method.isEnabled ? 'Actif' : 'Désactivé'}</span>
              </button>

              <button
                onClick={() => handleOpenEdit(method)}
                className="p-2 text-slate-600 hover:text-amber-800 bg-slate-50 hover:bg-amber-50 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                title="Modifier le nom ou les réglages"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => handleDelete(method)}
                className="p-2 text-slate-400 hover:text-red-700 bg-slate-50 hover:bg-red-50 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                title="Supprimer définitivement ce mode"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Custom Method Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl relative text-slate-900">
            <button
              onClick={() => setIsCreateModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">Nouveau mode de paiement</h3>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Nom affiché sur la caisse *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Chèque Bancaire, Paiement Lydia, etc."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRequiresChange}
                    onChange={(e) => setNewRequiresChange(e.target.checked)}
                    className="rounded border-slate-300 text-amber-500 focus:ring-0"
                  />
                  <span className="text-slate-700 font-medium">Activer le calculateur de rendu de monnaie</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Ajouter le mode
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Method Modal */}
      {editingMethod && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl relative text-slate-900">
            <button
              onClick={() => setEditingMethod(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">Modifier le mode de règlement</h3>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Nom affiché sur la caisse *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Ex: Carte Bleue, Espèces..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="text-[11px] text-slate-500 font-mono">
                Identifiant technique : <span className="font-bold text-slate-700">{editingMethod.id}</span>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editRequiresChange}
                    onChange={(e) => setEditRequiresChange(e.target.checked)}
                    className="rounded border-slate-300 text-amber-500 focus:ring-0"
                  />
                  <span className="text-slate-700 font-medium">Activer le calculateur de rendu de monnaie</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMethod(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
