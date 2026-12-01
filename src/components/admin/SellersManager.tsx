import React, { useState, useMemo } from 'react';
import { CompletedOrder } from '../../types';
import { computeOrderRevenueBreakdown } from '../../utils/orderRevenue';
import {
  UserCheck,
  Plus,
  Trash2,
  Check,
  Users,
  Receipt,
  AlertCircle,
} from 'lucide-react';

interface SellersManagerProps {
  sellers: string[];
  activeSeller: string;
  orders: CompletedOrder[];
  onUpdateSellers: (sellers: string[]) => void;
  onChangeActiveSeller: (seller: string) => void;
}

export const SellersManager: React.FC<SellersManagerProps> = ({
  sellers,
  activeSeller,
  orders,
  onUpdateSellers,
  onChangeActiveSeller,
}) => {
  const [newSellerName, setNewSellerName] = useState('');
  const [period, setPeriod] = useState<'today' | '7d' | 'all'>('today');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAddSeller = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSellerName.trim().slice(0, 60);
    if (!cleaned) return;

    const alreadyExists = sellers.some((s) => s.toLowerCase() === cleaned.toLowerCase());
    if (alreadyExists) {
      setErrorMsg('Ce vendeur figure déjà dans la liste.');
      return;
    }

    setErrorMsg('');
    const updated = [...sellers, cleaned];
    onUpdateSellers(updated);
    if (!activeSeller) {
      onChangeActiveSeller(cleaned);
    }
    setNewSellerName('');
  };

  const handleDeleteSeller = (nameToRemove: string) => {
    const updated = sellers.filter((s) => s !== nameToRemove);
    onUpdateSellers(updated);
    if (activeSeller === nameToRemove) {
      onChangeActiveSeller(updated[0] || '');
    }
  };

  const sellerStats = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

    const filteredOrders = orders.filter((o) => {
      if (o.isRefunded) return false;
      const ts = new Date(o.timestamp).getTime();
      if (period === 'today') return ts >= startOfToday;
      if (period === '7d') return ts >= sevenDaysAgo;
      return true;
    });

    const map = new Map<
      string,
      { seller: string; ordersCount: number; onSiteRevenue: number }
    >();

    // Ensure all configured sellers appear in the table even with 0 sales
    for (const s of sellers) {
      map.set(s, { seller: s, ordersCount: 0, onSiteRevenue: 0 });
    }

    for (const ord of filteredOrders) {
      const key = ord.sellerName?.trim() || 'Non renseigné';
      const current = map.get(key) || { seller: key, ordersCount: 0, onSiteRevenue: 0 };
      const breakdown = computeOrderRevenueBreakdown(ord);
      current.ordersCount += 1;
      current.onSiteRevenue += breakdown.onSitePaidTotal;
      map.set(key, current);
    }

    return Array.from(map.values()).sort((a, b) => b.onSiteRevenue - a.onSiteRevenue);
  }, [orders, sellers, period]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Vendeurs &amp; Équipe en Caisse
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gérez les prénoms de vos équipiers pour sélectionner le vendeur actif en 1 clic sur la
            caisse, l’imprimer sur les tickets et filtrer vos ventes par vendeur.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Active Seller & Team List */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Vendeur actif sur cet appareil</span>
            </h3>
            <p className="text-xs text-slate-500">
              Chaque appareil (tablette Snack, PC Billetterie, téléphone) conserve son propre
              vendeur actif sans dérégler les autres caisses.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              {sellers.map((seller) => {
                const isSelected = activeSeller === seller;
                return (
                  <button
                    key={seller}
                    type="button"
                    onClick={() => onChangeActiveSeller(seller)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 border-amber-500'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span>{seller}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => onChangeActiveSeller('')}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  !activeSeller
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                Aucun vendeur affiché
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Liste des vendeurs synchronisée ({sellers.length})</span>
            </h4>

            <form onSubmit={handleAddSeller} className="flex items-center gap-2">
              <input
                type="text"
                maxLength={60}
                value={newSellerName}
                onChange={(e) => {
                  setNewSellerName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Prénom ou poste (ex: Léa, Caisse Entrée...)"
                className="flex-1 min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={!newSellerName.trim()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Ajouter</span>
              </button>
            </form>

            {errorMsg && (
              <div className="text-xs text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {sellers.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">
                Aucun vendeur enregistré. Ajoutez un prénom ci-dessus pour l’afficher en caisse.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {sellers.map((seller) => (
                  <div
                    key={seller}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs bg-white hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-slate-900 truncate">{seller}</span>
                      {activeSeller === seller && (
                        <span className="text-[11px] text-emerald-700 font-semibold">
                          · Actif ici
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSeller(seller)}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer shrink-0"
                      title={`Supprimer ${seller}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Activity per Seller */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">
                Récapitulatif des encaissements par vendeur
              </h3>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
              {(
                [
                  { id: 'today', label: "Aujourd'hui" },
                  { id: '7d', label: '7 jours' },
                  { id: 'all', label: 'Tout' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    period === tab.id
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-3.5 font-bold">Vendeur</th>
                  <th className="py-2.5 px-3.5 font-bold text-right">Tickets validés</th>
                  <th className="py-2.5 px-3.5 font-bold text-right">Panier moyen</th>
                  <th className="py-2.5 px-3.5 font-bold text-right">CA encaissé sur place</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sellerStats.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Aucune vente enregistrée sur cette période.
                    </td>
                  </tr>
                ) : (
                  sellerStats.map((row) => {
                    const avg =
                      row.ordersCount > 0 ? row.onSiteRevenue / row.ordersCount : 0;
                    return (
                      <tr key={row.seller} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3.5 font-bold text-slate-900">
                          {row.seller}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                          {row.ordersCount}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-600">
                          {avg.toFixed(2).replace('.', ',')} €
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-extrabold tabular-nums text-emerald-700">
                          {row.onSiteRevenue.toFixed(2).replace('.', ',')} €
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
