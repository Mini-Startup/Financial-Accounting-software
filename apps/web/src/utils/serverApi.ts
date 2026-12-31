import { auth } from '@clerk/nextjs/server';
import { cookies } from 'next/headers';

/**
 * Server-side authenticated fetch wrapper for Next.js App Router Server Components.
 * Automatically injects the active Clerk user ID into the x-user-id header.
 */
export async function serverFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  let userId: string | null = null;

  // Development bypass support for testing & automated browser tasks
  if (process.env.NODE_ENV === 'development') {
    try {
      const { cookies, headers } = await import('next/headers');
      const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
      if (cookieStore.get('__dev_bypass')?.value === 'true' || headerStore.get('x-dev-bypass') === 'true') {
        userId = 'dev_admin_user';
      }
    } catch {}
  }

  let token: string | null = null;
  if (!userId) {
    try {
      const session = await auth();
      userId = session?.userId || null;
      if (session?.getToken) {
        token = await session.getToken();
      }
    } catch {
      // In background tasks or static generation without request context
    }
  }

  const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const url = endpoint.startsWith('http') ? endpoint : `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (userId && !headers.has('x-user-id')) {
    headers.set('x-user-id', userId);
  }

  return fetch(url, {
    ...options,
    headers,
    cache: 'no-store',
  });
}

export async function safeServerFetch<T = any>(endpoint: string, fallback: T = [] as any): Promise<T> {
  try {
    const res = await serverFetch(endpoint);
    if (!res.ok) {
      console.error(`[safeServerFetch] Failed to fetch ${endpoint}: Status ${res.status} ${res.statusText}`);
      return fallback;
    }
    return await res.json();
  } catch (err) {
    console.error(`[safeServerFetch] Error connecting to ${endpoint}:`, err);
    return fallback;
  }
}

/**
 * Fetches a unified `{ data, meta, summary? }` endpoint and returns `.data` array.
 */
export async function safeServerFetchList<T = any>(endpoint: string): Promise<T[]> {
  const payload = await safeServerFetch<any>(endpoint, null);
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as T[];
  return Array.isArray(payload.data) ? (payload.data as T[]) : [];
}

/**
 * Fetches a unified `{ data, meta, summary? }` endpoint and preserves the full envelope.
 */
export async function safeServerFetchPaginated<T = any, S = Record<string, unknown>>(
  endpoint: string,
  fallbackLimit: number = 100
): Promise<{ data: T[]; meta: { total: number; limit: number; offset: number; hasMore: boolean; [k: string]: unknown }; summary?: S }> {
  const payload = await safeServerFetch<any>(endpoint, null);
  if (!payload) {
    return { data: [], meta: { total: 0, limit: fallbackLimit, offset: 0, hasMore: false } };
  }
  if (Array.isArray(payload)) {
    return {
      data: payload as T[],
      meta: { total: payload.length, limit: fallbackLimit, offset: 0, hasMore: false },
    };
  }
  const rows = Array.isArray(payload.data) ? (payload.data as T[]) : [];
  return {
    data: rows,
    meta: payload.meta || { total: rows.length, limit: fallbackLimit, offset: 0, hasMore: false },
    summary: payload.summary,
  };
}
