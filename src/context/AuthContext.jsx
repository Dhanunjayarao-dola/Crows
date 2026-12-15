import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as adapter from '../lib/dataAdapter';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const backendStatus = useMemo(() => adapter.getBackendStatus(), []);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const session = await adapter.getCurrentSession();
      setUser(session?.user || null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (creds) => {
    const session = await adapter.loginWithEmail(creds);
    setUser(session?.user || null);
    return session;
  }, []);

  const register = useCallback(async (payload) => {
    return adapter.registerWithEmail(payload);
  }, []);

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
    return adapter.completePasswordReset(payload);
  }, []);

  const updateProfile = useCallback(
    async (updates) => {
      if (!user) throw new Error('Not authenticated');
      const updated = await adapter.updateStudentProfile(user.id, updates);
      if (updated) setUser(updated);
      return updated;
    },
    [user]
  );

  const logout = useCallback(async () => {
    await adapter.logout();
    setUser(null);
  }, []);

  const deleteAccount = useCallback(
    async (confirmationEmail) => {
      if (!user) throw new Error('Not authenticated');
      const res = await adapter.deleteOwnAccount(user.id, confirmationEmail);
      setUser(null);
      return res;
    },
    [user]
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
