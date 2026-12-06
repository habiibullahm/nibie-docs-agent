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

  const { data: doc, error: docError } = await supabase
    .from("documents")
    .upsert(
      { url, title, locale, fetched_at: new Date().toISOString() },
      { onConflict: "url" },
    )
    .select("id")
    .single();

  if (docError || !doc) {
    throw new Error(`Document upsert failed: ${docError?.message ?? "no row"}`);
  }

  const { error: delError } = await supabase
    .from("chunks")
    .delete()
    .eq("document_id", doc.id);
  if (delError) {
    throw new Error(`Chunk delete failed: ${delError.message}`);
  }

  if (chunks.length === 0) return doc.id;

  const rows = chunks.map((c) => ({
    document_id: doc.id,
    heading: c.heading,
    content: c.content,
    token_count: c.tokenCount,
    embedding: vectorLiteral(c.embedding),
  }));

  const { error: insError } = await supabase.from("chunks").insert(rows);
  if (insError) {
    throw new Error(`Chunk insert failed: ${insError.message}`);
  }

  return doc.id;
}