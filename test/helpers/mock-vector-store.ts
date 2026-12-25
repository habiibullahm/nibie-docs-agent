import { EMBEDDING_DIMS } from "../../src/lib/config.js";
import type { ChunkWithEmbedding } from "../../src/ingest/upsert.js";
import {
  buildChunkMetadata,
  chunkVectorId,
  staleChunkIdsToDelete,
  type ChunkVectorIngest,
  type VectorMatch,
} from "../../src/lib/vectorize.js";

type Stored = {
  id: string;
  values: number[];
  metadata: ReturnType<typeof buildChunkMetadata>;
};

export type MockVectorState = {
  vectors: Map<string, Stored>;
};

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
    na += (a[i] ?? 0) ** 2;
    nb += (b[i] ?? 0) ** 2;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (!denom) return 0;
  return dot / denom;
}

export function getMockVectorState(ingest: ChunkVectorIngest): MockVectorState {
  return (ingest as unknown as { __state: MockVectorState }).__state;
}

export function createMockVectorIngest(): ChunkVectorIngest {
  const state: MockVectorState = { vectors: new Map() };

  const ingest: ChunkVectorIngest = {
    __state: state,
    async replaceUrlChunks({ url, title, chunks }) {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]!;
        const id = chunkVectorId(url, i);
        state.vectors.set(id, {
          id,
          values: chunk.embedding,
          metadata: buildChunkMetadata(url, title, chunk),
        });
      }
      for (const staleId of staleChunkIdsToDelete(url, chunks.length)) {
        state.vectors.delete(staleId);
      }
    },
    async query(embedding, topK) {
      if (embedding.length !== EMBEDDING_DIMS) {
        throw new Error(`Expected ${EMBEDDING_DIMS} dims`);
      }
      const matches: VectorMatch[] = [];
      for (const row of state.vectors.values()) {
        matches.push({
          id: row.id,
          score: cosineSimilarity(embedding, row.values),
          metadata: row.metadata,
        });
      }
      return matches
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);
    },
  } as ChunkVectorIngest & { __state: MockVectorState };

  return ingest;
}

export async function mockReplaceUrlChunks(
  ingest: ChunkVectorIngest,
  url: string,
  title: string,
  chunks: ChunkWithEmbedding[],
): Promise<void> {
  await ingest.replaceUrlChunks({ url, title, chunks });
}