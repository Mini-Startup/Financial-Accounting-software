export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  [key: string]: unknown;
}

export interface PaginatedResponse<T, S = Record<string, unknown>> {
  data: T[];
  meta: PaginationMeta;
  summary?: S;
}

export interface TradeSummaryStats {
  count: number;
  buyQty: number;
  sellQty: number;
  netQty: number;
  buyValue: number;
  sellValue: number;
  buyAvg: number;
  sellAvg: number;
  netAvg: number | null;
}

export interface CompactOption {
  id: string;
  code?: string;
  name?: string;
  shortName?: string;
  fullName?: string;
  label?: string;
  groupId?: number;
  groupName?: string;
  exchangeId?: string;
  exchangeCode?: string;
  currencyCode?: string;
  currencySymbol?: string;
  marketLot?: number | null;
  symbol?: string | null;
  isActive?: boolean;
}

/**
 * Unwraps a PaginatedResponse<T> cleanly (and guards against null/undefined during SSR fallback).
 */
export function unwrapPaginatedData<T>(payload: unknown): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as T[];
  if (typeof payload === 'object' && Array.isArray((payload as PaginatedResponse<T>).data)) {
    return (payload as PaginatedResponse<T>).data;
  }
  return [];
}

/**
 * Extracts pagination meta safely from a PaginatedResponse<T>.
 */
export function unwrapPaginatedMeta(payload: unknown): PaginationMeta {
  if (
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    (payload as PaginatedResponse<unknown>).meta
  ) {
    return (payload as PaginatedResponse<unknown>).meta;
  }
  const len = Array.isArray(payload) ? payload.length : 0;
  return { total: len, limit: len || 100, offset: 0, hasMore: false };
}
