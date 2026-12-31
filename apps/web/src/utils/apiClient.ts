import { notify } from './toastNotify';

export interface ApiFetchOptions extends RequestInit {
  userId?: string | null;
}

type TokenProvider = () => Promise<string | null>;
let authTokenProvider: TokenProvider | null = null;
let pendingMutation = false;

export function setAuthTokenProvider(provider: TokenProvider | null) {
  authTokenProvider = provider;
}

export function consumePendingMutation(): boolean {
  const wasPending = pendingMutation;
  pendingMutation = false;
  return wasPending;
}

/**
 * Enhanced fetch wrapper for API communication.
 * Automatically attaches verified Clerk JWT (and dev user ID in local dev) and handles 403 / 401 errors.
 */
export async function apiFetch(endpoint: string, options: ApiFetchOptions = {}): Promise<Response> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers || {});

  if (authTokenProvider && !headers.has('Authorization')) {
    try {
      const token = await authTokenProvider();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Fallback to header if token retrieval fails
    }
  }

  // Attach user ID in local dev / fallback
  const activeUserId =
    options.userId ||
    (typeof window !== 'undefined' ? (window as any).__FINTRACK_USER_ID__ : null);

  if (activeUserId && !headers.has('x-user-id')) {
    headers.set('x-user-id', activeUserId);
  }

  const method = (options.method || 'GET').toUpperCase();
  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  });

  if (res.ok && method !== 'GET' && method !== 'HEAD') {
    pendingMutation = true;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fintrack:data-mutated', { detail: { endpoint, method } }));
    }
  }

  if (res.status === 403) {
    const errorData = await res.clone().json().catch(() => ({}));
    const message =
      errorData.message ||
      errorData.error ||
      'Access Denied: You do not have permission to perform this action.';
    notify.error(message, {
      duration: 5000,
      description: 'Please contact the application Owner if you believe this is an error.',
    });
  } else if (res.status === 401) {
    notify.error('Session Expired', {
      description: 'Please refresh the page or sign in again.',
    });
  }

  return res;
}

/**
 * Fetches a unified paginated API endpoint and returns the unwrapped `.data` array.
 */
export async function apiFetchList<T = any>(endpoint: string, options: ApiFetchOptions = {}): Promise<T[]> {
  const res = await apiFetch(endpoint, options);
  if (!res.ok) return [];
  const payload = await res.json().catch(() => null);
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as T[];
  return Array.isArray(payload.data) ? (payload.data as T[]) : [];
}

