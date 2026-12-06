import { describe, expect, it, vi } from "vitest";
import {
  formatModelRows,
  lookupModels,
  perTokenUsdToPerMillion,
} from "../src/tools/lookup-models.js";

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

  it("formats live-shaped pricing prompt/completion as USD per 1M tokens", () => {
    expect(perTokenUsdToPerMillion("0.000000040500")).toBeCloseTo(0.0405, 10);
    expect(perTokenUsdToPerMillion("0.000000250000")).toBeCloseTo(0.25, 10);

    const out = formatModelRows([
      {
        id: "glm-5.3-flash",
        mode: "chat",
        pricing: {
          prompt: "0.000000040500",
          completion: "0.000000250000",
        },
      },
    ]);
    expect(out).toContain("glm-5.3-flash");
    expect(out).toContain("in=$0.0405");
    expect(out).toContain("out=$0.25");
  });
});