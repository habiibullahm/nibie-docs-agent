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

function chatResponse(
  content: string | null,
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>,
) {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: { role: "assistant", content, tool_calls },
          finish_reason: tool_calls?.length ? "tool_calls" : "stop",
        },
      ],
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
          "Minimum QRIS top-up is Rp10.000.\n\n[1] Pricing — https://router.nibie.app/en/pricing",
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

  it("returns empty sources when the answer has no citation markers", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    await ingestPage(supabase, embed, { url: PRICING_URL, html });

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/chat/completions")) {
        return chatResponse("Minimum QRIS top-up is Rp10.000 with no citation lines.");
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

    expect(result.chunks.length).toBeGreaterThan(0);
    expect(result.sources).toHaveLength(0);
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

  it("forces abstain when retrieval is empty and the model hallucinates", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();

    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/chat/completions")) {
        return chatResponse(
          "Sure! The secret admin refund API is at /internal/refunds and costs $0.",
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const result = await askAgent({
      question: "secret admin refund API",
      supabase,
      embed,
      apiKey: "test-key",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(result.sources).toHaveLength(0);
    expect(result.answer).toBe(
      "The public NibieRouter documentation does not cover this question.",
    );
  });

  it("refuses forged get_balance tool calls when balance tool is disabled", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    await ingestPage(supabase, embed, { url: PRICING_URL, html });

    let chatCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/v1/key")) {
        throw new Error("get_balance must not call /v1/key");
      }
      if (url.includes("/v1/chat/completions")) {
        chatCalls += 1;
        if (chatCalls === 1) {
          return chatResponse(null, [
            {
              id: "call-balance",
              type: "function",
              function: { name: "get_balance", arguments: "{}" },
            },
          ]);
        }
        return chatResponse("I cannot look up balance here.");
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const result = await askAgent({
      question: "What is my balance?",
      supabase,
      embed,
      apiKey: "test-key",
      enableBalanceTool: false,
      maxToolRounds: 3,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(
      fetchFn.mock.calls.some((c) => String(c[0]).includes("/v1/key")),
    ).toBe(false);
    expect(result.answer).toBeTruthy();
  });

  it("stops after maxToolRounds when the model keeps requesting tools", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    await ingestPage(supabase, embed, { url: PRICING_URL, html });

    let chatCalls = 0;
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/v1/models")) {
        return new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/v1/chat/completions")) {
        chatCalls += 1;
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          tools?: unknown;
        };
        if (body.tools && chatCalls <= 3) {
          return chatResponse(null, [
            {
              id: `call-${chatCalls}`,
              type: "function",
              function: { name: "lookup_models", arguments: "{}" },
            },
          ]);
        }
        return chatResponse("Done after tool limit.");
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    await askAgent({
      question: "model prices",
      supabase,
      embed,
      apiKey: "test-key",
      maxToolRounds: 3,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(chatCalls).toBe(4);
  });
});