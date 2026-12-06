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

-- Atomically upsert a document and replace its chunks (single transaction).
create or replace function replace_document_chunks(
  p_url text,
  p_title text,
  p_locale text,
  p_chunks jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_doc_id uuid;
  elem jsonb;
begin
  insert into documents (url, title, locale, fetched_at)
  values (p_url, p_title, coalesce(nullif(p_locale, ''), 'en'), now())
  on conflict (url) do update
    set title = excluded.title,
        locale = excluded.locale,
        fetched_at = excluded.fetched_at
  returning id into v_doc_id;

  delete from chunks where document_id = v_doc_id;

  if p_chunks is not null and jsonb_typeof(p_chunks) = 'array' then
    for elem in select value from jsonb_array_elements(p_chunks) as t(value)
    loop
      insert into chunks (document_id, heading, content, token_count, embedding)
      values (
        v_doc_id,
        elem ->> 'heading',
        elem ->> 'content',
        (elem ->> 'token_count')::int,
        (elem ->> 'embedding')::vector(1536)
      );
    end loop;
  end if;

  return v_doc_id;
end;
$$;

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