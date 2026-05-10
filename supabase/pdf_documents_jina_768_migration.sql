-- Use este arquivo apenas se voce ja criou as tabelas documents/document_chunks
-- com embedding vector(1536) e agora vai usar Jina embeddings 768 dimensoes.
--
-- Importante: isso remove os chunks ja indexados, porque embeddings de 1536
-- dimensoes nao sao compativeis com embeddings Jina de 768 dimensoes.

drop function if exists public.match_document_chunks(vector(1536), int, float);
drop function if exists public.match_document_chunks(vector(768), int, float);

drop index if exists public.document_chunks_embedding_idx;

truncate table public.document_chunks;

alter table public.document_chunks
alter column embedding type vector(768);

create index if not exists document_chunks_embedding_idx
on public.document_chunks using ivfflat (embedding vector_cosine_ops)
with (lists = 100);

create or replace function public.match_document_chunks(
  query_embedding vector(768),
  match_count int default 6,
  match_threshold float default 0.72
)
returns table (
  id uuid,
  document_id uuid,
  title text,
  source_url text,
  manufacturer text,
  category text,
  chunk_text text,
  page integer,
  section text,
  similarity float
)
language sql stable
as $$
  select
    dc.id,
    dc.document_id,
    d.title,
    d.source_url,
    d.manufacturer,
    d.category,
    dc.chunk_text,
    dc.page,
    dc.section,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  join public.documents d on d.id = dc.document_id
  where dc.embedding is not null
    and 1 - (dc.embedding <=> query_embedding) >= match_threshold
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

grant select on public.documents to authenticated;
grant select on public.document_chunks to authenticated;
grant execute on function public.match_document_chunks(vector(768), int, float) to authenticated;
