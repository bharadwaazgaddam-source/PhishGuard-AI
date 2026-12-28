import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/authApi';

const DEMO_SESSION_STORAGE_KEY = 'phishguard_demo_analyst_session';

export const DEMO_ANALYST_USER = Object.freeze({
  id: 'demo-analyst',
  name: 'Demo Analyst',
  email: 'demo-analyst@phishguard.example',
  role: 'DEMO_ANALYST',
  isDemoSession: true,
});

const AuthContext = createContext(null);

/**
 * Determine whether Simulated Demo Mode is allowed.
 * Defaults to enabled in development/test and disabled in production (`PROD === true`)
 * unless explicitly overridden by `VITE_ENABLE_DEMO_MODE`.
 */
export function isDemoModeEnabled(env = import.meta.env) {
  const flag = env?.VITE_ENABLE_DEMO_MODE;
  if (typeof flag === 'string') {
    const normalized = flag.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return !Boolean(env?.PROD);
}

function readStoredDemoSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.isDemoSession === true) {
      return DEMO_ANALYST_USER;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredDemoSession(active) {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    if (active) {
      window.sessionStorage.setItem(
        DEMO_SESSION_STORAGE_KEY,
        JSON.stringify({ isDemoSession: true }),
      );
    } else {
      window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function extractUserFromResponse(data) {
  if (!data || typeof data !== 'object') return null;
  const candidate = data.user || data.data?.user || data;
  if (!candidate || typeof candidate !== 'object' || !candidate.email) {
    return null;
  }
  return {
    id: candidate.id || candidate._id || null,
    name: candidate.name || candidate.email,
    email: candidate.email,
    role: candidate.role || 'ANALYST',
    isDemoSession: false,
  };
}

export function AuthProvider({
  children,
  initialUser = undefined,
  demoModeEnabled = undefined,
}) {
  const isDemoModeAllowed =
    demoModeEnabled !== undefined ? Boolean(demoModeEnabled) : isDemoModeEnabled();

  const [user, setUser] = useState(() => {
    if (initialUser !== undefined) {
      return initialUser;
    }
    if (!isDemoModeAllowed) {
      writeStoredDemoSession(false);
      return null;
    }
    return readStoredDemoSession();
  });

  const [isHydrating, setIsHydrating] = useState(() => {
    if (initialUser !== undefined) return false;
    if (isDemoModeAllowed && readStoredDemoSession()) return false;
    return true;
  });
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    if (!isHydrating) return undefined;

    let cancelled = false;
    authApi
      .getCurrentUser()
      .then((data) => {
        if (cancelled) return;
        const resolved = extractUserFromResponse(data);
        setUser(resolved);
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) {
          setIsHydrating(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isHydrating]);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const enterDemoMode = useCallback(() => {
    if (!isDemoModeAllowed) {
      setAuthError('Demo Analyst Mode is disabled in this environment.');
      return null;
    }
    setAuthError(null);
    writeStoredDemoSession(true);
    setUser(DEMO_ANALYST_USER);
    return DEMO_ANALYST_USER;
  }, [isDemoModeAllowed]);

  const loginUser = useCallback(async ({ email, password }) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const data = await authApi.login({ email, password });
      const resolvedUser = extractUserFromResponse(data);
      if (!resolvedUser) {
        const message =
          'Backend authentication endpoint returned an unexpected response.';
        setAuthError(message);
        throw new Error(message);
      }
      writeStoredDemoSession(false);
      setUser(resolvedUser);
      return resolvedUser;
    } catch (err) {
      const message =
        err?.message ||
        'Unable to sign in. The backend authentication service may be unavailable.';
      setAuthError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const registerUser = useCallback(async ({ name, email, password }) => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const data = await authApi.register({ name, email, password });
      const resolvedUser = extractUserFromResponse(data);
      if (!resolvedUser) {
        const message =
          'Backend registration endpoint returned an unexpected response.';
        setAuthError(message);
        throw new Error(message);
      }
      writeStoredDemoSession(false);
      setUser(resolvedUser);
      return resolvedUser;
    } catch (err) {
      const message =
        err?.message ||
        'Unable to register. The backend authentication service may be unavailable.';
      setAuthError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logoutUser = useCallback(async () => {
    setAuthError(null);
    const wasDemo = Boolean(user?.isDemoSession);
    writeStoredDemoSession(false);
    setUser(null);

    if (!wasDemo) {
      try {
        await authApi.logout();
      } catch {
        // Local session state is already cleared
      }
    }
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isDemoSession: Boolean(user?.isDemoSession),
      isDemoModeAllowed,
      isHydrating,
      isLoading,
      authError,
      loginUser,
      registerUser,
      enterDemoMode,
      logoutUser,
      clearError,
    }),
    [
      user,
      isDemoModeAllowed,
      isHydrating,
      isLoading,
      authError,
      loginUser,
      registerUser,
      enterDemoMode,
      logoutUser,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
