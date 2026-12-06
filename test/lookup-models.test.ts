import { describe, expect, it, vi } from "vitest";
import { lookupModels } from "../src/tools/lookup-models.js";

describe("lookup_models", () => {
  it("returns a short message when fetch fails", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("network down");
    });
    const out = await lookupModels({}, fetchFn as unknown as typeof fetch);
    expect(out).toBe("model list unavailable");
  });

  it("returns a short message on non-OK response", async () => {
    const fetchFn = vi.fn(
      async () => new Response("error", { status: 503 }),
    );
    const out = await lookupModels({}, fetchFn as unknown as typeof fetch);
    expect(out).toBe("model list unavailable");
  });
});