# nibie-docs-agent

RAG docs/support agent for [NibieRouter](https://router.nibie.app): pgvector retrieval with citations, tool calling, and evals.

See [SPEC.md](./SPEC.md) for architecture, milestones, and scope.

## Setup

1. Copy `.env.example` to `.env` and set `NIBIE_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply `supabase/migrations/0001_chunks.sql` on your Supabase project.
3. `npm install`
4. `npm run ingest` — crawl public docs, chunk, embed, upsert into pgvector.

## CLI

```bash
npm run ask -- "How do I set the base URL in Cursor?"
npm run ask -- --balance "What is my API key balance?"
```

Optional: `NIBIE_CHAT_MODEL=glm-5.3-flash` in `.env` for eval-style runs (default chat model is `nibierouter-free`).

`npm run retrieve -- "your question"` prints raw retrieved chunks (debug).

## Worker (chat UI)

From `worker/`:

1. `npx wrangler secret put NIBIE_API_KEY` (and `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Create a KV namespace, set its id in `wrangler.toml` under `RATE_LIMIT`.
3. `npx wrangler dev` — `GET /` is a minimal chat page; `POST /api/ask` runs the same agent (rate-limited per IP, no balance tool).

Do not commit secrets. This repo does not deploy the Worker automatically.

## Tests

`npm test` uses fixtures and mocks only (no network or API keys).