import type { EmbedFn } from "../../src/lib/embeddings.js";
import { EMBEDDING_DIMS } from "../../src/lib/config.js";

/** Deterministic pseudo-embeddings from text (fixture tests only). */
export function mockEmbedder(): EmbedFn {
  return async (inputs: string[]) =>
    inputs.map((text) => textToVector(text));
}

export function textToVector(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMS).fill(0);
  for (let i = 0; i < text.length; i++) {
    const idx = i % EMBEDDING_DIMS;
    v[idx] = (v[idx] ?? 0) + text.charCodeAt(i) / 1000;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}