import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { api, tokenStore, setUnauthorizedHandler } from '@/lib/api';

export type AppRole = 'admin' | 'editor' | 'visualizador';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: AppRole[];
  authProvider?: 'local' | 'soulmv';
  pending?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  hasRole: (role: AppRole) => boolean;
  hasAnyRole: (roles: AppRole[]) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    if (!tokenStore.getAccess()) {
      setUser(null);
      return;
    }
    try {
      const me = await api<AuthUser>('/auth/me');
      setUser(me);
    } catch {
      setUser(null);
      tokenStore.clear();
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    loadMe().finally(() => setLoading(false));
  }, [loadMe]);

  const signIn = useCallback(async (identifier: string, password: string) => {
    const res = await api<{
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
      authProvider: 'local' | 'soulmv';
    }>('/auth/login', {
      method: 'POST',
      body: { identifier, password },
      skipAuth: true,
    });
    tokenStore.set(res.accessToken, res.refreshToken);
    setUser({ ...res.user, authProvider: res.authProvider });
  }, []);

  const signOut = useCallback(async () => {
    const refresh = tokenStore.getRefresh();
    try {
      if (refresh) {
        await api('/auth/logout', { method: 'POST', body: { refreshToken: refresh } });
      }
    } catch {
      /* sem rede ainda, ignora */
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const value: AuthContextValue = {
    user,
    loading,
    signIn,
    signOut,
    hasRole: (role) => !!user?.roles.includes(role),
    hasAnyRole: (roles) => !!user?.roles.some((r) => roles.includes(r)),
    refreshUser: loadMe,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve estar dentro de AuthProvider');
  return ctx;
}
