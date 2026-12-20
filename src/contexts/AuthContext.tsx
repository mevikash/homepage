import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { getCachedFirebaseAuth, getFirebaseAuth, googleAuthProvider } from '../lib/firebase.ts';

export interface AdminProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  mfaEnabled?: boolean;
  passkeyCredentials?: Array<{ id: string; label: string; createdAt: string; publicKeyHint: string }>;
}

interface AuthStatus {
  googleAuthConfigured: boolean;
  hasEnvPasscode: boolean;
  needsPasscodeBootstrap: boolean;
  passcodeEnabled: boolean;
}

interface AuthContextValue {
  admin: AdminProfile | null;
  loading: boolean;
  authStatus: AuthStatus | null;
  backendUnavailable: boolean;
  authError: string | null;
  getToken: () => Promise<string | null>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  signInWithGoogle: () => Promise<void>;
  signInWithPasscode: (passcode: string) => Promise<void>;
  claimFirstRunPasscode: (params: { email?: string; displayName?: string; passcode: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BACKEND_UNREACHABLE_MSG =
  'The backend API is unreachable at this URL (received HTML instead of JSON). Open /admin on your running full-stack server (AI Studio, Cloud Run, or Docker) rather than a static-only host such as GitHub Pages.';

async function parseJsonSafe<T = Record<string, unknown>>(
  res: Response
): Promise<{ data: T | null; isJson: boolean }> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text().catch(() => '');
  if (!text) return { data: null, isJson: contentType.includes('application/json') };
  try {
    return { data: JSON.parse(text) as T, isJson: true };
  } catch {
    return { data: null, isJson: false };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Strictly in-memory token storage (never localStorage / sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      const { data, isJson } = await parseJsonSafe<AuthStatus>(res);
      if (res.ok && isJson && data) {
        setAuthStatus(data);
        setBackendUnavailable(false);
      } else if (!isJson) {
        setBackendUnavailable(true);
      }
    } catch {
      setBackendUnavailable(true);
    }
  }, []);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (sessionTokenRef.current) {
      return sessionTokenRef.current;
    }
    const fbAuth = getCachedFirebaseAuth();
    const fbUser = fbAuth?.currentUser;
    if (fbUser) {
      return fbUser.getIdToken();
    }
    return null;
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, init?: RequestInit): Promise<T> => {
      const token = await getToken();
      const headers = new Headers(init?.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...init, headers });
      const { data, isJson } = await parseJsonSafe<T & { error?: string }>(res);
      if (!isJson) {
        throw new Error(BACKEND_UNREACHABLE_MSG);
      }
      if (!res.ok) {
        const message = data?.error || `Request failed (${res.status})`;
        throw new Error(message);
      }
      return (data ?? ({} as T)) as T;
    },
    [getToken]
  );

  useEffect(() => {
    void refreshStatus();

    let active = true;
    let unsubscribe: (() => void) | null = null;

    void getFirebaseAuth().then((fbAuth) => {
      if (!active) return;
      if (!fbAuth) {
        setLoading(false);
        return;
      }

      unsubscribe = onAuthStateChanged(fbAuth, async (fbUser) => {
        if (fbUser && !sessionTokenRef.current) {
          try {
            const idToken = await fbUser.getIdToken();
            const res = await fetch('/api/auth/me', {
              headers: { Authorization: `Bearer ${idToken}` },
            });
            const { data, isJson } = await parseJsonSafe<{ admin: AdminProfile }>(res);
            if (res.ok && isJson && data?.admin) {
              setAdmin(data.admin);
            }
          } catch {
            // Wait for explicit sign-in
          }
        }
        setLoading(false);
      });
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refreshStatus]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const fbAuth = await getFirebaseAuth();
    if (!fbAuth) {
      const msg = 'Google sign-in is not configured on this host. Use Administrator Passcode instead.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      const result = await signInWithPopup(fbAuth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      sessionTokenRef.current = null;
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const { data, isJson } = await parseJsonSafe<{ admin?: AdminProfile; error?: string }>(res);
      if (!isJson) {
        throw new Error(BACKEND_UNREACHABLE_MSG);
      }
      if (!res.ok || !data?.admin) {
        throw new Error(data?.error || 'Unable to authorize Google account.');
      }
      setAdmin(data.admin);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(message);
      throw err;
    }
  }, []);

  const signInWithPasscode = useCallback(async (passcode: string) => {
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const { data, isJson } = await parseJsonSafe<{
        token?: string;
        admin?: AdminProfile;
        error?: string;
      }>(res);
      if (!isJson) {
        throw new Error(BACKEND_UNREACHABLE_MSG);
      }
      if (!res.ok || !data?.token || !data?.admin) {
        throw new Error(data?.error || 'Authentication failed.');
      }
      sessionTokenRef.current = data.token;
      setAdmin(data.admin);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(message);
      throw err;
    }
  }, []);

  const claimFirstRunPasscode = useCallback(
    async (params: { email?: string; displayName?: string; passcode: string }) => {
      setAuthError(null);
      try {
        const res = await fetch('/api/auth/bootstrap-passcode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        const { data, isJson } = await parseJsonSafe<{
          token?: string;
          admin?: AdminProfile;
          error?: string;
        }>(res);
        if (!isJson) {
          throw new Error(BACKEND_UNREACHABLE_MSG);
        }
        if (!res.ok || !data?.token || !data?.admin) {
          throw new Error(data?.error || 'Unable to claim admin passcode.');
        }
        sessionTokenRef.current = data.token;
        setAdmin(data.admin);
        await refreshStatus();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Admin setup failed.';
        setAuthError(message);
        throw err;
      }
    },
    [refreshStatus]
  );

  const logout = useCallback(async () => {
    try {
      const token = await getToken();
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => undefined);
      }
      const fbAuth = getCachedFirebaseAuth();
      if (fbAuth?.currentUser) {
        await firebaseSignOut(fbAuth);
      }
    } finally {
      sessionTokenRef.current = null;
      setAdmin(null);
    }
  }, [getToken]);

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        authStatus,
        backendUnavailable,
        authError,
        getToken,
        apiFetch,
        signInWithGoogle,
        signInWithPasscode,
        claimFirstRunPasscode,
        logout,
        refreshStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
