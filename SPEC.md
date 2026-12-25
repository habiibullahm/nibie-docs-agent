# Nibie Docs Agent

Portfolio project for Muhammad (Habib / habiibullahm): a docs/support agent for [NibieRouter](https://router.nibie.app), an OpenAI-compatible AI API gateway. Scout-approved 6 Dec 2026 (Asia/Jakarta). Due 31 Jan 2027.

This demonstrates RAG, tool calling, and LLM evals. It is not a `router-nibie` feature and must never expose that private repo’s internals or secrets.

## Product

A visitor asks about NibieRouter (API usage, pricing, limits, Cursor setup, terms). The agent retrieves cited public-doc passages and, when a live number is needed, calls a tool. It answers in English, lists sources, and says it doesn’t know when the docs don’t cover the question.

The CV surface is a small rate-limited chat page, plus a CLI.

**Success metric:** on a frozen 25-question eval set, retrieval hit rate ≥ 80% and keypoint coverage ≥ 80%, with every answer either citing a real source URL or explicitly abstaining. Numbers go in the README.

## Decisions

**Repo.** New public repo `habiibullahm/nibie-docs-agent`. Habib creates the empty repo. Do not add this code to private `habiibullahm/router-nibie`.

**Vector store.** Cloudflare **Vectorize** index `nibie-docs` (1536 dims, cosine). Chunk text and fields live in vector metadata (`url`, `title`, `heading`, `content`, `token_count`); content is truncated to stay under metadata limits. Ingest uses the Vectorize REST API (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`). The Worker queries via the `VECTORIZE` binding. Re-ingest deletes stale vector ids beyond the new chunk count for each URL.

**Deploy.** Cloudflare Worker free tier on `*.workers.dev`. One Worker serves `GET /` (chat UI) and `POST /api/ask`. CLI: `npm run ask`. No paid plans, no required custom domain, no spend.

**Models (dogfood NibieRouter).** All calls go to `https://router.nibie.app/v1` with a server-side `NIBIE_API_KEY`. Chat: `POST /v1/chat/completions` with **`glm-5.3-flash`** (cheapest chat as of 6 Dec 2026: $0.015 / 1M in, $0.25 / 1M out). Embeddings: `POST /v1/embeddings` with **`text-embedding-3-small`** ($0.024 / 1M, 8191 context, 1536 dims) — cheaper than `gemini-embedding-001` or `text-embedding-3-large`. Do not use `nibierouter-free` (non-ZDR, shared 429s, 4,096 output cap). Paid models may charge a per-request minimum (~$0.00027); batch embedding inputs. Prefer `usage.cost` for cost accounting. No LangChain/LangGraph.

**Public demo vs eval models.** The public demo chat (PR 2) will use model **`nibierouter-free`** so visitors can try the UI without billed usage. The eval runner (PR 3) will use the pinned **`glm-5.3-flash`** so latency and cost metrics stay stable across runs.

**Corpus.** Scrape the live public site only. `router-nibie` is private; do not ingest its internal `docs/` or `content/*.ts`. Include `/en`, `/en/docs`, `/en/pricing`, `/en/terms`, `/en/privacy`, and `/api-cursor-claude-code`. Skip `/en/models` price cards (stale; live prices come from the tool), `/en/rankings`, login-gated routes, and Indonesian duplicates of English pages. Unique copy is small (~4–8k words). API docs are a short page at `/en/docs` (no `/docs/*` subguides).

**Chunk + retrieve.** Strip nav. Split on `h1`–`h3`, ~500–800 tokens, 80-token overlap. Store `url`, `title`, `heading`, `content`, `token_count` in Vectorize metadata with 1536-d embeddings. Embed the query with the same model; query topK=5 with cosine, drop hits below a documented floor (start at 0.3, tune in PR 3).

**Citations.** Close every answer with `[1] <heading> — <https://url>`. Cite only retrieved chunks. If nothing is relevant, abstain and cite nothing.

**Tools + loop.** Primary tool: `lookup_models` (`GET /v1/models` or `/api/models`, public, no auth) filtered by id/owner/mode, returning name, mode, and USD price per 1M tokens. CLI-only optional tool: `get_balance` via `GET /v1/key` with the **caller’s** user key (unauth returns 401; worker tests expect `{ data: { balance, currency: "USD" } }`). Never use an admin key; never put balance lookup on the public chat page. TypeScript agent loop, max 2 tool rounds, OpenAI `tools` on chat completions. If the model skips `tool_calls`, a small intent heuristic may still call `lookup_models` for price/list questions. On tool failure (timeout, 429, 5xx, bad payload), say the live lookup failed and answer from retrieved docs only. No tight retry loop.

**Public chat safety.** Server key never goes to the browser. Rate-limit `/api/ask` (e.g. 10 requests/IP/day). No user-supplied keys in the web UI.

## Eval (PR 3)

`eval/questions.json`: 25 English questions.

- ~16 retrieval items with `expected_urls` and `keypoints` (base URL, auth headers, embeddings route, 402 / QRIS Rp10.000, free-model daily limits and 00:00 WIB reset, no refunds, Cursor base URL, `previous_response_id` gap, free-model data warning).
- ~5 `requires_tool` items whose facts come from live `/v1/models` (e.g. today’s `glm-5.3-flash` price).
- ~4 unanswerable controls (a named user’s balance, unpublished admin features, private-repo internals).

`npm run eval` runs the real pipeline, writes `eval/results.md`, and prints retrieval hit rate (an `expected_url` is in top-k; abstain items must abstain), keypoint coverage (deterministic checks, not an LLM-only judge), citation precision (cited URLs ⊆ retrieved URLs), p50/p95 latency, and cost from `usage.cost`. Commit the question file. Refresh results + README in PR 3. Live eval needs keys, so do not gate CI on it.

## Milestones

1. **PR 1 — by 20 Dec 2026.** Scaffold, crawl/chunk/embed/retrieve, pgvector migration, fixture tests. No chat UI, no eval yet.
2. **PR 2 — by 11 Jan 2027.** Agent loop, `lookup_models` + failure fallback, rate-limited chat page, CLI, free-tier Worker deploy.
3. **PR 3 — by 31 Jan 2027.** 25-question eval, README with architecture, metrics, and a demo link for Habib’s CV.

## Out of scope

LangChain, fine-tuning, demo accounts, writes to NibieRouter, admin APIs, ingesting the private repo, using `nibie` or `teman-ai` databases, paid plans, and any production change to `router-nibie`.