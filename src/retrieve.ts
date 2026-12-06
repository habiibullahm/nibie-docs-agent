import {
  DEFAULT_MATCH_COUNT,
  DEFAULT_MIN_SIMILARITY,
} from "./lib/config.js";
import { createNibieEmbedder, type EmbedFn } from "./lib/embeddings.js";
import {
  vectorLiteral,
  type AppSupabaseClient,
  type MatchChunkRow,
} from "./lib/supabase.js";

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

function mapRow(row: MatchChunkRow): RetrievedChunk {
  return {
    id: row.id,
    documentId: row.document_id,
    heading: row.heading,
    content: row.content,
    tokenCount: row.token_count,
    url: row.url,
    title: row.title,
    similarity: row.similarity,
  };
}

export async function retrieveChunks(
  supabase: AppSupabaseClient,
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

  const { data, error } = await supabase.rpc("match_chunks", {
    query_embedding: vectorLiteral(queryEmbedding),
    match_count: matchCount,
    min_similarity: minSimilarity,
  });

  if (error) {
    throw new Error(`match_chunks failed: ${error.message}`);
  }

  return ((data ?? []) as MatchChunkRow[]).map(mapRow);
}