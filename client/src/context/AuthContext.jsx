import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, onSessionExpired, refreshAccessToken, tokenStore, unwrap } from '@/lib/api';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState({ user: null, status: 'loading' });

  useEffect(() => {
    let active = true;
    refreshAccessToken()
      .then((data) => active && setState({ user: data.user, status: 'authenticated' }))
      .catch(() => active && setState({ user: null, status: 'unauthenticated' }));
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () =>
      onSessionExpired(() => {
        setState({ user: null, status: 'unauthenticated' });
        queryClient.clear();
      }),
    [queryClient],
  );

  const startSession = useCallback((data) => {
    tokenStore.set(data.accessToken);
    setState({ user: data.user, status: 'authenticated' });
    return data.user;
  }, []);

  const login = useCallback(
    async (credentials) => startSession(unwrap(await api.post('/auth/login', credentials))),
    [startSession],
  );

  const register = useCallback(
    async (input) => startSession(unwrap(await api.post('/auth/register', input))),
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      tokenStore.set(null);
      setState({ user: null, status: 'unauthenticated' });
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      ...state,
      isAuthenticated: state.status === 'authenticated',
      isStaff: state.user?.role === 'staff' || state.user?.role === 'admin',
      hasRole: (...roles) => Boolean(state.user && roles.includes(state.user.role)),
      login,
      register,
      logout,
    }),
    [state, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
