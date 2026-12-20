import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';

type AppletFirebaseConfig = {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
};

let cachedAuth: Auth | null = null;
let initPromise: Promise<Auth | null> | null = null;

function createAuthFromConfig(cfg: AppletFirebaseConfig | null | undefined): Auth | null {
  const apiKey = cfg?.apiKey?.trim();
  const projectId = cfg?.projectId?.trim();
  if (!apiKey || !projectId) return null;

  const options: FirebaseOptions = {
    apiKey,
    authDomain: cfg?.authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: cfg?.storageBucket || `${projectId}.appspot.com`,
    messagingSenderId: cfg?.messagingSenderId || '',
    appId: cfg?.appId || '',
  };

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(options);
  return getAuth(app);
}

/**
 * Loads Firebase Web Auth configuration at runtime from the server endpoint
 * (/api/auth/firebase-config) so no API keys are ever statically bundled into dist/.
 */
export async function getFirebaseAuth(): Promise<Auth | null> {
  if (cachedAuth) return cachedAuth;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/auth/firebase-config');
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as {
          configured?: boolean;
          config?: AppletFirebaseConfig | null;
        };
        if (data?.configured && data.config) {
          cachedAuth = createAuthFromConfig(data.config);
          return cachedAuth;
        }
      }
    } catch {
      // Static-only host or offline; fall back to passcode authentication
    }
    return null;
  })();

  return initPromise;
}

export function getCachedFirebaseAuth(): Auth | null {
  return cachedAuth;
}

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
