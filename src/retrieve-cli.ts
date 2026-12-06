import { createNibieEmbedder } from "./lib/embeddings.js";
import { createRestVectorIngest } from "./lib/vectorize.js";
import { retrieveChunks } from "./retrieve.js";

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`Missing ${name}.`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const query = process.argv.slice(2).join(" ").trim();
  if (!query) {
    console.error("Usage: npm run retrieve -- <question>");
    process.exit(1);
  }

  const store = createRestVectorIngest(
    requireEnv("CLOUDFLARE_ACCOUNT_ID"),
    requireEnv("CLOUDFLARE_API_TOKEN"),
  );
  const embed = createNibieEmbedder(requireEnv("NIBIE_API_KEY"));

  const chunks = await retrieveChunks(store, embed, query);
  if (chunks.length === 0) {
    console.log("No matching chunks above similarity floor.");
    return;
  }
  chunks.forEach((c, i) => {
    console.log(
      `\n[${i + 1}] ${c.heading} — ${c.url} (sim=${c.similarity.toFixed(3)})\n${c.content.slice(0, 400)}…`,
    );
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});