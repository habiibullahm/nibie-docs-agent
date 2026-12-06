import { createNibieEmbedder } from "../lib/embeddings.js";
import { createRestVectorIngest } from "../lib/vectorize.js";
import { crawlAll } from "./crawl.js";
import { ingestPage } from "./pipeline.js";

function requireEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill in values.`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const apiKey = requireEnv("NIBIE_API_KEY");
  const accountId = requireEnv("CLOUDFLARE_ACCOUNT_ID");
  const cfToken = requireEnv("CLOUDFLARE_API_TOKEN");

  const ingest = createRestVectorIngest(accountId, cfToken);
  const embed = createNibieEmbedder(apiKey);
  const pages = await crawlAll();

  let totalChunks = 0;
  for (const page of pages) {
    const n = await ingestPage(ingest, embed, page);
    console.log(`Ingested ${n} chunks from ${page.url}`);
    totalChunks += n;
  }
  console.log(`Done. ${totalChunks} chunks across ${pages.length} pages.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});