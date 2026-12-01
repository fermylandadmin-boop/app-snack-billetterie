import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, X, Delete, Eye, EyeOff, Lock, ArrowRight, AlertCircle } from 'lucide-react';

interface AdminPinModalProps {
  isOpen: boolean;
  securityCode: string;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  subtitle?: string;
  submitLabel?: string;
}

export const AdminPinModal: React.FC<AdminPinModalProps> = ({
  isOpen,
  securityCode,
  onClose,
  onSuccess,
  title = 'Accès Administration',
  subtitle = 'Saisissez le code PIN responsable',
  submitLabel = 'Déverrouiller',
}) => {
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPinInput('');
      setErrorMessage(null);
      setShowPin(false);
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const verifyPin = (candidate: string) => {
    const cleanCandidate = candidate.trim();
    const expected = (securityCode || '1234').trim();

    if (!cleanCandidate) {
      setErrorMessage('Veuillez saisir le code PIN responsable.');
      return;
    }

    if (cleanCandidate === expected) {
      setPinInput('');
      setErrorMessage(null);
      onSuccess();
    } else {
      setErrorMessage('Code PIN responsable incorrect.');
      setPinInput('');
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyPin(pinInput);
  };

  const handleDigitClick = (digit: string) => {
    if (pinInput.length >= 8) return;
    setErrorMessage(null);
    setPinInput((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setErrorMessage(null);
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setErrorMessage(null);
    setPinInput('');
    inputRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-sm w-full p-5 sm:p-6 shadow-2xl border border-slate-200 text-slate-900 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                {title}
              </h3>
              <p className="text-xs text-slate-500">
                {subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form + Input */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="relative">
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              <KeyRound className="w-4 h-4" />
            </div>
            <input
              ref={inputRef}
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pinInput}
              onChange={(e) => {
                setErrorMessage(null);
                setPinInput(e.target.value);
              }}
              placeholder="••••"
              className={`w-full min-h-[50px] bg-slate-50 border rounded-2xl pl-10 pr-11 py-2.5 text-center font-mono text-xl font-black tracking-[0.3em] text-slate-900 focus:outline-none transition-colors tabular-nums ${
                errorMessage
                  ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500'
                  : 'border-slate-200 focus:border-amber-400 focus:bg-white'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors cursor-pointer"
              title={showPin ? 'Masquer le code' : 'Afficher le code'}
            >
              {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Touch Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigitClick(digit)}
                className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-amber-200 text-slate-900 font-mono text-lg font-extrabold border border-slate-200/80 transition-colors cursor-pointer tabular-nums active:scale-95"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              onClick={handleClear}
              className="min-h-[52px] rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-bold border border-slate-200 transition-colors cursor-pointer active:scale-95"
            >
              Effacer
            </button>

            <button
              type="button"
              onClick={() => handleDigitClick('0')}
              className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 active:bg-amber-200 text-slate-900 font-mono text-lg font-extrabold border border-slate-200/80 transition-colors cursor-pointer tabular-nums active:scale-95"
            >
              0
            </button>

            <button
              type="button"
              onClick={handleBackspace}
              className="min-h-[52px] rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
              aria-label="Corriger le dernier chiffre"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>

          {/* Submit & Cancel */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Annuler
            </button>

            <button
              type="submit"
              disabled={pinInput.trim().length === 0}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-95"
            >
              <span>{submitLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
