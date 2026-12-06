import { handleSandboxRequest } from './demo-sandbox';
import { ApiError } from './error-messages';
import type { AuthTokensResponse, UserProfile } from './types';

export function isSandboxMode(): boolean {
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    return true;
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.github.io') &&
    !import.meta.env.VITE_API_URL
  ) {
    return true;
  }
  return false;
}

export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(
  /\/+$/,
  '',
);

const AUTH_STORAGE_KEY = 'flowfarmaa_auth_v1';

export interface StoredAuthSession {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
}

type SessionListener = (session: StoredAuthSession | null) => void;
const listeners = new Set<SessionListener>();

export function subscribeAuthSession(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners(session: StoredAuthSession | null): void {
  for (const listener of listeners) {
    listener(session);
  }
}

export function getStoredSession(): StoredAuthSession | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.user?.id) {
      return null;
    }
    return parsed as StoredAuthSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredAuthSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage failures in restricted browser modes
  }
  notifyListeners(session);
}

let inFlightRefresh: Promise<StoredAuthSession | null> | null = null;

async function refreshAccessToken(): Promise<StoredAuthSession | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    const current = getStoredSession();
    if (!current?.refreshToken) {
      saveStoredSession(null);
      return null;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });

      if (!response.ok) {
        saveStoredSession(null);
        return null;
      }

      const data = (await response.json()) as AuthTokensResponse;
      const nextSession: StoredAuthSession = {
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      };
      saveStoredSession(nextSession);
      return nextSession;
    } catch {
      saveStoredSession(null);
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  skipAuth?: boolean;
  signal?: AbortSignal;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let code = `HTTP_${response.status}`;
  let rawMessage = response.statusText || 'Request failed';

  try {
    const payload = (await response.json()) as {
      error?: { code?: string; message?: string };
      message?: string;
    };
    if (payload?.error?.code) {
      code = payload.error.code;
    }
    if (payload?.error?.message) {
      rawMessage = payload.error.message;
    } else if (typeof payload?.message === 'string') {
      rawMessage = payload.message;
    }
  } catch {
    // Response body is not JSON
  }

  return new ApiError({
    status: response.status,
    code,
    rawMessage,
  });
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  if (isSandboxMode()) {
    return handleSandboxRequest<T>(path, options.method ?? 'GET', options.body, options.query);
  }

  const execute = async (accessToken: string | null): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (!options.skipAuth && accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    return fetch(buildUrl(path, options.query), {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  };

  const session = getStoredSession();
  let response = await execute(session?.accessToken ?? null);

  const isAuthEndpoint = path.startsWith('/auth/login') || path.startsWith('/auth/refresh');
  if (response.status === 401 && !options.skipAuth && !isAuthEndpoint && session?.refreshToken) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await execute(refreshed.accessToken);
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}
