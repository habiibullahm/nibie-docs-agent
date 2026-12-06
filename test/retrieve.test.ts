import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ingestPage } from "../src/ingest/pipeline.js";
import { retrieveChunks } from "../src/retrieve.js";
import { mockEmbedder } from "./helpers/mock-embeddings.js";
import {
  createMockVectorIngest,
  getMockVectorState,
} from "./helpers/mock-vector-store.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const FIXTURE_URL = "https://router.nibie.app/en/pricing";

function chunksForUrl(ingest: ReturnType<typeof createMockVectorIngest>, url: string) {
  return [...getMockVectorState(ingest).vectors.values()].filter(
    (v) => v.metadata.url === url,
  );
}

describe("retrieve", () => {
  it("upsert + retrieve returns fixture URL with citation fields", async () => {
    const ingest = createMockVectorIngest();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");

    await ingestPage(ingest, embed, { url: FIXTURE_URL, html });

    const hits = await retrieveChunks(
      ingest,
      embed,
      "QRIS minimum top-up balance",
      { matchCount: 5, minSimilarity: 0.3 },
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.url).toBe(FIXTURE_URL);
    expect(hits[0]?.heading).toBeTruthy();
    expect(hits[0]?.similarity).toBeGreaterThanOrEqual(0.3);
  });

  it("rejects matches below similarity floor", async () => {
    const ingest = createMockVectorIngest();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "docs-snippet.html"), "utf8");
    await ingestPage(ingest, embed, {
      url: "https://router.nibie.app/en/docs",
      html,
    });

    const hits = await retrieveChunks(ingest, embed, "completely unrelated zebra piano", {
      minSimilarity: 0.99,
    });
    expect(hits).toHaveLength(0);
  });

  it("re-ingesting the same URL replaces chunks and deletes stale vector ids", async () => {
    const ingest = createMockVectorIngest();
    const embed = mockEmbedder();
    const html = readFileSync(join(fixturesDir, "pricing-snippet.html"), "utf8");
    const page = { url: FIXTURE_URL, html };

    await ingestPage(ingest, embed, page);
    const firstCount = chunksForUrl(ingest, FIXTURE_URL).length;
    expect(firstCount).toBeGreaterThan(0);

    await ingestPage(ingest, embed, page);
    const secondCount = chunksForUrl(ingest, FIXTURE_URL).length;
    expect(secondCount).toBe(firstCount);

    const total = getMockVectorState(ingest).vectors.size;
    expect(chunksForUrl(ingest, FIXTURE_URL).length).toBe(total);
  });
});