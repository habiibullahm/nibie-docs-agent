import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { askAgent } from "../src/agent.js";
import { ingestPage } from "../src/ingest/pipeline.js";
import { mockEmbedder } from "./helpers/mock-embeddings.js";
import { createMockSupabase } from "./helpers/mock-supabase.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const PRICING_URL = "https://router.nibie.app/en/pricing";

function chatResponse(content: string) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

describe("askAgent", () => {
  it("cites sources from retrieved chunks in the answer", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    await ingestPage(supabase, embed, { url: PRICING_URL, html });

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/chat/completions")) {
        return chatResponse(
          "Minimum QRIS top-up is Rp10.000.\n\n[1] QRIS top-up — https://router.nibie.app/en/pricing",
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const result = await askAgent({
      question: "QRIS minimum top-up",
      supabase,
      embed,
      apiKey: "test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.sources[0]?.url).toBe(PRICING_URL);
    expect(result.answer).toMatch(/\[1\]/);
  });

  it("abstains with no sources when retrieval finds nothing relevant", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/chat/completions")) {
        return chatResponse(
          "The public NibieRouter documentation does not cover your zebra piano question.",
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const result = await askAgent({
      question: "zebra piano policy",
      supabase,
      embed,
      apiKey: "test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(result.chunks).toHaveLength(0);
    expect(result.sources).toHaveLength(0);
    expect(result.answer.toLowerCase()).toMatch(/do not cover|don't cover|does not cover/);
  });
});