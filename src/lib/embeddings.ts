import { EMBEDDING_DIMS, EMBEDDING_MODEL, NIBIE_ROUTER_BASE } from "./config.js";

export type EmbedFn = (inputs: string[]) => Promise<number[][]>;

export function createNibieEmbedder(apiKey: string): EmbedFn {
  return async (inputs: string[]) => {
    if (inputs.length === 0) return [];
    const res = await fetch(`${NIBIE_ROUTER_BASE}/v1/embeddings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: inputs,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Embeddings failed (${res.status}): ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as {
      data: Array<{ embedding: number[]; index: number }>;
    };
    const sorted = [...json.data].sort((a, b) => a.index - b.index);
    if (sorted.length !== inputs.length) {
      throw new Error(
        `Embeddings batch returned ${sorted.length} rows for ${inputs.length} inputs`,
      );
    }
    return sorted.map((row) => {
      if (row.embedding.length !== EMBEDDING_DIMS) {
        throw new Error(
          `Expected ${EMBEDDING_DIMS} dims, got ${row.embedding.length}`,
        );
      }
      return row.embedding;
    });
  };
}

/** Batch embedder calls in groups to respect API limits. */
export function batchEmbed(
  embed: EmbedFn,
  inputs: string[],
  batchSize = 32,
): Promise<number[][]> {
  const batches: Promise<number[][]>[] = [];
  for (let i = 0; i < inputs.length; i += batchSize) {
    const slice = inputs.slice(i, i + batchSize);
    batches.push(embed(slice));
  }
  return Promise.all(batches).then((parts) => {
    const flat = parts.flat();
    if (flat.length !== inputs.length) {
      throw new Error(
        `Embedding count mismatch: expected ${inputs.length}, got ${flat.length}`,
      );
    }
    return flat;
  });
}