import { VatRateConfig } from '../types';

export const DEFAULT_VAT_RATES: VatRateConfig[] = [
  { 
    id: 'vat-10', 
    rate: 10, 
    label: 'Taux intermédiaire (10%) - Snacking chaud & consommation immédiate', 
    isDefault: true 
  },
  { 
    id: 'vat-55', 
    rate: 5.5, 
    label: 'Taux réduit (5,5%) - Boissons non alcoolisées sous emballage & billetterie parc', 
    isDefault: false 
  },
  { 
    id: 'vat-20', 
    rate: 20, 
    label: 'Taux standard (20%) - Boissons alcoolisées, confiseries emballées & souvenirs', 
    isDefault: false 
  },
  { 
    id: 'vat-21', 
    rate: 2.1, 
    label: 'Taux particulier (2,1%) - Presse & spectacles vivants', 
    isDefault: false 
  },
  { 
    id: 'vat-0', 
    rate: 0, 
    label: 'Exonéré de TVA (0%)', 
    isDefault: false 
  },
];

export const DEFAULT_SECURITY_CODE = '1234';
