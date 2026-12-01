import React, { useState } from 'react';
import { Check, LogOut, Loader2, ShieldCheck } from 'lucide-react';
import { GmailAuthState, googleSignInForGmail, logoutGmail } from '../../services/gmailAuth';

interface GoogleGmailConnectButtonProps {
  gmailState: GmailAuthState;
  compact?: boolean;
  onConnected?: (email: string) => void;
  onError?: (message: string) => void;
}

export const GoogleGmailConnectButton: React.FC<GoogleGmailConnectButtonProps> = ({
  gmailState,
  compact = false,
  onConnected,
  onError,
}) => {
  const [isConnecting, setIsConnecting] = useState(false);

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const res = await googleSignInForGmail();
      if (res?.user?.email && onConnected) {
        onConnected(res.user.email);
      }
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const hostname =
        typeof window !== 'undefined' ? window.location.hostname : 'votre-site.onrender.com';
      let friendlyMsg = 'Connexion Google interrompue ou bloquée par le navigateur.';
      if (rawMsg.includes('unauthorized-domain')) {
        friendlyMsg = `Domaine non autorisé dans Firebase (${hostname}). Ouvrez console.firebase.google.com > votre projet > Authentication > Settings (Paramètres) > Authorized domains (Domaines autorisés) > cliquez sur « Add domain » et ajoutez exactement : ${hostname}`;
      } else if (
        rawMsg.includes('popup-closed-by-user') ||
        rawMsg.includes('access_denied') ||
        rawMsg.includes('cancelled-popup-request')
      ) {
        friendlyMsg =
          "Connexion annulée ou bloquée par Google. Si Google a affiché « Erreur 403 : access_denied (L'appli est en cours de test) », suivez les 3 étapes ci-dessous pour autoriser votre adresse Gmail en 20 secondes.";
      } else if (rawMsg.includes('popup-blocked')) {
        friendlyMsg =
          'La fenêtre de connexion Google a été bloquée par votre navigateur. Autorisez les pop-ups pour ce site puis réessayez.';
      } else if (err instanceof Error && err.message) {
        friendlyMsg = err.message;
      }
      onError?.(friendlyMsg);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await logoutGmail();
  };

  if (gmailState.hasToken && gmailState.email) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 text-xs">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span className="font-bold text-emerald-900">
          Gmail connecté : <span className="font-mono">{gmailState.email}</span>
        </span>
        <button
          type="button"
          onClick={handleConnect}
          disabled={isConnecting}
          className="px-2 py-0.5 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-800 transition-colors cursor-pointer"
          title="Changer de compte Gmail"
        >
          Changer
        </button>
        <button
          type="button"
          onClick={handleDisconnect}
          className="p-1 rounded-lg hover:bg-rose-100 text-slate-500 hover:text-rose-700 transition-colors cursor-pointer"
          title="Déconnecter ce compte Gmail"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleConnect}
      disabled={isConnecting}
      className={`inline-flex items-center justify-center gap-2.5 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 border border-slate-300 rounded-full font-semibold transition-all shadow-2xs cursor-pointer disabled:opacity-60 ${
        compact ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-xs'
      }`}
    >
      {isConnecting ? (
        <Loader2 className="w-4 h-4 animate-spin text-slate-600 shrink-0" />
      ) : (
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          className="w-4 h-4 shrink-0 block"
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      )}
      <span>
        {gmailState.email && !gmailState.hasToken
          ? `Reconnecter Gmail (${gmailState.email})`
          : 'Sign in with Google (Relier Gmail)'}
      </span>
      {gmailState.hasToken && <Check className="w-3.5 h-3.5 text-emerald-600" />}
    </button>
  );
};
