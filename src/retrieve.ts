import {
  DEFAULT_MATCH_COUNT,
  DEFAULT_MIN_SIMILARITY,
} from "./lib/config.js";
import type { EmbedFn } from "./lib/embeddings.js";
import type { ChunkVectorReader } from "./lib/vectorize.js";

export type RetrievedChunk = {
  id: string;
  documentId: string;
  heading: string;
  content: string;
  tokenCount: number;
  url: string;
  title: string;
  similarity: number;
};

export async function retrieveChunks(
  store: ChunkVectorReader,
  embed: EmbedFn,
  query: string,
  options?: {
    matchCount?: number;
    minSimilarity?: number;
  },
): Promise<RetrievedChunk[]> {
  const matchCount = options?.matchCount ?? DEFAULT_MATCH_COUNT;
  const minSimilarity = options?.minSimilarity ?? DEFAULT_MIN_SIMILARITY;

  const embeddings = await embed([query]);
  const queryEmbedding = embeddings[0];
  if (!queryEmbedding) {
    throw new Error("Embedder returned no vector for the query");
  }

  const matches = await store.query(queryEmbedding, matchCount);

  return matches
    .filter((m) => m.score >= minSimilarity)
    .map((m) => ({
      id: m.id,
      documentId: m.metadata.url,
      heading: m.metadata.heading,
      content: m.metadata.content,
      tokenCount: m.metadata.token_count,
      url: m.metadata.url,
      title: m.metadata.title,
      similarity: m.score,
    }));
}