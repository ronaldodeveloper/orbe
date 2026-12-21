'use client';

import { createContext, useContext } from 'react';
import type { Brand, User } from '@/types';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  brands: Brand[];
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshBrands: () => Promise<Brand[]>;
  replaceBrand: (brand: Brand) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return context;
}
