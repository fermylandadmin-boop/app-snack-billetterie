import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from '../firebase';

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send'];

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
// Prompt account selection so the user can pick their dedicated POS Gmail mailbox
provider.setCustomParameters({ prompt: 'select_account' });

export interface GmailAuthState {
  user: User | null;
  hasToken: boolean;
  email: string | null;
}

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token strictly in memory (never in localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

type GmailAuthListener = (state: GmailAuthState) => void;
const listeners = new Set<GmailAuthListener>();

function notifyListeners() {
  const currentUser = auth.currentUser;
  const state: GmailAuthState = {
    user: currentUser,
    hasToken: Boolean(cachedAccessToken),
    email: currentUser?.email ?? null,
  };
  listeners.forEach((listener) => listener(state));
}

let firebaseListenerInitialized = false;

export const initGmailAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  if (!firebaseListenerInitialized) {
    firebaseListenerInitialized = true;
    onAuthStateChanged(auth, (user: User | null) => {
      if (!user) {
        cachedAccessToken = null;
      } else if (!cachedAccessToken && !isSigningIn) {
        cachedAccessToken = null;
      }
      notifyListeners();
    });
  }

  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const subscribeToGmailAuth = (listener: GmailAuthListener): (() => void) => {
  initGmailAuth();
  listeners.add(listener);
  listener({
    user: auth.currentUser,
    hasToken: Boolean(cachedAccessToken),
    email: auth.currentUser?.email ?? null,
  });
  return () => {
    listeners.delete(listener);
  };
};

// Must be called from a button click or user interaction
export const googleSignInForGmail = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Impossible d'obtenir le jeton d'envoi Gmail depuis Google.");
    }

    cachedAccessToken = credential.accessToken;
    notifyListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error) {
    console.error('Gmail sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getGmailAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearGmailAccessToken = () => {
  cachedAccessToken = null;
  notifyListeners();
};

export const getConnectedGmailEmail = (): string | null => {
  if (!cachedAccessToken) return null;
  return auth.currentUser?.email ?? null;
};

export const logoutGmail = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  notifyListeners();
};
