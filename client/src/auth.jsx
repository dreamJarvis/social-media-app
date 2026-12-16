import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';

import { ME } from './graphql.js';
import { tokenStore } from './lib/api.js';
import { UNAUTHENTICATED_EVENT } from './lib/apollo.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const client = useApolloClient();
  const [token, setToken] = useState(() => tokenStore.get());
  const { data, loading, error, refetch } = useQuery(ME, { skip: !token, fetchPolicy: 'cache-first' });
  const me = token ? (data?.me ?? null) : null;

  const logout = useCallback(async () => {
    tokenStore.clear();
    setToken(null);
    await client.clearStore();
  }, [client]);

  const login = useCallback(
    async (newToken) => {
      tokenStore.set(newToken);
      await client.clearStore(); // never show data from a previous session
      setToken(newToken);
    },
    [client],
  );

  // A stored token the server no longer accepts (expired / secret rotated).
  useEffect(() => {
    if (token && !loading && data && data.me === null) logout();
  }, [token, loading, data, logout]);

  useEffect(() => {
    const onUnauthenticated = () => logout();
    window.addEventListener(UNAUTHENTICATED_EVENT, onUnauthenticated);
    return () => window.removeEventListener(UNAUTHENTICATED_EVENT, onUnauthenticated);
  }, [logout]);

  let status = 'anonymous';
  if (token) {
    if (me) status = 'authenticated';
    else if (error && !data) status = 'error';
    else status = 'loading';
  }

  const value = useMemo(
    () => ({ me, status, login, logout, retry: () => refetch() }),
    [me, status, login, logout, refetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
