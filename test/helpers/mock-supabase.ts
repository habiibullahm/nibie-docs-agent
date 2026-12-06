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

export function createMockSupabase(): AppSupabaseClient {
  const documents = new Map<string, Doc>();
  const chunks: Chunk[] = [];

  const client = {
    from(table: string) {
      if (table === "documents") {
        return {
          upsert(row: Doc, opts?: { onConflict?: string }) {
            const existing = [...documents.values()].find((d) => d.url === row.url);
            const id = existing?.id ?? crypto.randomUUID();
            const doc: Doc = {
              id,
              url: row.url,
              title: row.title,
              locale: row.locale ?? "en",
              fetched_at: row.fetched_at ?? new Date().toISOString(),
            };
            documents.set(id, doc);
            return {
              select() {
                return {
                  single: async () => ({ data: doc, error: null }),
                };
              },
            };
          },
        };
      }
      if (table === "chunks") {
        return {
          delete() {
            return {
              eq(_col: string, documentId: string) {
                for (let i = chunks.length - 1; i >= 0; i--) {
                  if (chunks[i]?.document_id === documentId) chunks.splice(i, 1);
                }
                return Promise.resolve({ error: null });
              },
            };
          },
          insert(rows: Array<Omit<Chunk, "id" | "created_at" | "embeddingNums"> & { embedding: string }>) {
            for (const r of rows) {
              chunks.push({
                id: crypto.randomUUID(),
                document_id: r.document_id,
                heading: r.heading,
                content: r.content,
                token_count: r.token_count,
                embedding: r.embedding,
                created_at: new Date().toISOString(),
                embeddingNums: parseVector(r.embedding),
              });
            }
            return Promise.resolve({ error: null });
          },
        };
      }
      throw new Error(`Unknown table ${table}`);
    },
    async rpc(
      fn: string,
      args: {
        query_embedding: string;
        match_count?: number;
        min_similarity?: number;
      },
    ) {
      if (fn !== "match_chunks") {
        return { data: null, error: { message: "unknown fn" } };
      }
      const q = parseVector(args.query_embedding);
      const matchCount = args.match_count ?? 5;
      const minSim = args.min_similarity ?? 0.3;

      const rows = chunks
        .map((c) => {
          const doc = documents.get(c.document_id);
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
        .filter((r): r is NonNullable<typeof r> => r !== null && r.similarity >= minSim)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, matchCount);

      return { data: rows, error: null };
    },
  };

  return client as unknown as AppSupabaseClient;
}