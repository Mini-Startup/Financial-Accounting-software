'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { apiFetch } from '@/utils/apiClient';
import type { PaginatedResponse, PaginationMeta } from '@/types/api';

export interface UseInfiniteTableDataOptions<T, S = Record<string, unknown>> {
  /** API endpoint path, e.g. "/trades" */
  endpoint: string;
  /** Serialized query params (excluding limit/offset) */
  params: Record<string, string | number | boolean | string[] | undefined | null>;
  /** Initial SSR rows */
  initialData: T[];
  /** Initial SSR meta */
  initialMeta?: PaginationMeta;
  /** Initial SSR summary aggregates */
  initialSummary?: S;
  /** Row ID extractor for deduplication during infinite scroll */
  getId?: (item: T) => string;
  /** Rows fetched per chunk (default 100) */
  chunkSize?: number;
  /** If false, fetches a single fixed page instead of appending on scroll */
  infinite?: boolean;
  /** Current 1-based page when `infinite` is false */
  page?: number;
  /** Page size when `infinite` is false */
  pageSize?: number;
  /** Scroll container ref used as IntersectionObserver root */
  scrollRootRef?: React.RefObject<HTMLElement | null>;
}

function buildQueryString(
  params: Record<string, string | number | boolean | string[] | undefined | null>,
  limit: number,
  offset: number,
  extra?: Record<string, string>
): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    if (Array.isArray(v)) {
      if (v.length > 0) qs.set(k, v.join(','));
    } else {
      qs.set(k, String(v));
    }
  });
  qs.set('limit', String(limit));
  qs.set('offset', String(offset));
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => qs.set(k, v));
  }
  return qs.toString();
}

export function useInfiniteTableData<T, S = Record<string, unknown>>({
  endpoint,
  params,
  initialData,
  initialMeta,
  initialSummary,
  getId = (item: any) => String(item?.id ?? ''),
  chunkSize = 100,
  infinite = true,
  page = 1,
  pageSize = 50,
  scrollRootRef,
}: UseInfiniteTableDataOptions<T, S>) {
  const [items, setItems] = useState<T[]>(initialData);
  const [meta, setMeta] = useState<PaginationMeta>(
    initialMeta || {
      total: initialData.length,
      limit: chunkSize,
      offset: 0,
      hasMore: false,
    }
  );
  const [summary, setSummary] = useState<S | undefined>(initialSummary);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const sentinelRef = useRef<HTMLTableRowElement | HTMLDivElement | null>(null);
  const isFirstRender = useRef(true);
  const effectiveLimit = infinite ? chunkSize : pageSize;
  const serializedParams = JSON.stringify({ params, infinite, page, effectiveLimit });
  const prevSerialized = useRef(serializedParams);

  const fetchSlice = useCallback(
    async (offset: number, append: boolean) => {
      const myRequestId = ++requestIdRef.current;
      let controller: AbortController | null = null;
      if (!append) {
        abortRef.current?.abort();
        controller = new AbortController();
        abortRef.current = controller;
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }
      setError(null);

      try {
        const qs = buildQueryString(params, effectiveLimit, offset);
        const res = await apiFetch(`${endpoint}?${qs}`, {
          signal: controller?.signal,
        });
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }
        const json = (await res.json()) as PaginatedResponse<T, S>;
        // Ignore stale response if a newer request started while we were waiting
        if (!append && requestIdRef.current !== myRequestId) return;
        const rows = Array.isArray(json?.data) ? json.data : [];

        setItems((prev) => {
          if (!append) return rows;
          const seen = new Set(prev.map(getId));
          const merged = [...prev];
          for (const row of rows) {
            const id = getId(row);
            if (!id || !seen.has(id)) {
              if (id) seen.add(id);
              merged.push(row);
            }
          }
          return merged;
        });
        setMeta(
          json?.meta || {
            total: rows.length,
            limit: effectiveLimit,
            offset,
            hasMore: false,
          }
        );
        if (json?.summary !== undefined) {
          setSummary(json.summary);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        if (!append && requestIdRef.current !== myRequestId) return;
        setError(err?.message || 'Failed to load data');
      } finally {
        if (!append) {
          // CRITICAL: Only clear loading state if THIS request is still the latest active request!
          if (requestIdRef.current === myRequestId) {
            setIsLoading(false);
          }
        } else {
          setIsLoadingMore(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endpoint, serializedParams, effectiveLimit]
  );

  // Re-fetch from offset 0 whenever filters/search/sort/page/limit change
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      prevSerialized.current = serializedParams;
      return;
    }
    if (prevSerialized.current === serializedParams) return;
    prevSerialized.current = serializedParams;
    const offset = infinite ? 0 : Math.max(0, (page - 1) * effectiveLimit);
    fetchSlice(offset, false);
  }, [serializedParams, infinite, page, effectiveLimit, fetchSlice]);

  const loadMore = useCallback(() => {
    if (!infinite || isLoading || isLoadingMore || !meta.hasMore) return;
    fetchSlice(items.length, true);
  }, [infinite, isLoading, isLoadingMore, meta.hasMore, items.length, fetchSlice]);

  // IntersectionObserver bound to inner `.fin-table-scroll` container
  useEffect(() => {
    if (!infinite || !meta.hasMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMore();
        }
      },
      {
        root: scrollRootRef?.current || null,
        rootMargin: '250px',
        threshold: 0.05,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [infinite, meta.hasMore, loadMore, scrollRootRef, items.length]);

  const refetch = useCallback(() => {
    const offset = infinite ? 0 : Math.max(0, (page - 1) * effectiveLimit);
    return fetchSlice(offset, false);
  }, [infinite, page, effectiveLimit, fetchSlice]);

  const fetchAllFiltered = useCallback(async (): Promise<{ rows: T[]; truncated: boolean; total: number }> => {
    const cap = 50000;
    const qs = buildQueryString(params, cap, 0, { mode: 'export' });
    const res = await apiFetch(`${endpoint}?${qs}`);
    if (!res.ok) throw new Error(`Export fetch failed (${res.status})`);
    const json = (await res.json()) as PaginatedResponse<T, S>;
    const rows = Array.isArray(json?.data) ? json.data : [];
    const total = json?.meta?.total ?? rows.length;
    return { rows, truncated: total > rows.length, total };
  }, [endpoint, params]);

  return {
    items,
    setItems,
    meta,
    summary,
    setSummary,
    isLoading,
    isLoadingMore,
    error,
    sentinelRef,
    loadMore,
    refetch,
    fetchAllFiltered,
  };
}
