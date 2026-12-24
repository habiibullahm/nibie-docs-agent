export type RateLimitCounter = {
  count: number;
  windowStartMs: number;
};

export type RateLimitStore = {
  get(key: string): Promise<RateLimitCounter | null>;
  put(key: string, value: RateLimitCounter, ttlSeconds: number): Promise<void>;
};

const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = 500;
/** KV refuses a shorter lifetime. */
const MIN_TTL_SECONDS = 60;

export function kvRateLimitStore(kv: KVNamespace): RateLimitStore {
  return {
    async get(key: string) {
      const raw = await kv.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as RateLimitCounter;
    },
    async put(key, value, ttlSeconds) {
      await kv.put(key, JSON.stringify(value), { expirationTtl: ttlSeconds });
    },
  };
}

export function memoryRateLimitStore(
  map = new Map<string, RateLimitCounter>(),
): RateLimitStore {
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async put(key, value) {
      map.set(key, value);
    },
  };
}

export async function checkRateLimit(
  store: RateLimitStore,
  key: string,
  limit = LIMIT,
  windowMs = WINDOW_MS,
): Promise<{ allowed: boolean; remaining: number }> {
  const now = Date.now();
  const existing = await store.get(key);
  if (!existing || now - existing.windowStartMs >= windowMs) {
    await store.put(
      key,
      { count: 1, windowStartMs: now },
      Math.ceil(windowMs / 1000),
    );
    return { allowed: true, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return { allowed: false, remaining: 0 };
  }
  const next = { count: existing.count + 1, windowStartMs: existing.windowStartMs };
  const ttl = Math.ceil((existing.windowStartMs + windowMs - now) / 1000);
  await store.put(key, next, Math.max(ttl, MIN_TTL_SECONDS));
  return { allowed: true, remaining: limit - next.count };
}

/**
 * Caps what all visitors together can spend on the model in a day; the per-address limit alone does not.
 * shortcut: KV is eventually consistent, so a burst can pass the cap by a little; use a Durable Object if that matters.
 */
export function checkDailyLimit(store: RateLimitStore): Promise<{ allowed: boolean; remaining: number }> {
  return checkRateLimit(store, "ask:all", DAILY_LIMIT, DAY_MS);
}
