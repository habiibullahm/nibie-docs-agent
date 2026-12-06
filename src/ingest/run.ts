import { createNibieEmbedder } from "../lib/embeddings.js";
import { createServiceClient } from "../lib/supabase.js";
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
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");

  const supabase = createServiceClient(supabaseUrl, serviceKey);
  const embed = createNibieEmbedder(apiKey);
  const pages = await crawlAll();

  let totalChunks = 0;
  for (const page of pages) {
    const n = await ingestPage(supabase, embed, page);
    console.log(`Ingested ${n} chunks from ${page.url}`);
    totalChunks += n;
  }
  console.log(`Done. ${totalChunks} chunks across ${pages.length} pages.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});