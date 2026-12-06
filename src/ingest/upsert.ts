import { vectorLiteral, type AppSupabaseClient } from "../lib/supabase.js";
import type { TextChunk } from "./chunk.js";

export type ChunkWithEmbedding = TextChunk & { embedding: number[] };

export async function upsertDocumentChunks(
  supabase: AppSupabaseClient,
  params: {
    url: string;
    title: string;
    locale?: string;
    chunks: ChunkWithEmbedding[];
  },
): Promise<string> {
  const { url, title, locale = "en", chunks } = params;

  const payload = chunks.map((c) => ({
    heading: c.heading,
    content: c.content,
    token_count: c.tokenCount,
    embedding: vectorLiteral(c.embedding),
  }));

  const { data, error } = await supabase.rpc("replace_document_chunks", {
    p_url: url,
    p_title: title,
    p_locale: locale,
    p_chunks: payload,
  });

  if (error || data == null) {
    throw new Error(
      `replace_document_chunks failed: ${error?.message ?? "no document id"}`,
    );
  }

  return data as string;
}