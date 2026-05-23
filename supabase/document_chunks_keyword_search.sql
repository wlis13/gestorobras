create index if not exists document_chunks_text_search_idx
on public.document_chunks
using gin (to_tsvector('simple', coalesce(chunk_text, '') || ' ' || coalesce(section, '')));

create index if not exists documents_text_search_idx
on public.documents
using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(manufacturer, '') || ' ' || coalesce(category, '')));

create or replace function public.keyword_document_chunks(
  query_text text,
  match_count int default 12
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
  with q as (
    select websearch_to_tsquery('simple', coalesce(query_text, '')) as query
  )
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
    greatest(
      ts_rank_cd(
        to_tsvector('simple', coalesce(dc.chunk_text, '') || ' ' || coalesce(dc.section, '')),
        q.query
      ),
      ts_rank_cd(
        to_tsvector('simple', coalesce(d.title, '') || ' ' || coalesce(d.manufacturer, '') || ' ' || coalesce(d.category, '')),
        q.query
      ),
      0.01
    )::float as similarity
  from public.document_chunks dc
  join public.documents d on d.id = dc.document_id
  cross join q
  where q.query @@ to_tsvector('simple', coalesce(dc.chunk_text, '') || ' ' || coalesce(dc.section, ''))
     or q.query @@ to_tsvector('simple', coalesce(d.title, '') || ' ' || coalesce(d.manufacturer, '') || ' ' || coalesce(d.category, ''))
  order by similarity desc
  limit match_count;
$$;

grant execute on function public.keyword_document_chunks(text, int) to authenticated;
