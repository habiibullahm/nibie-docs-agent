-- Nibie docs agent: document chunks with pgvector embeddings
create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  url text not null unique,
  title text not null,
  locale text not null default 'en',
  fetched_at timestamptz not null default now()
);

create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  heading text not null,
  content text not null,
  token_count int not null,
  embedding vector(1536) not null,
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_id_idx on chunks (document_id);
create index if not exists chunks_embedding_idx on chunks using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- Cosine similarity search; filters by minimum similarity (1 - cosine distance).
create or replace function match_chunks(
  query_embedding vector(1536),
  match_count int default 5,
  min_similarity float default 0.3
)
returns table (
  id uuid,
  document_id uuid,
  heading text,
  content text,
  token_count int,
  url text,
  title text,
  similarity float
)
language sql
stable
as $$
  select
    c.id,
    c.document_id,
    c.heading,
    c.content,
    c.token_count,
    d.url,
    d.title,
    1 - (c.embedding <=> query_embedding) as similarity
  from chunks c
  join documents d on d.id = c.document_id
  where 1 - (c.embedding <=> query_embedding) >= min_similarity
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

alter table documents enable row level security;
alter table chunks enable row level security;

-- No policies for anon/authenticated write access; service role bypasses RLS.