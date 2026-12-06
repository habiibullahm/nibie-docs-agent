# nibie-docs-agent

RAG docs/support agent for [NibieRouter](https://router.nibie.app): pgvector retrieval with citations, tool calling, and evals.

See [SPEC.md](./SPEC.md) for architecture, milestones, and scope.

## PR 1 — ingest & retrieve

1. Copy `.env.example` to `.env` and set `NIBIE_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. Apply `supabase/migrations/0001_chunks.sql` on your Supabase project.
3. `npm install`
4. `npm run ingest` — crawl public docs, chunk, embed, upsert into pgvector.
5. `npm run retrieve -- "your question"` — print top chunks with source URLs.

`npm test` uses HTML fixtures only (no network or API keys).
