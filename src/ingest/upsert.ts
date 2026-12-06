import type { TextChunk } from "./chunk.js";
import type { ChunkVectorIngest } from "../lib/vectorize.js";

export type ChunkWithEmbedding = TextChunk & { embedding: number[] };

export async function upsertDocumentChunks(
  ingest: ChunkVectorIngest,
  params: {
    url: string;
    title: string;
    locale?: string;
    chunks: ChunkWithEmbedding[];
  },
): Promise<void> {
  const { url, title, chunks } = params;
  await ingest.replaceUrlChunks({ url, title, chunks });
}