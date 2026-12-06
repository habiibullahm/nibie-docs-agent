import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ingestPage } from "../src/ingest/pipeline.js";
import { retrieveChunks } from "../src/retrieve.js";
import { mockEmbedder } from "./helpers/mock-embeddings.js";
import { createMockSupabase, getMockStore } from "./helpers/mock-supabase.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const FIXTURE_URL = "https://router.nibie.app/en/pricing";

describe("retrieve", () => {
  it("upsert + retrieve returns fixture URL with citation fields", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");

    await ingestPage(supabase, embed, { url: FIXTURE_URL, html });

    const hits = await retrieveChunks(
      supabase,
      embed,
      "QRIS minimum top-up balance",
      { matchCount: 5, minSimilarity: 0.3 },
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.url).toBe(FIXTURE_URL);
    expect(hits[0]?.heading).toBeTruthy();
    expect(hits[0]?.similarity).toBeGreaterThanOrEqual(0.3);
  });

  it("rejects matches below similarity floor from mock RPC", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "docs-snippet.html"), "utf8");
    await ingestPage(supabase, embed, {
      url: "https://router.nibie.app/en/docs",
      html,
    });

    const hits = await retrieveChunks(supabase, embed, "completely unrelated zebra piano", {
      minSimilarity: 0.99,
    });
    expect(hits).toHaveLength(0);
  });

  it("re-ingesting the same URL leaves one document and replaces chunks atomically", async () => {
    const supabase = createMockSupabase();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    const page = { url: FIXTURE_URL, html };

    await ingestPage(supabase, embed, page);
    const firstCount = getMockStore(supabase).chunks.length;
    expect(firstCount).toBeGreaterThan(0);

    await ingestPage(supabase, embed, page);
    const store = getMockStore(supabase);
    const byUrl = [...store.documents.values()].filter((d) => d.url === FIXTURE_URL);
    expect(byUrl).toHaveLength(1);
    expect(store.chunks.length).toBe(firstCount);
    expect(store.chunks.every((c) => c.document_id === byUrl[0]?.id)).toBe(true);
  });
});