#!/usr/bin/env node
import { askAgent } from "./agent.js";
import { chatModelFromEnv } from "./lib/config.js";
import { createNibieEmbedder } from "./lib/embeddings.js";
import { createRestVectorIngest } from "./lib/vectorize.js";

function usage(): never {
  console.error(`Usage: npm run ask -- [--balance] "your question"`);
  process.exit(1);
}

const args = process.argv.slice(2);
let enableBalance = false;
const positional: string[] = [];
for (const a of args) {
  if (a === "--balance") enableBalance = true;
  else positional.push(a);
}
const question = positional.join(" ").trim();
if (!question) usage();

const apiKey = process.env.NIBIE_API_KEY?.trim();
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const cfToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
if (!apiKey || !accountId || !cfToken) {
  console.error(
    "Set NIBIE_API_KEY, CLOUDFLARE_ACCOUNT_ID, and CLOUDFLARE_API_TOKEN in .env",
  );
  process.exit(1);
}

const store = createRestVectorIngest(accountId, cfToken);
const embed = createNibieEmbedder(apiKey);

const result = await askAgent({
  question,
  store,
  embed,
  apiKey,
  chatModel: chatModelFromEnv(),
  enableBalanceTool: enableBalance,
});

console.log(result.answer);
if (result.sources.length > 0) {
  console.log("");
  for (const s of result.sources) {
    console.log(`[${s.index}] ${s.heading} — ${s.url}`);
  }
}