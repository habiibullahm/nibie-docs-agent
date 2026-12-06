# nibie-docs-agent

RAG docs/support agent for [NibieRouter](https://router.nibie.app): Cloudflare Vectorize retrieval with citations, tool calling, and evals.

See [SPEC.md](./SPEC.md) for architecture, milestones, and scope.

## Vectorize index

Create the index once (1536 dimensions, cosine — do not run from CI):

```bash
npx wrangler vectorize create nibie-docs --dimensions=1536 --metric=cosine
```

Bind it in `worker/wrangler.toml` (`index_name = "nibie-docs"`). Ingest and `npm run retrieve` / `npm run ask` use the Vectorize HTTP API with your account id and API token.

## Setup

1. Copy `.env.example` to `.env` and set `NIBIE_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN`.
2. Create the Vectorize index (command above).
3. `npm install`
4. `npm run ingest` — crawl public docs, chunk, embed, upsert into Vectorize.

## CLI

```bash
npm run ask -- "How do I set the base URL in Cursor?"
npm run ask -- --balance "What is my API key balance?"
```

Optional: `NIBIE_CHAT_MODEL=glm-5.3-flash` in `.env` for eval-style runs (default chat model is `nibierouter-free`).

`npm run retrieve -- "your question"` prints raw retrieved chunks (debug).

## Worker (chat UI)

From `worker/`:

1. `npx wrangler secret put NIBIE_API_KEY`
2. Create a KV namespace for rate limits; set its id in `wrangler.toml` under `RATE_LIMIT`.
3. `npx wrangler dev` — `GET /` is the chat page; `POST /api/ask` queries the `VECTORIZE` binding (rate-limited per IP, no balance tool).

Do not commit secrets. This repo does not deploy the Worker automatically.

## Tests

`npm test` uses fixtures and mocks only (no network or API keys).