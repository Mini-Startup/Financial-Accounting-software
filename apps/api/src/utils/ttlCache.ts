/**
 * Simple bounded in-memory TTL cache for read-heavy lookup/options endpoints.
 * Always invalidated explicitly on create/update/delete mutations.
 */
interface CacheRecord<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T = any> {
  private store = new Map<string, CacheRecord<T>>();
  constructor(
    private readonly ttlMs: number = 60_000,
    private readonly maxEntries: number = 200
  ) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, customTtlMs?: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + (customTtlMs ?? this.ttlMs),
    });
  }

  invalidate(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }
}
