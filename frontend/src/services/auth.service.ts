import type { AuthPayload, User } from '@/types';
import { API_URL, apiFetch, setAccessToken } from './api';

// Evita duas rotações simultâneas do refresh token (StrictMode, múltiplos listeners).
// O backend invalida todas as sessões quando detecta reuso de um refresh token já rotacionado.
let restoreInFlight: Promise<AuthPayload | null> | null = null;

export const authService = {
  async login(email: string, password: string): Promise<AuthPayload> {
    const payload = await apiFetch<AuthPayload>('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
    setAccessToken(payload.accessToken);
    return payload;
  },

  /** Tenta restaurar a sessão a partir do cookie HttpOnly de refresh. */
  restoreSession(): Promise<AuthPayload | null> {
    if (restoreInFlight) return restoreInFlight;
    restoreInFlight = (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          setAccessToken(null);
          return null;
        }
        const payload = (await response.json()) as AuthPayload;
        setAccessToken(payload.accessToken);
        return payload;
      } catch {
        setAccessToken(null);
        return null;
      } finally {
        restoreInFlight = null;
      }
    })();
    return restoreInFlight;
  },

  async logout(): Promise<void> {
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' });
    } finally {
      setAccessToken(null);
    }
  },

  async me(): Promise<User> {
    const payload = await apiFetch<{ user: User }>('/auth/me');
    return payload.user;
  },
};
