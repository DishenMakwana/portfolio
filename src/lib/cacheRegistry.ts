declare global {
  var __appCacheRegistry: Map<string, Map<unknown, unknown>> | undefined;
}

const registry: Map<
  string,
  Map<unknown, unknown>
> = globalThis.__appCacheRegistry || new Map();

if (!globalThis.__appCacheRegistry) {
  globalThis.__appCacheRegistry = registry;
}

/**
 * High-performance bounded Map with true O(1) LRU eviction behavior.
 * When capacity is exceeded, oldest keys are pruned to prevent server memory growth.
 */
class BoundedMap<K, V> extends Map<K, V> {
  private readonly maxSize: number;

  constructor(maxSize = 200) {
    super();
    this.maxSize = maxSize;
  }

  override set(key: K, value: V): this {
    if (this.size >= this.maxSize && !this.has(key)) {
      const oldestKey = this.keys().next().value;
      if (oldestKey !== undefined) {
        this.delete(oldestKey);
      }
    }
    super.delete(key);
    return super.set(key, value);
  }
}

/**
 * Returns a persistent BoundedMap stored on globalThis.
 * In Next.js development (HMR / Fast Refresh), module reloads will not
 * wipe these caches, preventing unwanted cold starts while enforcing max bounds.
 */
export function getGlobalCache<K, V>(
  cacheKey: string,
  maxSize = 200
): Map<K, V> {
  let existing = registry.get(cacheKey);
  if (!existing) {
    existing = new BoundedMap<unknown, unknown>(maxSize);
    registry.set(cacheKey, existing);
  }
  return existing as Map<K, V>;
}

export function clearAllGlobalCaches(): void {
  for (const cache of registry.values()) {
    cache.clear();
  }
}
