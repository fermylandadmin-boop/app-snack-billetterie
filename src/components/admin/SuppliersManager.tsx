import React, { useState, useMemo } from 'react';
import { Supplier, ShoppingListItem, Product } from '../../types';
import {
  getSnackStockMode,
  getManualSupplyUnit,
  isPhysicalInventorySnackProduct,
} from '../../utils/snackStockUtils';
import { 
  Users, 
  ShoppingCart, 
  Plus, 
  Edit2, 
  Trash2, 
  Check, 
  X, 
  Phone, 
  Mail, 
  Truck, 
  AlertTriangle, 
  Copy, 
  Printer, 
  ArrowRight,
  PackageCheck,
  Sparkles,
  Search,
  Layers,
  Calendar
} from 'lucide-react';

interface SuppliersManagerProps {
  suppliers: Supplier[];
  shoppingList: ShoppingListItem[];
  products: Product[];
  onSaveSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (id: string) => void;
  onSaveShoppingItem: (item: ShoppingListItem) => void;
  onDeleteShoppingItem: (id: string) => void;
  onToggleShoppingItemPurchased: (id: string) => void;
  onAddLowStockToShoppingList: () => void;
  onConvertShoppingToDelivery: (items: ShoppingListItem[], supplierName: string, orderDate?: string) => void;
}

export const SuppliersManager: React.FC<SuppliersManagerProps> = ({
  suppliers,
  shoppingList,
  products,
  onSaveSupplier,
  onDeleteSupplier,
  onSaveShoppingItem,
  onDeleteShoppingItem,
  onToggleShoppingItemPurchased,
  onAddLowStockToShoppingList,
  onConvertShoppingToDelivery,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'shopping' | 'suppliers'>('shopping');
  const snackProducts = useMemo(
    () => products.filter((p) => isPhysicalInventorySnackProduct(p)),
    [products]
  );

  // Supplier modal state
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supCategory, setSupCategory] = useState('');
  const [supDeliveryDays, setSupDeliveryDays] = useState('');
  const [supMinOrder, setSupMinOrder] = useState('');
  const [supNotes, setSupNotes] = useState('');

  // Shopping item modal state
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [itemProductId, setItemProductId] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemSupplierId, setItemSupplierId] = useState(suppliers[0]?.id || '');
  const [itemQty, setItemQty] = useState('10');
  const [itemUnit, setItemUnit] = useState('unités');
  const [itemNotes, setItemNotes] = useState('');

  // Filter state for shopping list
  const [selectedSupplierFilter, setSelectedSupplierFilter] = useState<string>('all');
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Open Supplier Create/Edit
  const handleOpenCreateSupplier = () => {
    setEditingSupplier(null);
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupEmail('');
    setSupCategory('Alimentaire / Boissons');
    setSupDeliveryDays('');
    setSupMinOrder('');
    setSupNotes('');
    setIsSupplierModalOpen(true);
  };

  const handleOpenEditSupplier = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupName(sup.name);
    setSupContact(sup.contactName || '');
    setSupPhone(sup.phone || '');
    setSupEmail(sup.email || '');
    setSupCategory(sup.category || '');
    setSupDeliveryDays(sup.deliveryDays || '');
    setSupMinOrder(sup.minOrderAmount ? sup.minOrderAmount.toString() : '');
    setSupNotes(sup.notes || '');
    setIsSupplierModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;

    const data: Supplier = {
      id: editingSupplier ? editingSupplier.id : `sup-${Date.now()}`,
      name: supName.trim(),
      contactName: supContact.trim() || undefined,
      phone: supPhone.trim() || undefined,
      email: supEmail.trim() || undefined,
      category: supCategory.trim() || undefined,
      deliveryDays: supDeliveryDays.trim() || undefined,
      minOrderAmount: parseFloat(supMinOrder) || undefined,
      notes: supNotes.trim() || undefined,
    };

    onSaveSupplier(data);
    setIsSupplierModalOpen(false);
  };

  // Open Shopping Item Modal
  const handleOpenAddItem = (prefillSupplierId?: string) => {
    setItemProductId('');
    setItemName('');
    setItemSupplierId(prefillSupplierId || suppliers[0]?.id || '');
    setItemQty('10');
    setItemUnit('unités');
    setItemNotes('');
    setIsItemModalOpen(true);
  };

  const handleSaveShoppingItem = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = itemName.trim() || snackProducts.find(p => p.id === itemProductId)?.name;
    if (!finalName) return;

    const chosenSupplier = suppliers.find(s => s.id === itemSupplierId);

    const newItem: ShoppingListItem = {
      id: `shop-${Date.now()}`,
      productId: itemProductId || undefined,
      productName: finalName,
      supplierId: chosenSupplier?.id,
      supplierName: chosenSupplier?.name || 'Général',
      quantityNeeded: parseInt(itemQty, 10) || 1,
      unit: itemUnit.trim() || 'unités',
      isPurchased: false,
      notes: itemNotes.trim() || undefined,
    };

    onSaveShoppingItem(newItem);
    setIsItemModalOpen(false);
  };

  // Filter shopping list items
  const filteredShoppingList = shoppingList.filter(item => {
    if (selectedSupplierFilter === 'all') return true;
    return item.supplierId === selectedSupplierFilter;
  });

  const pendingItems = filteredShoppingList.filter(i => !i.isPurchased);
  const purchasedItems = filteredShoppingList.filter(i => i.isPurchased);

  // Date state per supplier group (defaults to today YYYY-MM-DD)
  const [orderDates, setOrderDates] = useState<Record<string, string>>({});

  const getOrderDate = (key: string) => {
    return orderDates[key] || new Date().toISOString().split('T')[0];
  };

  const setGroupOrderDate = (key: string, date: string) => {
    setOrderDates(prev => ({ ...prev, [key]: date }));
  };

  // Group pending items by supplier
  const pendingBySupplier = useMemo(() => {
    const map = new Map<string, {
      key: string;
      supplierId?: string;
      supplierName: string;
      supplier?: Supplier;
      items: ShoppingListItem[];
    }>();

    // Create groups for suppliers
    suppliers.forEach(s => {
      map.set(s.id, {
        key: s.id,
        supplierId: s.id,
        supplierName: s.name,
        supplier: s,
        items: []
      });
    });

    // General / non-assigned group
    map.set('general', {
      key: 'general',
      supplierId: undefined,
      supplierName: 'Fournisseurs Divers / Général',
      supplier: undefined,
      items: []
    });

    // Distribute pending items
    pendingItems.forEach(item => {
      const key = item.supplierId && map.has(item.supplierId) ? item.supplierId : 'general';
      map.get(key)!.items.push(item);
    });

    // Return groups that have items, or if a supplier filter is explicitly selected, keep that supplier
    return Array.from(map.values()).filter(g => g.items.length > 0 || (selectedSupplierFilter !== 'all' && g.supplierId === selectedSupplierFilter));
  }, [suppliers, pendingItems, selectedSupplierFilter]);

  // Copy shopping list to clipboard for sending by SMS/WhatsApp/Mail
  const handleCopyShoppingList = () => {
    const supplierFilterObj = suppliers.find(s => s.id === selectedSupplierFilter);
    const title = supplierFilterObj ? `COMMANDE FOURNISSEUR : ${supplierFilterObj.name}` : 'LISTE DE COURSES DU PARC';
    const lines = [
      title,
      `Date : ${new Date().toLocaleDateString('fr-FR')}`,
      '--------------------------------',
      ...pendingItems.map((item, idx) => `${idx + 1}. [ ] ${item.quantityNeeded} ${item.unit || 'unités'} - ${item.productName}${item.notes ? ` (${item.notes})` : ''}`),
      '--------------------------------',
      `Total : ${pendingItems.length} article(s) à commander.`
    ];

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    });
  };

  // Convert pending items of a specific supplier to a delivery
  const handleValidateSupplierOrder = (group: { supplierName: string; items: ShoppingListItem[]; key: string }) => {
    if (group.items.length === 0) {
      return;
    }
    const orderDate = getOrderDate(group.key);
    onConvertShoppingToDelivery(group.items, group.supplierName, orderDate);
  };

  return (
    <div className="space-y-6">
      {/* Top Title & Left-aligned Sub-tabs */}
      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-amber-500" />
            <span>Fournisseurs &amp; Liste de Courses</span>
          </h2>
          <p className="text-xs text-slate-500">
            Commandes groupées par fournisseur, suivi des dates et transfert direct en arrivages
          </p>
        </div>

        {/* Sub-tab switcher aligned completely to the left */}
        <div className="flex items-center justify-start">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSubTab('shopping')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'shopping'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Liste de courses</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-950/20 text-slate-950 tabular-nums">
                {pendingItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('suppliers')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'suppliers'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Fournisseurs ({suppliers.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================== VIEW 1: SHOPPING LIST ===================== */}
      {activeSubTab === 'shopping' && (
        <div className="space-y-5">
          {/* Action Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            {/* Filter by supplier */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700">Filtrer par fournisseur :</span>
              <select
                value={selectedSupplierFilter}
                onChange={(e) => setSelectedSupplierFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-slate-900 text-xs font-medium px-3 py-1.5 rounded-lg focus:outline-none focus:border-amber-400"
              >
                <option value="all">Tous les fournisseurs ({suppliers.length})</option>
                {suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onAddLowStockToShoppingList}
                className="px-3 py-1.5 text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Détecte automatiquement les articles en rupture ou sous 5 unités"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>+ Scanner alertes stock</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenAddItem(selectedSupplierFilter !== 'all' ? selectedSupplierFilter : undefined)}
                className="px-3 py-1.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter un besoin</span>
              </button>

              <button
                type="button"
                onClick={handleCopyShoppingList}
                disabled={pendingItems.length === 0}
                className="px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-40"
                title="Copier au format texte pour envoi par SMS ou email"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>{copiedNotice ? 'Copié !' : 'Copier la liste'}</span>
              </button>
            </div>
          </div>

          {/* LISTE GROUPÉE PAR FOURNISSEUR (REQUESTED BY USER) */}
          {pendingBySupplier.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <ShoppingCart className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-sm font-bold text-slate-700">Votre liste de courses est vide pour le moment</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Cochez des produits dans le catalogue « Produits », cliquez sur « + Scanner alertes stock » ou sur « Ajouter un besoin ».
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingBySupplier.map(group => {
                const groupDate = getOrderDate(group.key);
                const supplierObj = group.supplier;

                return (
                  <div 
                    key={group.key}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
                  >
                    {/* Header Group */}
                    <div className="p-4 bg-gradient-to-r from-slate-50 to-amber-50/30 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Truck className="w-4 h-4 text-amber-600" />
                          <h3 className="text-sm font-black text-slate-900">{group.supplierName}</h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 font-mono">
                            {group.items.length} article{group.items.length > 1 ? 's' : ''} à commander
                          </span>
                          {supplierObj?.category && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white border border-slate-200 text-slate-600">
                              {supplierObj.category}
                            </span>
                          )}
                        </div>

                        {/* Extra Supplier Meta */}
                        <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono mt-1 flex-wrap">
                          {supplierObj?.deliveryDays && (
                            <span>Jours de livraison : <strong className="text-slate-700 font-sans">{supplierObj.deliveryDays}</strong></span>
                          )}
                          {supplierObj?.phone && (
                            <span>Tél : <a href={`tel:${supplierObj.phone}`} className="text-amber-800 font-bold hover:underline">{supplierObj.phone}</a></span>
                          )}
                          {supplierObj?.minOrderAmount && (
                            <span>Franco / Min : <strong className="text-slate-700">{supplierObj.minOrderAmount} €</strong></span>
                          )}
                        </div>
                      </div>

                      {/* Date de commande & Bouton Validation Arrivage */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Sélecteur de date de commande */}
                        <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 shadow-2xs">
                          <Calendar className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="text-[11px] font-bold text-slate-600">Date commande :</span>
                          <input
                            type="date"
                            value={groupDate}
                            onChange={(e) => setGroupOrderDate(group.key, e.target.value)}
                            className="text-xs font-mono font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
                          />
                        </div>

                        {/* Bouton Valider la commande Fournisseur -> Passe en Arrivage sans avoir besoin de cliquer en haut */}
                        <button
                          type="button"
                          onClick={() => handleValidateSupplierOrder(group)}
                          disabled={group.items.length === 0}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                          title="Valide la commande et transfère automatiquement tous les articles dans l'onglet Livraisons & Arrivages"
                        >
                          <PackageCheck className="w-4 h-4" />
                          <span>Valider la commande (Passer en Arrivage)</span>
                        </button>
                      </div>
                    </div>

                    {/* Table of items for this supplier */}
                    <div className="divide-y divide-slate-100">
                      {group.items.map((item) => {
                        const linkedProd = products.find(p => p.id === item.productId);

                        return (
                          <div 
                            key={item.id}
                            className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <button
                                type="button"
                                onClick={() => onToggleShoppingItemPurchased(item.id)}
                                className="w-6 h-6 rounded-lg border-2 border-slate-300 hover:border-emerald-500 hover:bg-emerald-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                title="Cocher manuellement comme reçu / acheté"
                              >
                                <span className="sr-only">Cocher</span>
                              </button>

                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm font-bold text-slate-900 truncate">
                                    {item.productName}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 font-mono">
                                    {item.quantityNeeded} {item.unit || 'unités'}
                                  </span>
                                </div>

                                <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5 font-mono">
                                  {linkedProd?.stock !== undefined && (
                                    <span className="text-slate-500">
                                      Stock restant : <strong className={linkedProd.stock <= 5 ? 'text-rose-600 font-bold' : 'text-slate-800'}>{linkedProd.stock}</strong>
                                    </span>
                                  )}
                                  {item.notes && <span className="text-amber-800 italic">· {item.notes}</span>}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onDeleteShoppingItem(item.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer shrink-0"
                                title="Retirer de la liste"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Quick Add for this specific supplier */}
                    <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenAddItem(group.supplierId)}
                        className="text-xs font-bold text-slate-700 hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter un article pour {group.supplierName}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Section Historique des articles commandés ou livrés */}
          {purchasedItems.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-3 bg-slate-50/90 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center justify-between">
                <span>Articles déjà commandés ou reçus ({purchasedItems.length})</span>
                <span className="text-[11px] font-normal normal-case text-slate-400">Archivés / Historique</span>
              </div>

              <div className="divide-y divide-slate-100">
                {purchasedItems.map((item) => (
                  <div 
                    key={item.id}
                    className="p-3 flex items-center justify-between gap-3 bg-slate-50/40 opacity-70 hover:opacity-100 transition-opacity"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleShoppingItemPurchased(item.id)}
                        className="w-6 h-6 rounded-lg bg-emerald-500 border border-emerald-600 text-white flex items-center justify-center cursor-pointer shrink-0"
                        title="Remettre dans la liste active"
                      >
                        <Check className="w-4 h-4" />
                      </button>

                      <div className="min-w-0 line-through text-slate-500 text-xs">
                        <span className="font-semibold text-slate-700">{item.productName}</span>
                        <span className="ml-2 font-mono">({item.quantityNeeded} {item.unit})</span>
                        <span className="ml-2 font-mono">· {item.supplierName}</span>
                        {item.orderedAt && (
                          <span className="ml-2 text-emerald-700 font-mono no-underline">
                            (Commandé le {item.orderedAt})
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeleteShoppingItem(item.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Supprimer définitivement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================== VIEW 2: SUPPLIERS DIRECTORY ===================== */}
      {activeSubTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Coordonnées de vos fournisseurs de restauration, boulangerie et boissons
            </p>

            <button
              onClick={handleOpenCreateSupplier}
              className="px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Nouveau fournisseur</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {suppliers.map((supplier) => (
              <div 
                key={supplier.id}
                className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-extrabold text-slate-900">{supplier.name}</h4>
                      {supplier.category && (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                          {supplier.category}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEditSupplier(supplier)}
                        className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        title="Modifier"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Supprimer le fournisseur "${supplier.name}" ?`)) {
                            onDeleteSupplier(supplier.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Contact info list */}
                  <div className="space-y-1.5 text-xs text-slate-600 font-mono">
                    {supplier.contactName && (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 font-sans">Contact :</span>
                        <span className="font-bold text-slate-800">{supplier.contactName}</span>
                      </div>
                    )}
                    {supplier.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <a href={`tel:${supplier.phone}`} className="text-amber-800 hover:underline font-bold">
                          {supplier.phone}
                        </a>
                      </div>
                    )}
                    {supplier.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <a href={`mailto:${supplier.email}`} className="text-amber-800 hover:underline">
                          {supplier.email}
                        </a>
                      </div>
                    )}
                    {supplier.deliveryDays && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Truck className="w-3.5 h-3.5 text-slate-400" />
                        <span>Livraison : {supplier.deliveryDays}</span>
                      </div>
                    )}
                  </div>

                  {supplier.notes && (
                    <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200">
                      {supplier.notes}
                    </p>
                  )}
                </div>

                {/* Card footer: prepare order button */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-mono text-slate-400">
                    {supplier.minOrderAmount ? `Franco : ${supplier.minOrderAmount} €` : 'Pas de minimum'}
                  </span>

                  <button
                    onClick={() => {
                      setActiveSubTab('shopping');
                      setSelectedSupplierFilter(supplier.id);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-800 bg-slate-100 hover:bg-amber-100 hover:text-amber-900 transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <span>Voir la commande</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================== SUPPLIER MODAL ===================== */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl relative text-slate-900">
            <button
              onClick={() => setIsSupplierModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">
              {editingSupplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'}
            </h3>

            <form onSubmit={handleSaveSupplier} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Nom de l'entreprise / Fournisseur *</label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Ex: Métro, France Boissons, Boulangerie..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Nom du contact / Commercial</label>
                  <input
                    type="text"
                    value={supContact}
                    onChange={(e) => setSupContact(e.target.value)}
                    placeholder="Ex: Marc Lefebvre"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Rayon / Catégorie</label>
                  <input
                    type="text"
                    value={supCategory}
                    onChange={(e) => setSupCategory(e.target.value)}
                    placeholder="Ex: Boissons, Viandes, Glaces..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Téléphone</label>
                  <input
                    type="tel"
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    placeholder="06 12 34 56 78"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Email commandes</label>
                  <input
                    type="email"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="commandes@fournisseur.fr"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Jours de livraison</label>
                  <input
                    type="text"
                    value={supDeliveryDays}
                    onChange={(e) => setSupDeliveryDays(e.target.value)}
                    placeholder="Ex: Mardi & Vendredi"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Franco de port (€)</label>
                  <input
                    type="number"
                    value={supMinOrder}
                    onChange={(e) => setSupMinOrder(e.target.value)}
                    placeholder="Ex: 200"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Notes &amp; Consignes particulières</label>
                <textarea
                  rows={2}
                  value={supNotes}
                  onChange={(e) => setSupNotes(e.target.value)}
                  placeholder="Ex: Code d'accès portail, commande avant 16h..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== SHOPPING ITEM MODAL ===================== */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl relative text-slate-900">
            <button
              onClick={() => setIsItemModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-700 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900">Ajouter à la liste de courses</h3>

            <form onSubmit={handleSaveShoppingItem} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Associer un produit Snack du catalogue (facultatif)</label>
                <select
                  value={itemProductId}
                  onChange={(e) => {
                    setItemProductId(e.target.value);
                    const sel = snackProducts.find((p) => p.id === e.target.value);
                    if (sel) {
                      setItemName(sel.name);
                      setItemUnit(getManualSupplyUnit(sel));
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 font-medium"
                >
                  <option value="">Sélectionner un produit ou paquet en réserve, ou saisir ci-dessous...</option>
                  {snackProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{' '}
                      {getSnackStockMode(p) === 'manual_supply'
                        ? `(Compté main : ${p.manualCount ?? 0} ${getManualSupplyUnit(p)})`
                        : `(Stock : ${p.stock ?? 0})`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Désignation de l'article *</label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Ex: Pains hot-dog, Canettes Fanta 33cl..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Fournisseur concerné</label>
                <select
                  value={itemSupplierId}
                  onChange={(e) => setItemSupplierId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400 font-medium"
                >
                  {suppliers.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Quantité nécessaire *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={itemQty}
                    onChange={(e) => setItemQty(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 font-mono font-bold px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700 block">Unité / Conditionnement</label>
                  <input
                    type="text"
                    value={itemUnit}
                    onChange={(e) => setItemUnit(e.target.value)}
                    placeholder="unités, cartons, packs..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700 block">Remarque ou spécificité</label>
                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="Ex: Prendre date longue, format 500g..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 px-3 py-2 rounded-lg focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  Ajouter à la liste
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
