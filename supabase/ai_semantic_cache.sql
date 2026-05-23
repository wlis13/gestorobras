create extension if not exists pgcrypto;

create table if not exists public.ai_semantic_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question text not null,
  normalized_question text not null,
  answer text not null,
  intent text not null default 'casual',
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_semantic_cache_user_intent_updated_idx
on public.ai_semantic_cache (user_id, intent, updated_at desc);

create or replace function public.set_ai_semantic_cache_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_ai_semantic_cache_updated_at on public.ai_semantic_cache;
create trigger set_ai_semantic_cache_updated_at
before update on public.ai_semantic_cache
for each row
execute function public.set_ai_semantic_cache_updated_at();

alter table public.ai_semantic_cache enable row level security;

grant select, insert, delete on public.ai_semantic_cache to authenticated;

drop policy if exists "Users can read own AI semantic cache" on public.ai_semantic_cache;
drop policy if exists "Users can insert own AI semantic cache" on public.ai_semantic_cache;
drop policy if exists "Users can delete own AI semantic cache" on public.ai_semantic_cache;

create policy "Users can read own AI semantic cache"
on public.ai_semantic_cache
for select
to authenticated
using (user_id = auth.uid());

create policy "Users can insert own AI semantic cache"
on public.ai_semantic_cache
for insert
to authenticated
with check (user_id = auth.uid());

create policy "Users can delete own AI semantic cache"
on public.ai_semantic_cache
for delete
to authenticated
using (user_id = auth.uid());
