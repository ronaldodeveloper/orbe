'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AuthContext, type AuthContextValue, type AuthStatus } from '@/hooks/use-auth';
import { onSessionExpired, setAccessToken } from '@/services/api';
import { authService } from '@/services/auth.service';
import { brandsService } from '@/services/brands.service';
import { sortBrands } from '@/lib/brand';
import type { Brand, User } from '@/types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);

  const loadBrands = useCallback(async (): Promise<Brand[]> => {
    try {
      const list = sortBrands(await brandsService.list());
      setBrands(list);
      return list;
    } catch {
      setBrands([]);
      return [];
    }
  }, []);

  // Bootstrap: tenta restaurar a sessão pelo cookie HttpOnly de refresh.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const payload = await authService.restoreSession();
      if (cancelled) return;
      if (!payload) {
        setUser(null);
        setBrands([]);
        setStatus('unauthenticated');
        return;
      }
      setUser(payload.user);
      setStatus('authenticated');
      void loadBrands();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadBrands]);

  // Quando o refresh automático falha (sessão expirada/revogada), volta para o login.
  useEffect(
    () =>
      onSessionExpired(() => {
        setAccessToken(null);
        setUser(null);
        setBrands([]);
        setStatus('unauthenticated');
      }),
    [],
  );

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const payload = await authService.login(email, password);
      setUser(payload.user);
      setStatus('authenticated');
      void loadBrands();
      return payload.user;
    },
    [loadBrands],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setBrands([]);
      setStatus('unauthenticated');
    }
  }, []);

  const replaceBrand = useCallback((brand: Brand) => {
    setBrands((current) => {
      const exists = current.some((item) => item.id === brand.id);
      return sortBrands(exists ? current.map((item) => (item.id === brand.id ? brand : item)) : [...current, brand]);
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, brands, login, logout, refreshBrands: loadBrands, replaceBrand }),
    [status, user, brands, login, logout, loadBrands, replaceBrand],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
