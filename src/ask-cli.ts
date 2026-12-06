#!/usr/bin/env node
import { askAgent } from "./agent.js";
import { chatModelFromEnv } from "./lib/config.js";
import { createNibieEmbedder } from "./lib/embeddings.js";
import { createServiceClient } from "./lib/supabase.js";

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
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
if (!apiKey || !supabaseUrl || !serviceKey) {
  console.error("Set NIBIE_API_KEY, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const supabase = createServiceClient(supabaseUrl, serviceKey);
const embed = createNibieEmbedder(apiKey);

const result = await askAgent({
  question,
  supabase,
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