import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, doc, getDocFromServer, setDoc } from 'firebase/firestore';

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

// Safely load firebase-applet-config.json if present (e.g., in AI Studio or committed to Git),
// without breaking Vite builds on Render/GitHub when the file is excluded during export.
const configModules = import.meta.glob<FirebaseAppletConfig>(
  '../firebase-applet-config.json',
  { eager: true, import: 'default' }
);
const fileConfig = configModules['../firebase-applet-config.json'];

const resolvedProjectId =
  fileConfig?.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID || 'caisse-non-configuree';
const resolvedDatabaseId =
  fileConfig?.firestoreDatabaseId || import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '';

const firebaseConfig = {
  projectId: resolvedProjectId,
  appId:
    fileConfig?.appId || import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:000000000000',
  apiKey:
    fileConfig?.apiKey ||
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyPlaceholderKeyReplaceInRenderEnv00',
  authDomain:
    fileConfig?.authDomain ||
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    `${resolvedProjectId}.firebaseapp.com`,
  storageBucket:
    fileConfig?.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId:
    fileConfig?.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  measurementId: fileConfig?.measurementId || '',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firestore with the provisioned database ID (when provided) and ignoreUndefinedProperties
export const db = resolvedDatabaseId
  ? initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
      },
      resolvedDatabaseId
    )
  : initializeFirestore(app, {
      ignoreUndefinedProperties: true,
    });

// Initialize Auth
export const auth = getAuth(app);

export const FIREBASE_CONFIG_SUMMARY = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: resolvedDatabaseId || '(default)',
  authDomain: firebaseConfig.authDomain,
  apiKey: firebaseConfig.apiKey,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface ConnectionDiagnosticResult {
  ok: boolean;
  errorCode?: string;
  errorMessage?: string;
}

type FirestoreErrorListener = (errorInfo: FirestoreErrorInfo | null) => void;
const errorListeners = new Set<FirestoreErrorListener>();
let lastFirestoreError: FirestoreErrorInfo | null = null;

export function subscribeToFirestoreErrors(listener: FirestoreErrorListener): () => void {
  errorListeners.add(listener);
  listener(lastFirestoreError);
  return () => {
    errorListeners.delete(listener);
  };
}

export function clearLastFirestoreError(): void {
  if (lastFirestoreError !== null) {
    lastFirestoreError = null;
    errorListeners.forEach((l) => l(null));
  }
}

export function getHumanReadableFirestoreError(rawError: string): string {
  const lower = rawError.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Accès refusé par les règles de sécurité Firestore (permission-denied).';
  }
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Quota quotidien gratuit Firestore atteint (réinitialisé le lendemain).';
  }
  if (lower.includes('the client is offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Connexion Internet ou serveur Firebase momentanément indisponible.';
  }
  if (lower.includes('not-found') && lower.includes('database')) {
    return 'Base de données Cloud Firestore introuvable sur ce projet.';
  }
  return rawError;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };

  lastFirestoreError = errInfo;
  errorListeners.forEach((l) => l(errInfo));

  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

// Strict live connection test against Firestore server (does NOT mask permission-denied)
export async function testFirestoreConnection(writeHeartbeat: boolean = false): Promise<ConnectionDiagnosticResult> {
  try {
    await getDocFromServer(doc(db, 'system', 'connection_test'));
    if (writeHeartbeat) {
      await setDoc(doc(db, 'system', 'connection_test'), {
        ping: new Date().toISOString(),
      });
    }
    clearLastFirestoreError();
    return { ok: true };
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message : String(error);

    if (msg.includes('the client is offline') || code === 'unavailable') {
      console.error('Please check your Firebase configuration.');
    }

    return {
      ok: false,
      errorCode: code || 'firestore_error',
      errorMessage: getHumanReadableFirestoreError(msg),
    };
  }
}
