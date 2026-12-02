import React, { useState } from 'react';
import {
  Download,
  Tablet,
  Share,
  PlusSquare,
  X,
  MoreVertical,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className,
  label = 'Installer App',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ||
          (isInstallable
            ? 'min-h-[36px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0 whitespace-nowrap'
            : 'min-h-[36px] px-2.5 py-1 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs shrink-0 whitespace-nowrap')
        }
        title="Installer l'application FERMYLAND sur cette tablette ou cet ordinateur"
      >
        <Download
          className={`w-3.5 h-3.5 shrink-0 ${isInstallable ? 'text-white' : 'text-emerald-600'}`}
        />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-5 pb-6 sm:p-6 shadow-2xl border border-slate-200 space-y-4 text-slate-900 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-700">
                  {isIOS ? <Tablet className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {isIOS
                      ? 'Installer FERMYLAND sur iPad'
                      : 'Installer FERMYLAND sur Android'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Synchronisée en direct avec votre PC et vos autres tablettes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>1.</strong> Touchez le bouton <strong>Partager</strong> (carré avec une flèche vers le haut) dans la barre de Safari.
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>2.</strong> Faites défiler puis touchez{' '}
                    <strong>« Sur l&apos;écran d&apos;accueil »</strong> puis <strong>Ajouter</strong>.
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <MoreVertical className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>1.</strong> Ouvrez l&apos;adresse du site dans{' '}
                    <strong>Google Chrome</strong> sur la tablette Android, puis touchez les{' '}
                    <strong>3 points (⋮)</strong> tout en haut à droite de Chrome.
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>2.</strong> Touchez <strong>« Installer l&apos;application »</strong> (ou{' '}
                    <strong>« Ajouter à l&apos;écran d&apos;accueil »</strong>) puis validez{' '}
                    <strong>Installer</strong>.
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
