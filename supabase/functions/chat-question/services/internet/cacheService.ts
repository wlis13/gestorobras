type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

const cache = new Map<string, CacheEntry>();

export const getCached = <T>(key: string): T | null => {
  const entry = cache.get(key);

  if (!entry) return null;

  if (entry.expiresAt < Date.now()) {
    cache.delete(key);
    return null;
  }

  return entry.value as T;
};

export const setCached = <T>(key: string, value: T, ttlMs: number) => {
  cache.set(key, {
    expiresAt: Date.now() + ttlMs,
    value,
  });
};
