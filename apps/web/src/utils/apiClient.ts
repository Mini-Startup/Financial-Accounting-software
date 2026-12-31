import { notify } from './toastNotify';

export interface ApiFetchOptions extends RequestInit {
  userId?: string | null;
  /** Set true to bypass client-side lookup TTL cache & in-flight deduplication */
  skipCache?: boolean;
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

// ─── Client-side In-Flight Request Deduplication + Lookup TTL Cache ──────────
// Only caches fast-reused dropdown/lookup GET endpoints; transactional tables
// always hit the server fresh while still preventing identical concurrent bursts.
const LOOKUP_TTL_MS = 60_000; // 60s
const MAX_CACHE_ENTRIES = 100;

interface CachedJsonEntry {
  bodyText: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  expiresAt: number;
}

const lookupCache = new Map<string, CachedJsonEntry>();
const inFlightRequests = new Map<string, Promise<CachedJsonEntry>>();

function isLookupEndpoint(endpoint: string): boolean {
  const clean = endpoint.split('?')[0];
  return (
    clean.endsWith('/options') ||
    clean.endsWith('/filter-options') ||
    clean === '/settlement/settlements' ||
    clean === '/exchanges' ||
    clean === '/currencies' ||
    clean === '/expiry-dates'
  );
}

/**
 * Clears cached lookup responses matching an optional prefix (or all lookups).
 * Called automatically after every successful POST/PUT/PATCH/DELETE mutation.
 */
export function invalidateApiCache(matchSubstring?: string) {
  if (!matchSubstring) {
    lookupCache.clear();
    return;
  }
  for (const key of lookupCache.keys()) {
    if (key.includes(matchSubstring)) {
      lookupCache.delete(key);
    }
  }
}

function invalidateRelatedCachesForMutation(endpoint: string) {
  const path = endpoint.toLowerCase();
  if (path.includes('account-masters') || path.includes('clients') || path.includes('brokers')) {
    invalidateApiCache('account-masters');
    invalidateApiCache('filter-options');
  } else if (path.includes('scripts')) {
    invalidateApiCache('scripts');
    invalidateApiCache('filter-options');
  } else if (path.includes('exchanges')) {
    invalidateApiCache('exchanges');
    invalidateApiCache('scripts');
    invalidateApiCache('filter-options');
  } else if (path.includes('currencies')) {
    invalidateApiCache('currencies');
    invalidateApiCache('scripts');
    invalidateApiCache('filter-options');
  } else if (path.includes('expiry-dates')) {
    invalidateApiCache('expiry-dates');
    invalidateApiCache('filter-options');
  } else if (path.includes('settlement')) {
    invalidateApiCache('settlement');
    invalidateApiCache('filter-options');
  } else if (path.includes('trades') || path.includes('closing-rates')) {
    invalidateApiCache('filter-options');
  } else {
    invalidateApiCache();
  }
}

function buildResponseFromEntry(entry: CachedJsonEntry): Response {
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers: entry.headers,
  });
}

/**
 * Enhanced fetch wrapper for API communication.
 * Automatically attaches verified Clerk JWT (and dev user ID in local dev),
 * deduplicates concurrent lookup GET requests, caches hot lookup endpoints for 60s,
 * invalidates affected caches on every mutation, and handles 403 / 401 errors.
 */
export async function apiFetch(endpoint: string, options: ApiFetchOptions = {}): Promise<Response> {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const isCacheableGet =
    typeof window !== 'undefined' &&
    method === 'GET' &&
    !options.skipCache &&
    !options.signal &&
    isLookupEndpoint(endpoint);

  // Return instant cached response for lookup endpoints if fresh
  if (isCacheableGet) {
    const cached = lookupCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return buildResponseFromEntry(cached);
    }
    const existing = inFlightRequests.get(url);
    if (existing) {
      const entry = await existing;
      return buildResponseFromEntry(entry);
    }
  }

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

  const runFetch = async (): Promise<Response> => {
    const { userId: _u, skipCache: _s, ...fetchOpts } = options;
    return fetch(url, {
      cache: 'no-store',
      ...fetchOpts,
      headers,
    });
  };

  if (isCacheableGet) {
    const promise = (async (): Promise<CachedJsonEntry> => {
      try {
        const res = await runFetch();
        const bodyText = await res.text();
        const entry: CachedJsonEntry = {
          bodyText,
          status: res.status,
          statusText: res.statusText,
          headers: Array.from(res.headers.entries()),
          expiresAt: Date.now() + LOOKUP_TTL_MS,
        };
        if (res.ok) {
          if (lookupCache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = lookupCache.keys().next().value;
            if (oldestKey) lookupCache.delete(oldestKey);
          }
          lookupCache.set(url, entry);
        }
        return entry;
      } finally {
        inFlightRequests.delete(url);
      }
    })();

    inFlightRequests.set(url, promise);
    const entry = await promise;
    const res = buildResponseFromEntry(entry);
    if (res.status === 403 || res.status === 401) {
      await handleAuthErrorResponse(res);
    }
    return res;
  }

  const res = await runFetch();

  if (res.ok && method !== 'GET' && method !== 'HEAD') {
    pendingMutation = true;
    invalidateRelatedCachesForMutation(endpoint);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fintrack:data-mutated', { detail: { endpoint, method } }));
    }
  }

  if (res.status === 403 || res.status === 401) {
    await handleAuthErrorResponse(res);
  }

  return res;
}

async function handleAuthErrorResponse(res: Response) {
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
