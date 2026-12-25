import { describe, expect, it } from "vitest";
import {
  chunkVectorId,
  metadataContentForStore,
  staleChunkIdsToDelete,
} from "../src/lib/vectorize.js";
import { MAX_METADATA_CONTENT_CHARS } from "../src/lib/config.js";
import { textToVector } from "./helpers/mock-embeddings.js";
import {
  createMockVectorIngest,
  getMockVectorState,
} from "./helpers/mock-vector-store.js";

describe("vectorize helpers", () => {
  it("uses deterministic ids from url and chunk index", () => {
    const a = chunkVectorId("https://router.nibie.app/en/pricing", 0);
    const b = chunkVectorId("https://router.nibie.app/en/pricing", 0);
    const c = chunkVectorId("https://router.nibie.app/en/pricing", 1);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("truncates content for metadata size guard", () => {
    const long = "x".repeat(MAX_METADATA_CONTENT_CHARS + 50);
    const trimmed = metadataContentForStore(long);
    expect(trimmed.length).toBeLessThanOrEqual(MAX_METADATA_CONTENT_CHARS);
    expect(trimmed.endsWith("…")).toBe(true);
  });

  it("deletes stale vectors when a URL re-ingest shrinks chunk count", async () => {
    const ingest = createMockVectorIngest();
    const url = "https://router.nibie.app/en/pricing";
    const chunk = (i: number) => ({
      heading: `Section ${i}`,
      content: `chunk-body-${i}`,
      tokenCount: 12,
      embedding: textToVector(`chunk-body-${i}`),
    });
    await ingest.replaceUrlChunks({
      url,
      title: "Pricing",
      chunks: [chunk(0), chunk(1), chunk(2)],
    });
    expect(getMockVectorState(ingest).vectors.size).toBe(3);

    await ingest.replaceUrlChunks({ url, title: "Pricing", chunks: [chunk(0)] });
    const state = getMockVectorState(ingest);
    expect(state.vectors.size).toBe(1);
    expect(state.vectors.has(chunkVectorId(url, 1))).toBe(false);
  });

  it("lists stale ids beyond new chunk count for deletion", () => {
    const url = "https://router.nibie.app/en/docs";
    const ids = staleChunkIdsToDelete(url, 3, 2);
    expect(ids).toEqual([
      chunkVectorId(url, 3),
      chunkVectorId(url, 4),
    ]);
  });
});