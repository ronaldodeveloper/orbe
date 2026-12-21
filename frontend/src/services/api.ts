import type { ApiErrorBody } from '@/types';

const PROD_API_URL = 'https://orbe-backend.vercel.app/api';
const DEV_API_URL = 'http://localhost:3333/api';

/**
 * Resolve a URL base da API.
 * - `NEXT_PUBLIC_API_URL` é embutida no build; se apontar para localhost em
 *   produção (ex.: valor copiado do .env.local), é ignorada.
 * - Se a URL configurada não tiver caminho (ex.: https://api.exemplo.com),
 *   assume o prefixo `/api` usado pelo backend.
 */
function resolveApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  const isProduction = process.env.NODE_ENV === 'production';

  if (configured) {
    let normalized = configured.replace(/\/+$/, '');
    try {
      const parsed = new URL(normalized);
      if (parsed.pathname === '' || parsed.pathname === '/') {
        normalized = `${parsed.origin}/api`;
      }
      const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (!(isProduction && isLocalhost)) return normalized;
    } catch {
      if (!isProduction) return normalized;
    }
  }

  return isProduction ? PROD_API_URL : DEV_API_URL;
}

/** URL base da API (ex.: http://localhost:3333/api). Nunca contém segredos do servidor. */
export const API_URL = resolveApiUrl();

/** Origem usada para WebSockets e para resolver URLs relativas de uploads (/uploads/...). */
export const API_ORIGIN = (() => {
  try {
    return new URL(API_URL).origin;
  } catch {
    return process.env.NODE_ENV === 'production' ? new URL(PROD_API_URL).origin : new URL(DEV_API_URL).origin;
  }
})();

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Array<{ path: string; message: string }>;

  constructor(message: string, status: number, code = 'REQUEST_FAILED', details?: Array<{ path: string; message: string }>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getErrorMessage(error: unknown, fallback = 'Não foi possível concluir a ação. Tente novamente.'): string {
  if (error instanceof ApiError) {
    if (error.details?.length) {
      const detail = error.details[0];
      if (detail?.message) return detail.message;
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

// ── Sessão em memória (access token curto) ───────────────────────────────────
let accessToken: string | null = null;
let refreshInFlight: Promise<string | null> | null = null;
const sessionExpiredListeners = new Set<() => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

function notifySessionExpired(): void {
  accessToken = null;
  for (const listener of sessionExpiredListeners) {
    try {
      listener();
    } catch {
      // Um listener com defeito não deve interromper os demais.
    }
  }
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function toApiError(response: Response, payload: unknown): ApiError {
  const body = payload as ApiErrorBody | undefined;
  if (body && typeof body === 'object' && 'error' in body && body.error) {
    return new ApiError(body.error.message, response.status, body.error.code, body.error.details);
  }
  const generic =
    response.status >= 500
      ? 'Tivemos um imprevisto por aqui. Tente novamente em instantes.'
      : 'Não foi possível concluir a solicitação.';
  return new ApiError(generic, response.status, 'REQUEST_FAILED');
}

/** Renova o access token usando o refresh token HttpOnly (rotação feita pelo servidor). */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        accessToken = null;
        return null;
      }
      const payload = (await parseBody(response)) as { accessToken?: string } | undefined;
      accessToken = payload?.accessToken ?? null;
      return accessToken;
    } catch {
      accessToken = null;
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Envia Authorization: Bearer <token>. Padrão: true. */
  auth?: boolean;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}, isRetry = false): Promise<T> {
  const { method = 'GET', body, auth = true, signal, headers = {} } = options;
  const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };

  if (auth && accessToken) finalHeaders.Authorization = `Bearer ${accessToken}`;

  let requestBody: BodyInit | undefined;
  if (body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path.startsWith('/') ? '' : '/'}${path}`, {
      method,
      headers: finalHeaders,
      body: requestBody,
      credentials: 'include',
      signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError('Não conseguimos falar com o servidor do Orbe. Verifique sua conexão e tente novamente.', 0, 'NETWORK_ERROR');
  }

  if (response.status === 401 && auth && !isRetry) {
    const renewed = await refreshAccessToken();
    if (renewed) return apiFetch<T>(path, options, true);
    notifySessionExpired();
  }

  const payload = await parseBody(response);
  if (!response.ok) throw toApiError(response, payload);
  return payload as T;
}
