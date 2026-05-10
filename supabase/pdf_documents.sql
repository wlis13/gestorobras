create extension if not exists vector;
create extension if not exists pgcrypto;

create or replace function public.current_user_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_url text not null unique,
  manufacturer text,
  category text,
  content_hash text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_text text not null,
  embedding vector(768),
  page integer,
  section text,
  chunk_index integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists documents_source_url_idx on public.documents (source_url);
create index if not exists document_chunks_document_idx on public.document_chunks (document_id, chunk_index);
create index if not exists document_chunks_embedding_idx
on public.document_chunks using ivfflat (embedding vector_cosine_ops)
with (lists = 100);

create or replace function public.set_documents_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_documents_updated_at on public.documents;
create trigger set_documents_updated_at
before update on public.documents
for each row
execute function public.set_documents_updated_at();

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

alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;

drop policy if exists "Authenticated users can read documents" on public.documents;
drop policy if exists "Admins can manage documents" on public.documents;
drop policy if exists "Authenticated users can read document chunks" on public.document_chunks;
drop policy if exists "Admins can manage document chunks" on public.document_chunks;

create policy "Authenticated users can read documents"
on public.documents
for select
to authenticated
using (true);

create policy "Admins can manage documents"
on public.documents
for all
to authenticated
using (public.current_user_is_admin())
with check (public.current_user_is_admin());

create policy "Authenticated users can read document chunks"
on public.document_chunks
for select
to authenticated
using (true);

create policy "Admins can manage document chunks"
on public.document_chunks
for all
to authenticated
using (public.current_user_is_admin())
with check (public.current_user_is_admin());
