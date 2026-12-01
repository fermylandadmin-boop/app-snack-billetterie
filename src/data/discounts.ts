import { PredefinedDiscount } from '../types';

export const DEFAULT_DISCOUNTS: PredefinedDiscount[] = [
  { 
    id: 'disc-staff', 
    name: 'Personnel & Équipe', 
    type: 'percent', 
    value: 20, 
    isEnabled: true 
  },
  { 
    id: 'disc-ce', 
    name: 'Comité d\'Entreprise (CE)', 
    type: 'percent', 
    value: 15, 
    isEnabled: true 
  },
  { 
    id: 'disc-partenaire', 
    name: 'Partenaire & Pass Saison', 
    type: 'percent', 
    value: 10, 
    isEnabled: true 
  },
  { 
    id: 'disc-geste-2', 
    name: 'Geste Commercial 2 €', 
    type: 'fixed', 
    value: 2.00, 
    isEnabled: true 
  },
  { 
    id: 'disc-geste-5', 
    name: 'Geste Commercial 5 €', 
    type: 'fixed', 
    value: 5.00, 
    isEnabled: true 
  },
  { 
    id: 'disc-offert', 
    name: 'Offert / Gratuité', 
    type: 'percent', 
    value: 100, 
    isEnabled: true 
  },
];
