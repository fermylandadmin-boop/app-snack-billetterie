import React from 'react';
import { FlaskConical, RotateCcw, Power } from 'lucide-react';

interface TestModeBannerProps {
  isActive: boolean;
  onResetSandbox: () => void;
  onExitTestMode: () => void;
}

export const TestModeBanner: React.FC<TestModeBannerProps> = ({
  isActive,
  onResetSandbox,
  onExitTestMode,
}) => {
  if (!isActive) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-amber-500 text-slate-950 border-b border-amber-600 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 z-50 select-none shadow-xs"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 rounded-lg bg-slate-950 text-amber-400 flex items-center justify-center shrink-0">
          <FlaskConical className="w-3.5 h-3.5" />
        </div>
        <div className="text-xs leading-tight min-w-0">
          <span className="font-black uppercase tracking-wide">Mode Test / Formation Actif</span>
          <span className="hidden md:inline font-semibold text-slate-900">
            {' '}
            · Aucune vente, entrée, modification de stock ni création n’est enregistrée dans vos vraies données
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        <button
          type="button"
          onClick={onResetSandbox}
          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-100/90 hover:bg-white text-slate-950 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border border-amber-700/25"
          title="Remettre toutes les données de démonstration à l'état initial sans quitter le mode test"
        >
          <RotateCcw className="w-3 h-3 shrink-0" />
          <span>Réinitialiser la démo</span>
        </button>

        <button
          type="button"
          onClick={onExitTestMode}
          className="min-h-[30px] px-3 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-[11px] font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          title="Désactiver le mode test et restaurer immédiatement vos vraies valeurs"
        >
          <Power className="w-3 h-3 text-amber-400 shrink-0" />
          <span>Quitter le mode test</span>
        </button>
      </div>
    </div>
  );
};
