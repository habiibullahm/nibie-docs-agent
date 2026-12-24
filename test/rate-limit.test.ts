import { describe, expect, it } from "vitest";
import {
  checkDailyLimit,
  checkRateLimit,
  memoryRateLimitStore,
} from "../worker/src/rate-limit.js";

describe("rate limiter", () => {
  it("blocks the 11th request in a window", async () => {
    const store = memoryRateLimitStore();
    const key = "ip:203.0.113.1";
    for (let i = 0; i < 10; i++) {
      const r = await checkRateLimit(store, key, 10, 600_000);
      expect(r.allowed).toBe(true);
    }
    const blocked = await checkRateLimit(store, key, 10, 600_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("caps all visitors together per day and never sends KV a lifetime under 60 seconds", async () => {
    const ttls: number[] = [];
    const memory = memoryRateLimitStore();
    const store = { get: memory.get, put: (k: string, v: { count: number; windowStartMs: number }, ttl: number) => (ttls.push(ttl), memory.put(k, v, ttl)) };
    for (let i = 0; i < 500; i++) expect((await checkDailyLimit(store)).allowed).toBe(true);
    expect((await checkDailyLimit(store)).allowed).toBe(false);

    await memory.put("late", { count: 1, windowStartMs: Date.now() - 595_000 }, 600);
    await checkRateLimit(store, "late", 10, 600_000);
    expect(Math.min(...ttls)).toBeGreaterThanOrEqual(60);
  });
});
