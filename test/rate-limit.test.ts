import { describe, expect, it } from "vitest";
import {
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
});