import { describe, expect, it } from "vitest";
import { batchEmbed, type EmbedFn } from "../src/lib/embeddings.js";

describe("batchEmbed", () => {
  it("throws when the embedder returns fewer vectors than inputs", async () => {
    const badEmbed: EmbedFn = async (inputs) =>
      inputs.slice(0, Math.max(0, inputs.length - 1)).map(() => [0.1]);

    await expect(batchEmbed(badEmbed, ["a", "b", "c"])).rejects.toThrow(
      /Embedding count mismatch/,
    );
  });
});