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
  /** Rows fetched per chunk (default 900) */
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
  chunkSize = 900,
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
  const isLoadingRef = useRef(false);
  const isLoadingMoreRef = useRef(false);
  const itemsLengthRef = useRef(initialData.length);
  const hasMoreRef = useRef(Boolean(initialMeta?.hasMore));
  const sentinelRef = useRef<HTMLTableRowElement | HTMLDivElement | null>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    itemsLengthRef.current = items.length;
  }, [items.length]);

  useEffect(() => {
    hasMoreRef.current = Boolean(meta.hasMore);
  }, [meta.hasMore]);

  const effectiveLimit = infinite ? chunkSize : pageSize;
  const serializedParams = JSON.stringify({ params, infinite, page, effectiveLimit });
  const prevSerialized = useRef(serializedParams);

  const fetchSlice = useCallback(
    async (offset: number, append: boolean) => {
      // Never start overlapping append requests (prevents self-abort hang on scroll!)
      if (append && (isLoadingRef.current || isLoadingMoreRef.current)) {
        return;
      }

      const myRequestId = ++requestIdRef.current;

      // Only abort in-flight requests when starting a fresh filter/sort/search/page fetch
      if (!append) {
        abortRef.current?.abort();
        isLoadingRef.current = true;
        isLoadingMoreRef.current = false;
        setIsLoading(true);
        setIsLoadingMore(false);
      } else {
        isLoadingMoreRef.current = true;
        setIsLoadingMore(true);
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);

      try {
        const qs = buildQueryString(params, effectiveLimit, offset);
        const res = await apiFetch(`${endpoint}?${qs}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }
        const json = (await res.json()) as PaginatedResponse<T, S>;
        // Ignore ANY stale response (fresh or append!) if a newer request started
        if (requestIdRef.current !== myRequestId) return;
        const rows = Array.isArray(json?.data) ? json.data : [];

        setItems((prev) => {
          if (!append) {
            itemsLengthRef.current = rows.length;
            return rows;
          }
          const seen = new Set(prev.map(getId));
          const merged = [...prev];
          for (const row of rows) {
            const id = getId(row);
            if (!id || !seen.has(id)) {
              if (id) seen.add(id);
              merged.push(row);
            }
          }
          itemsLengthRef.current = merged.length;
          return merged;
        });

        const nextTotal = json?.meta?.total ?? (append ? offset + rows.length : rows.length);
        const nextHasMore =
          typeof json?.meta?.hasMore === 'boolean'
            ? json.meta.hasMore && rows.length > 0
            : offset + rows.length < nextTotal && rows.length > 0;

        hasMoreRef.current = nextHasMore;
        setMeta({
          ...(json?.meta || {}),
          total: nextTotal,
          limit: effectiveLimit,
          offset,
          hasMore: nextHasMore,
        });
        if (json?.summary !== undefined) {
          setSummary(json.summary);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        if (requestIdRef.current !== myRequestId) return;
        setError(err?.message || 'Failed to load data');
      } finally {
        if (requestIdRef.current === myRequestId) {
          isLoadingRef.current = false;
          isLoadingMoreRef.current = false;
          setIsLoading(false);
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
    if (!infinite || isLoadingRef.current || isLoadingMoreRef.current || !hasMoreRef.current) return;
    fetchSlice(itemsLengthRef.current, true);
  }, [infinite, fetchSlice]);

  // Keep a stable ref to loadMore so IntersectionObserver never churns or misses a trigger
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  // IntersectionObserver bound to inner `.fin-table-scroll` container
  useEffect(() => {
    if (!infinite || !meta.hasMore || isLoading || isLoadingMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreRef.current();
        }
      },
      {
        root: scrollRootRef?.current || null,
        rootMargin: '400px',
        threshold: 0,
      }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [infinite, meta.hasMore, isLoading, isLoadingMore, scrollRootRef, items.length]);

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
