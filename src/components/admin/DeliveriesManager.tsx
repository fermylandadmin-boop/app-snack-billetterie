import React, { useState, useMemo } from 'react';
import { Delivery, DeliveryItem, Product, Supplier } from '../../types';
import {
  getSnackStockMode,
  getManualSupplyUnit,
  isPhysicalInventorySnackProduct,
} from '../../utils/snackStockUtils';
import { 
  Truck, 
  Plus, 
  Trash2, 
  Calendar, 
  FileText, 
  Check, 
  X, 
  ChevronDown, 
  ChevronUp, 
  Package, 
  TrendingUp, 
  Download,
  AlertCircle
} from 'lucide-react';

interface DeliveriesManagerProps {
  deliveries: Delivery[];
  products: Product[];
  suppliers: Supplier[];
  onSaveDelivery: (delivery: Delivery, incrementStock: boolean) => void;
  onDeleteDelivery: (deliveryId: string) => void;
}

export const DeliveriesManager: React.FC<DeliveriesManagerProps> = ({
  deliveries,
  products,
  suppliers,
  onSaveDelivery,
  onDeleteDelivery,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<string | null>(null);
  const [confirmDeleteDeliveryId, setConfirmDeleteDeliveryId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Exclude Billetterie, bundles/formulas, and 'no_stock' POS portions (only physical items & manual reserve packs)
  const deliverableProducts = useMemo(
    () => products.filter((p) => isPhysicalInventorySnackProduct(p)),
    [products]
  );

  // Form State
  const [formDate, setFormDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formSupplierId, setFormSupplierId] = useState(suppliers[0]?.id || '');
  const [formSupplierCustom, setFormSupplierCustom] = useState('');
  const [formNoteNumber, setFormNoteNumber] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formIncrementStock, setFormIncrementStock] = useState(true);
  const [formItems, setFormItems] = useState<DeliveryItem[]>(() => {
    const first = products.find((p) => isPhysicalInventorySnackProduct(p));
    return first
      ? [{ productId: first.id, productName: first.name, quantityReceived: 10, unitCost: 0 }]
      : [];
  });

  const handleOpenCreate = () => {
    setFormError(null);
    setFormDate(new Date().toISOString().split('T')[0]);
    setFormSupplierId(suppliers[0]?.id || '');
    setFormSupplierCustom('');
    setFormNoteNumber('');
    setFormNotes('');
    setFormIncrementStock(true);
    const firstProduct =
      deliverableProducts.find(p => p.trackStock) || deliverableProducts[0];
    setFormItems(
      firstProduct
        ? [
            {
              productId: firstProduct.id,
              productName: firstProduct.name,
              quantityReceived: 10,
              unitCost: 0,
            },
          ]
        : []
    );
    setIsModalOpen(true);
  };

  const handleAddItemRow = () => {
    const firstProduct =
      deliverableProducts.find(p => p.trackStock) || deliverableProducts[0];
    if (!firstProduct) return;
    setFormItems(prev => [
      ...prev,
      {
        productId: firstProduct.id,
        productName: firstProduct.name,
        quantityReceived: 10,
        unitCost: 0,
      },
    ]);
  };

  const handleRemoveItemRow = (index: number) => {
    setFormItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleItemProductChange = (index: number, productId: string) => {
    const targetProduct = deliverableProducts.find(p => p.id === productId);
    setFormItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        productId,
        productName: targetProduct?.name || productId
      };
      return next;
    });
  };

  const handleItemQtyChange = (index: number, qty: number) => {
    setFormItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        quantityReceived: Math.max(1, qty)
      };
      return next;
    });
  };

  const handleItemCostChange = (index: number, cost: number) => {
    setFormItems(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        unitCost: Math.max(0, cost)
      };
      return next;
    });
  };

  const calculateFormTotal = () => {
    return formItems.reduce((acc, it) => acc + (it.quantityReceived * (it.unitCost || 0)), 0);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validSnackItems = formItems.filter(it => {
      if (!it.productId) return false;
      const prod = products.find(p => p.id === it.productId);
      return !prod || prod.module !== 'billetterie';
    });

    if (validSnackItems.length === 0) {
      setFormError('Veuillez ajouter au moins un article physique du Snack reçu à cet arrivage.');
      return;
    }

    const supplierObj = suppliers.find(s => s.id === formSupplierId);
    const supplierName = formSupplierId === 'other' ? (formSupplierCustom.trim() || 'Autre Fournisseur') : (supplierObj?.name || 'Fournisseur');

    const totalCost = validSnackItems.reduce(
      (acc, it) => acc + it.quantityReceived * (it.unitCost || 0),
      0
    );

    const newDelivery: Delivery = {
      id: `del-${Date.now()}`,
      date: formDate,
      supplierId: formSupplierId !== 'other' ? formSupplierId : undefined,
      supplierName,
      invoiceOrNoteNumber: formNoteNumber.trim() || undefined,
      items: validSnackItems,
      totalCost: totalCost > 0 ? totalCost : undefined,
      notes: formNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    onSaveDelivery(newDelivery, formIncrementStock);
    setFormError(null);
    setIsModalOpen(false);
  };

  const totalSpent = deliveries.reduce((acc, d) => acc + (d.totalCost || 0), 0);
  const totalItemsReceived = deliveries.reduce((acc, d) => acc + d.items.reduce((s, it) => s + it.quantityReceived, 0), 0);

  const exportCSV = () => {
    const headers = ['Date', 'Fournisseur', 'Bon_Livraison', 'Articles_Recus', 'Total_EUR', 'Notes'];
    const rows = deliveries.map(d => [
      d.date,
      `"${d.supplierName}"`,
      `"${d.invoiceOrNoteNumber || ''}"`,
      `"${d.items.map(i => `${i.quantityReceived}x ${i.productName}`).join('; ')}"`,
      d.totalCost ? d.totalCost.toFixed(2) : '0.00',
      `"${d.notes || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `arrivages_livraisons_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header with Call to action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Truck className="w-5 h-5 text-amber-500" />
            <span>Livraisons &amp; Arrivages de Marchandises</span>
          </h2>
          <p className="text-xs text-slate-500">
            Enregistrez les arrivages fournisseurs du Snack (les prestations Billetterie, immatérielles, ne sont pas soumises aux livraisons)
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={exportCSV}
            disabled={deliveries.length === 0}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer border border-slate-200 shadow-xs"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span className="hidden sm:inline">Exporter (CSV)</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Nouvel arrivage / Réception</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">Arrivages Enregistrés</span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {deliveries.length}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {totalItemsReceived} articles réceptionnés au total
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">Valeur Totale Achats</span>
          <div className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {totalSpent.toFixed(2).replace('.', ',')} €
          </div>
          <span className="text-[10px] text-emerald-600 font-mono font-medium">
            Factures &amp; bons saisis
          </span>
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-[11px] text-slate-500 font-medium">Dernière Livraison Reçue</span>
          <div className="text-base font-bold text-slate-900 truncate pt-1">
            {deliveries[0] ? deliveries[0].supplierName : 'Aucun arrivage'}
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {deliveries[0] ? new Date(deliveries[0].date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'}
          </span>
        </div>
      </div>

      {/* Deliveries History List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <Package className="w-4 h-4 text-amber-500" />
            <span>Historique des bons de livraison reçus</span>
          </h3>
          <span className="text-xs text-slate-500 font-mono">{deliveries.length} arrivage{deliveries.length > 1 ? 's' : ''}</span>
        </div>

        {deliveries.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Truck className="w-10 h-10 text-slate-300 mx-auto" />
            <h4 className="text-sm font-bold text-slate-700">Aucun arrivage enregistré pour l'instant</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Cliquez sur « Nouvel arrivage » pour saisir votre premier bon de livraison fournisseur et réapprovisionner vos stocks.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {deliveries.map((delivery) => {
              const isExpanded = expandedDeliveryId === delivery.id;
              const totalItemsInDelivery = delivery.items.reduce((s, it) => s + it.quantityReceived, 0);

              return (
                <div key={delivery.id} className="transition-colors hover:bg-slate-50/40">
                  <div 
                    onClick={() => setExpandedDeliveryId(isExpanded ? null : delivery.id)}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-700 shrink-0">
                        <Truck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm">{delivery.supplierName}</span>
                          {delivery.invoiceOrNoteNumber && (
                            <span className="bg-slate-100 text-slate-700 font-mono text-[11px] px-2 py-0.5 rounded border border-slate-200">
                              N° {delivery.invoiceOrNoteNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 font-mono flex items-center gap-2 mt-0.5">
                          <span>{new Date(delivery.date).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
                          <span>·</span>
                          <span className="text-amber-800 font-semibold">{delivery.items.length} référence{delivery.items.length > 1 ? 's' : ''} ({totalItemsInDelivery} unités)</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-end md:self-auto">
                      {delivery.totalCost !== undefined && (
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-slate-900 font-mono tabular-nums">
                            {delivery.totalCost.toFixed(2).replace('.', ',')} €
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono">Montant facture</span>
                        </div>
                      )}

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {confirmDeleteDeliveryId === delivery.id ? (
                          <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                            <span className="text-[11px] font-bold text-rose-800">Suppr. ?</span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteDelivery(delivery.id);
                                setConfirmDeleteDeliveryId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Oui
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDeliveryId(null)}
                              className="px-2 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDeliveryId(delivery.id)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Supprimer cet arrivage"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        <div
                          onClick={() =>
                            setExpandedDeliveryId(isExpanded ? null : delivery.id)
                          }
                          className="p-1 text-slate-400 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Detail View */}
                  {isExpanded && (
                    <div className="px-5 pb-5 pt-1 bg-slate-50/70 border-t border-slate-100 space-y-3">
                      <div className="text-xs font-bold text-slate-700">Détail des articles réceptionnés :</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {delivery.items.map((it, idx) => (
                          <div key={idx} className="p-3 bg-white rounded-xl border border-slate-200 text-xs shadow-2xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">{it.productName}</span>
                              <span className="bg-emerald-50 text-emerald-800 font-mono font-bold text-[11px] px-2 py-0.5 rounded border border-emerald-200">
                                +{it.quantityReceived}
                              </span>
                            </div>
                            {it.unitCost !== undefined && it.unitCost > 0 && (
                              <div className="text-[11px] text-slate-500 font-mono flex items-center justify-between">
                                <span>Coût unitaire : {it.unitCost.toFixed(2)} €</span>
                                <span className="font-bold text-slate-700">{(it.quantityReceived * it.unitCost).toFixed(2)} €</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {delivery.notes && (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/60 text-xs text-amber-900">
                          <span className="font-bold">Notes sur la livraison :</span> {delivery.notes}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* New Delivery Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl relative text-slate-900 my-8">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Enregistrer un nouvel arrivage</h3>
                <p className="text-xs text-slate-500">
                  Articles physiques du Snack uniquement · Les billets et activités (immatériels) sont exclus
                </p>
              </div>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFormError(null)}
                  className="text-rose-600 hover:text-rose-900 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Date de livraison *</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Fournisseur *</label>
                  <select
                    value={formSupplierId}
                    onChange={(e) => setFormSupplierId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 font-medium"
                  >
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                    <option value="other">+ Autre fournisseur (saisie libre)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">N° Bon / Facture</label>
                  <input
                    type="text"
                    value={formNoteNumber}
                    onChange={(e) => setFormNoteNumber(e.target.value)}
                    placeholder="Ex: BL-2026-140"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {formSupplierId === 'other' && (
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Nom du fournisseur personnalisé *</label>
                  <input
                    type="text"
                    required
                    value={formSupplierCustom}
                    onChange={(e) => setFormSupplierCustom(e.target.value)}
                    placeholder="Ex: Primeur local, Boucherie du village..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {/* Items in Delivery */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amber-500" />
                    <span>Articles reçus ({formItems.length})</span>
                  </label>

                  <button
                    type="button"
                    onClick={handleAddItemRow}
                    className="px-2.5 py-1 text-xs font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter une ligne</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {formItems.map((item, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        {/* Product Picker (Snack physical articles only) */}
                        <div className="flex-1 min-w-0">
                          <select
                            value={item.productId}
                            onChange={(e) => handleItemProductChange(idx, e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-amber-400 font-medium"
                          >
                            {deliverableProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}{' '}
                                {getSnackStockMode(p) === 'manual_supply'
                                  ? `(Compté main : ${p.manualCount ?? 0} ${getManualSupplyUnit(p)})`
                                  : `(Stock actuel : ${p.stock ?? 0} unités)`}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Quantity */}
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Qté :</span>
                          <input
                            type="number"
                            min="1"
                            value={item.quantityReceived}
                            onChange={(e) => handleItemQtyChange(idx, parseInt(e.target.value, 10) || 1)}
                            className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-center focus:outline-none focus:border-amber-400"
                            placeholder="10"
                          />
                        </div>

                        {/* Unit Cost */}
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Coût U. (€) :</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.unitCost || ''}
                            onChange={(e) => handleItemCostChange(idx, parseFloat(e.target.value) || 0)}
                            className="w-20 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-mono text-center focus:outline-none focus:border-amber-400"
                            placeholder="0.00"
                          />
                        </div>

                        {/* Remove */}
                        {formItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItemRow(idx)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-white transition-colors cursor-pointer self-end sm:self-center"
                            title="Supprimer la ligne"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                  ))}
                </div>

                {/* Total Cost live estimation */}
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between text-xs font-bold text-amber-950">
                  <span>Coût total estimé de l'arrivage :</span>
                  <span className="text-sm font-mono">{calculateFormTotal().toFixed(2).replace('.', ',')} €</span>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Notes ou observations</label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex: Livré conforme, DLC au 15/12..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Auto Increment Stock Checkbox */}
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIncrementStock}
                    onChange={(e) => setFormIncrementStock(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-600 focus:ring-0"
                  />
                  <span className="text-emerald-950 font-bold">
                    Incrémenter automatiquement les stocks des articles reçus (+Qté)
                  </span>
                </label>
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
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Enregistrer l'arrivage</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
