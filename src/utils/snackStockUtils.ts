import { Product, SnackStockMode } from '../types';

export const MANUAL_SUPPLY_UNIT_PRESETS: string[] = [
  'paquets',
  'sacs',
  'cartons',
  'poches',
  'bacs',
  'bidons',
  'bouteilles',
  'unités',
];

/**
 * Résout le mode de gestion Snack d'un produit avec rétrocompatibilité complète
 * pour les articles déjà enregistrés dans Firestore :
 * - 'auto'          : Vendu en caisse + décompté automatiquement du stock (ou formule)
 * - 'no_stock'      : Vendu en caisse SANS aucun décompte de stock (ex: Barquette de frites, Crêpe, Café)
 * - 'manual_supply' : Paquet / matière première compté à la main hors caisse (ex: Paquets de frites)
 */
export function getSnackStockMode(product: Product): SnackStockMode {
  if (product.isFormula || product.isBundle) {
    return 'auto';
  }
  if (
    product.snackStockMode === 'auto' ||
    product.snackStockMode === 'no_stock' ||
    product.snackStockMode === 'manual_supply'
  ) {
    return product.snackStockMode;
  }

  // Rétrocompatibilité sur les anciens documents sans snackStockMode explicite
  if (product.trackStock !== false) {
    return 'auto';
  }

  if (
    product.id.startsWith('prod-manual-') ||
    (!product.isAvailable && (product.price ?? 0) === 0)
  ) {
    return 'manual_supply';
  }

  return 'no_stock';
}

export function isAutoTrackedSnackProduct(product: Product): boolean {
  return product.module === 'snack' && getSnackStockMode(product) === 'auto';
}

export function isNoStockPosSnackProduct(product: Product): boolean {
  return product.module === 'snack' && getSnackStockMode(product) === 'no_stock';
}

export function isManualSupplySnackProduct(product: Product): boolean {
  return product.module === 'snack' && getSnackStockMode(product) === 'manual_supply';
}

/**
 * Retourne vrai uniquement pour les références physiques réelles à suivre dans
 * l'Inventaire, les Arrivages et la Liste de courses :
 * - Articles unitaires suivis auto ('auto', hors formules/menus)
 * - Paquets & matières comptés à la main ('manual_supply', ex: Paquets de frites)
 * Exclut les billets immatériels ET les portions préparées ('no_stock', ex: Barquette de frites).
 */
export function isPhysicalInventorySnackProduct(product: Product): boolean {
  if (product.module === 'billetterie') return false;
  if (product.isBundle || product.isFormula) return false;
  const mode = getSnackStockMode(product);
  return mode === 'auto' || mode === 'manual_supply';
}

export function getManualSupplyUnit(product: Product): string {
  const trimmed = product.manualUnit?.trim();
  if (trimmed) return trimmed;
  return getSnackStockMode(product) === 'manual_supply' ? 'paquets' : 'unités';
}
