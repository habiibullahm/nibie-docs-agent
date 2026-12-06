import type { AppSupabaseClient } from "../../src/lib/supabase.js";
import { EMBEDDING_DIMS } from "../../src/lib/config.js";

type Doc = {
  id: string;
  url: string;
  title: string;
  locale: string;
  fetched_at: string;
};
type Chunk = {
  id: string;
  document_id: string;
  heading: string;
  content: string;
  token_count: number;
  embedding: string;
  created_at: string;
  embeddingNums: number[];
};

type ChunkInput = {
  heading: string;
  content: string;
  token_count: number;
  embedding: string;
};

export type MockStore = {
  documents: Map<string, Doc>;
  chunks: Chunk[];
};

function parseVector(literal: string): number[] {
  const inner = literal.replace(/^\[/, "").replace(/\]$/, "");
  if (!inner.trim()) return new Array(EMBEDDING_DIMS).fill(0);
  return inner.split(",").map(Number);
}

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

export function getMockStore(client: AppSupabaseClient): MockStore {
  return (client as unknown as { __store: MockStore }).__store;
}

export function createMockSupabase(): AppSupabaseClient {
  const store: MockStore = {
    documents: new Map<string, Doc>(),
    chunks: [],
  };

  const client = {
    __store: store,
    from(table: string) {
      throw new Error(`Mock supabase: unexpected from(${table})`);
    },
    async rpc(
      fn: string,
      args: Record<string, unknown>,
    ) {
      if (fn === "replace_document_chunks") {
        const url = args.p_url as string;
        const title = args.p_title as string;
        const locale = (args.p_locale as string) || "en";
        const payload = (args.p_chunks as ChunkInput[]) ?? [];

        const existing = [...store.documents.values()].find((d) => d.url === url);
        const id = existing?.id ?? crypto.randomUUID();
        const doc: Doc = {
          id,
          url,
          title,
          locale,
          fetched_at: new Date().toISOString(),
        };
        store.documents.set(id, doc);

        for (let i = store.chunks.length - 1; i >= 0; i--) {
          if (store.chunks[i]?.document_id === id) store.chunks.splice(i, 1);
        }

        for (const r of payload) {
          store.chunks.push({
            id: crypto.randomUUID(),
            document_id: id,
            heading: r.heading,
            content: r.content,
            token_count: r.token_count,
            embedding: r.embedding,
            created_at: new Date().toISOString(),
            embeddingNums: parseVector(r.embedding),
          });
        }

        return { data: id, error: null };
      }

      if (fn === "match_chunks") {
        const q = parseVector(args.query_embedding as string);
        const matchCount = (args.match_count as number) ?? 5;
        const minSim = (args.min_similarity as number) ?? 0.3;

        const rows = store.chunks
          .map((c) => {
            const doc = store.documents.get(c.document_id);
            if (!doc) return null;
            const similarity = cosineSimilarity(c.embeddingNums, q);
            return {
              id: c.id,
              document_id: c.document_id,
              heading: c.heading,
              content: c.content,
              token_count: c.token_count,
              url: doc.url,
              title: doc.title,
              similarity,
            };
          })
          .filter(
            (r): r is NonNullable<typeof r> =>
              r !== null && r.similarity >= minSim,
          )
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, matchCount);

        return { data: rows, error: null };
      }

      return { data: null, error: { message: `unknown fn ${fn}` } };
    },
  };

  return client as unknown as AppSupabaseClient;
}