import { batchEmbed, type EmbedFn } from "../lib/embeddings.js";
import { chunkPage } from "./chunk.js";
import { stripChrome, extractPageTitle } from "./html.js";
import type { CrawledPage } from "./crawl.js";
import { upsertDocumentChunks, type ChunkWithEmbedding } from "./upsert.js";
import type { AppSupabaseClient } from "../lib/supabase.js";

export async function ingestPage(
  supabase: AppSupabaseClient,
  embed: EmbedFn,
  page: CrawledPage,
): Promise<number> {
  const $ = stripChrome(page.html);
  const title = extractPageTitle($);
  const chunks = chunkPage($);
  if (chunks.length === 0) return 0;

  const embeddings = await batchEmbed(
    embed,
    chunks.map((c) => c.content),
  );

  const withEmbeddings: ChunkWithEmbedding[] = chunks.map((c, i) => ({
    ...c,
    embedding: embeddings[i] ?? [],
  }));

  await upsertDocumentChunks(supabase, {
    url: page.url,
    title,
    chunks: withEmbeddings,
  });

  return chunks.length;
}