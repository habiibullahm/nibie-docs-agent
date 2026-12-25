import { createHash } from "node:crypto";
import {
  EMBEDDING_DIMS,
  MAX_METADATA_CONTENT_CHARS,
  STALE_CHUNK_DELETE_TAIL,
  VECTORIZE_INDEX_NAME,
} from "./config.js";
import type { ChunkWithEmbedding } from "../ingest/upsert.js";

export type ChunkMetadata = {
  url: string;
  title: string;
  heading: string;
  content: string;
  token_count: number;
};

export type VectorMatch = {
  id: string;
  score: number;
  metadata: ChunkMetadata;
};

export interface ChunkVectorReader {
  query(embedding: number[], topK: number): Promise<VectorMatch[]>;
}

export interface ChunkVectorIngest extends ChunkVectorReader {
  replaceUrlChunks(params: {
    url: string;
    title: string;
    chunks: ChunkWithEmbedding[];
  }): Promise<void>;
}

export function chunkVectorId(pageUrl: string, chunkIndex: number): string {
  return createHash("sha256")
    .update(`${pageUrl}\0${chunkIndex}`, "utf8")
    .digest("hex");
}

export function metadataContentForStore(content: string): string {
  if (content.length <= MAX_METADATA_CONTENT_CHARS) return content;
  return `${content.slice(0, MAX_METADATA_CONTENT_CHARS - 1)}…`;
}

export function buildChunkMetadata(
  url: string,
  title: string,
  chunk: ChunkWithEmbedding,
): ChunkMetadata {
  return {
    url,
    title,
    heading: chunk.heading,
    content: metadataContentForStore(chunk.content),
    token_count: chunk.tokenCount,
  };
}

function indexApiBase(accountId: string, indexName: string): string {
  return `https://api.cloudflare.com/client/v4/accounts/${accountId}/vectorize/v2/indexes/${indexName}`;
}

type RestVector = {
  id: string;
  values: number[];
  metadata: ChunkMetadata;
};

async function restUpsert(
  accountId: string,
  apiToken: string,
  indexName: string,
  vectors: RestVector[],
  fetchFn: typeof fetch,
): Promise<void> {
  if (vectors.length === 0) return;
  const res = await fetchFn(
    `${indexApiBase(accountId, indexName)}/upsert`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ vectors }),
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vectorize upsert failed (${res.status}): ${body.slice(0, 300)}`);
  }
}

async function restDeleteIds(
  accountId: string,
  apiToken: string,
  indexName: string,
  ids: string[],
  fetchFn: typeof fetch,
): Promise<void> {
  if (ids.length === 0) return;
  const res = await fetchFn(
    `${indexApiBase(accountId, indexName)}/delete-by-ids`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ids }),
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vectorize delete failed (${res.status}): ${body.slice(0, 300)}`);
  }
}

export function staleChunkIdsToDelete(
  pageUrl: string,
  newChunkCount: number,
  tail = STALE_CHUNK_DELETE_TAIL,
): string[] {
  const ids: string[] = [];
  for (let i = newChunkCount; i < newChunkCount + tail; i++) {
    ids.push(chunkVectorId(pageUrl, i));
  }
  return ids;
}

export function createRestVectorIngest(
  accountId: string,
  apiToken: string,
  indexName = VECTORIZE_INDEX_NAME,
  fetchFn: typeof fetch = fetch,
): ChunkVectorIngest {
  return {
    async replaceUrlChunks({ url, title, chunks }) {
      const vectors: RestVector[] = chunks.map((chunk, i) => ({
        id: chunkVectorId(url, i),
        values: chunk.embedding,
        metadata: buildChunkMetadata(url, title, chunk),
      }));
      await restUpsert(accountId, apiToken, indexName, vectors, fetchFn);
      await restDeleteIds(
        accountId,
        apiToken,
        indexName,
        staleChunkIdsToDelete(url, chunks.length),
        fetchFn,
      );
    },

    async query(embedding, topK) {
      const res = await fetchFn(
        `${indexApiBase(accountId, indexName)}/query`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            vector: embedding,
            topK,
            returnMetadata: true,
          }),
        },
      );
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Vectorize query failed (${res.status}): ${body.slice(0, 300)}`);
      }
      const json = (await res.json()) as {
        result?: {
          matches?: Array<{
            id: string;
            score: number;
            metadata?: Record<string, unknown>;
          }>;
        };
      };
      return parseMatches(json.result?.matches ?? []);
    },
  };
}

function parseMetadata(raw: Record<string, unknown> | undefined): ChunkMetadata | null {
  if (!raw) return null;
  const url = raw.url;
  const title = raw.title;
  const heading = raw.heading;
  const content = raw.content;
  const token_count = raw.token_count;
  if (
    typeof url !== "string" ||
    typeof title !== "string" ||
    typeof heading !== "string" ||
    typeof content !== "string"
  ) {
    return null;
  }
  return {
    url,
    title,
    heading,
    content,
    token_count:
      typeof token_count === "number"
        ? token_count
        : Number(token_count) || 0,
  };
}

function parseMatches(
  matches: Array<{
    id: string;
    score: number;
    metadata?: Record<string, unknown>;
  }>,
): VectorMatch[] {
  const out: VectorMatch[] = [];
  for (const m of matches) {
    const metadata = parseMetadata(m.metadata);
    if (!metadata) continue;
    out.push({ id: m.id, score: m.score, metadata });
  }
  return out;
}

/** Worker Vectorize binding adapter. */
export function createBindingVectorReader(index: VectorizeIndex): ChunkVectorReader {
  return {
    async query(embedding, topK) {
      if (embedding.length !== EMBEDDING_DIMS) {
        throw new Error(`Expected ${EMBEDDING_DIMS}-dim query vector`);
      }
      const result = await index.query(embedding, {
        topK,
        returnMetadata: true,
      });
      const matches = (result.matches ?? []) as Array<{
        id: string;
        score: number;
        metadata?: Record<string, unknown>;
      }>;
      return parseMatches(matches);
    },
  };
}