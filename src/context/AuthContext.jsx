import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, takeInitialRecovery } from '../lib/supabase';
import * as adapter from '../lib/dataAdapter';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const backendStatus = useMemo(() => adapter.getBackendStatus(), []);

  const generation = useRef(0);
  const [authError, setAuthError] = useState('');
  const [recoveryUserId, setRecoveryUserId] = useState(null);

  const refreshSession = useCallback(async () => {
    const request = ++generation.current;
    try {
      const session = await adapter.getCurrentSession();
      if (request !== generation.current) return;
      setAuthError('');
      setUser(session?.user || null);
      setRecoveryUserId(id => id === session?.user.id ? id : null);
      return session;
    } catch {
      if (request !== generation.current) return;
      setUser(null);
      setRecoveryUserId(null);
      setAuthError('Session unavailable. Check your connection, email verification and account status.');
    } finally {
      if (request === generation.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let pending;
    let expiry;
    function invalidate() {
      generation.current++;
      setUser(null);
      setRecoveryUserId(null);
      setIsLoading(false);
    }
    const listener = supabase?.auth.onAuthStateChange((event, session) => {
      clearTimeout(pending);
      clearTimeout(expiry);
      if (event === 'SIGNED_OUT' || !session) {
        invalidate();
        return;
      }
      generation.current++;
      if (event === 'PASSWORD_RECOVERY') setRecoveryUserId(session.user.id);
      if (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY') {
        setUser(old => old?.id === session.user.id ? old : null);
      }
      // Leave the Supabase auth callback before making any more SDK calls.
      pending = setTimeout(refreshSession, 0);
      if (session.expires_at) {
        expiry = setTimeout(() => {
          invalidate();
          refreshSession();
        }, Math.max(0, session.expires_at * 1000 - Date.now()));
      }
    });
    const earlyRecovery = takeInitialRecovery();
    if (earlyRecovery) setRecoveryUserId(earlyRecovery);
    refreshSession();
    const poll = supabase && setInterval(refreshSession, 60000);
    if (supabase) window.addEventListener('focus', refreshSession);
    return () => {
      generation.current++;
      listener?.data.subscription.unsubscribe();
      clearTimeout(pending);
      clearTimeout(expiry);
      clearInterval(poll);
      window.removeEventListener('focus', refreshSession);
    };
  }, [refreshSession]);

  const login = useCallback(async (creds) => {
    const session = await adapter.loginWithEmail(creds);
    if (!session?.user) throw new Error('Sign in failed.');
    if (!supabase) setUser(session.user);
    else await refreshSession();
    return session;
  }, [refreshSession]);

  const register = useCallback(async (payload) => {
    const result = await adapter.registerWithEmail(payload);
    if (!result.requiresVerification) await refreshSession();
    return result;
  }, [refreshSession]);

  const verifyEmail = useCallback(async (payload) => {
    const res = await adapter.verifyEmail(payload);
    if (res.user) {
      setUser(res.user);
    } else {
      await refreshSession();
    }
    return res;
  }, [refreshSession]);

  const loginAsDevSample = useCallback(async (sampleUserId) => {
    const session = await adapter.loginAsDevSample(sampleUserId);
    setUser(session?.user || null);
    return session;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    return adapter.signInWithGoogle();
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    return adapter.requestPasswordReset(email);
  }, []);

  const completePasswordReset = useCallback(async (payload) => {
    const result = await adapter.completePasswordReset({ ...payload, recoveryUserId });
    setRecoveryUserId(null);
    return result;
  }, [recoveryUserId]);

  const updateProfile = useCallback(
    async (updates) => {
      if (!user) throw new Error('Not authenticated');
      const updated = await adapter.updateStudentProfile(user.id, updates);
      if (updated) setUser(previous => previous?.id === updated.id ? updated : previous);
      return updated;
    },
    [user]
  );

  const logout = useCallback(async () => {
    await adapter.logout();
    generation.current++;
    setRecoveryUserId(null);
    setUser(null);
  }, []);

  const deleteAccount = useCallback(
    async (confirmationEmail) => {
      if (!user) throw new Error('Not authenticated');
      try {
        const res = await adapter.deleteOwnAccount(user.id, confirmationEmail);
        generation.current++;
        setUser(null);
        return res;
      } catch (error) {
        await refreshSession();
        throw error;
      }
    },
    [user, refreshSession]
  );

  const hasRole = useCallback(
    (roleCode) => Boolean(user?.roles?.includes(roleCode)),
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      isLoading,
      backendStatus,
      authError,
      recoveryUserId,
      isAuthenticated: Boolean(user),
      login,
      register,
      verifyEmail,
      loginAsDevSample,
      signInWithGoogle,
      requestPasswordReset,
      completePasswordReset,
      updateProfile,
      logout,
      deleteAccount,
      refreshSession,
      hasRole,
    }),
    [
      user,
      isLoading,
      backendStatus,
      authError,
      recoveryUserId,
      login,
      register,
      verifyEmail,
      loginAsDevSample,
      signInWithGoogle,
      requestPasswordReset,
      completePasswordReset,
      updateProfile,
      logout,
      deleteAccount,
      refreshSession,
      hasRole,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
