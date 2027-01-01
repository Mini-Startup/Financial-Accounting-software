export interface PaginationQuery {
  limit: number;
  offset: number;
  isExport: boolean;
}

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

export const DEFAULT_PAGE_LIMIT = 100;
export const MAX_PAGE_LIMIT = 1000;
export const MAX_EXPORT_LIMIT = 50000;

/**
 * Parses `limit`, `offset`, and `mode=export` cleanly with safe bounds.
 */
export function parsePaginationQuery(query: Record<string, any>): PaginationQuery {
  const isExport = String(query?.mode || '').toLowerCase() === 'export';
  const rawLimit = query?.limit !== undefined ? parseInt(String(query.limit), 10) : NaN;
  const rawOffset = query?.offset !== undefined ? parseInt(String(query.offset), 10) : 0;

  const maxAllowed = isExport ? MAX_EXPORT_LIMIT : MAX_PAGE_LIMIT;
  let limit = isNaN(rawLimit) ? (isExport ? MAX_EXPORT_LIMIT : DEFAULT_PAGE_LIMIT) : rawLimit;
  if (limit < 1) limit = DEFAULT_PAGE_LIMIT;
  if (limit > maxAllowed) limit = maxAllowed;

  const offset = isNaN(rawOffset) || rawOffset < 0 ? 0 : rawOffset;
  return { limit, offset, isExport };
}

/**
 * Wraps any list result in the unified FinTrack envelope:
 * `{ data, meta: { total, limit, offset, hasMore }, summary? }`
 */
export function buildPaginatedResponse<T, S = Record<string, unknown>>(
  data: T[],
  total: number,
  limit: number,
  offset: number,
  summary?: S,
  extraMeta?: Record<string, unknown>
): PaginatedResponse<T, S> {
  const result: PaginatedResponse<T, S> = {
    data,
    meta: {
      total,
      limit,
      offset,
      hasMore: offset + data.length < total,
      ...(extraMeta || {}),
    },
  };
  if (summary !== undefined) {
    result.summary = summary;
  }
  return result;
}

/**
 * Parses a comma-separated string or repeated query param array into a deduplicated string[].
 */
export function parseMultiParam(value: unknown): string[] {
  if (!value) return [];
  const rawList = Array.isArray(value) ? value : [value];
  const out = new Set<string>();
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    for (const part of item.split(',')) {
      const trimmed = part.trim();
      if (trimmed) out.add(trimmed);
    }
  }
  return Array.from(out);
}
