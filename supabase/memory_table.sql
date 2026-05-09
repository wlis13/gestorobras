create extension if not exists pgcrypto;

create table if not exists public.memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  category text not null default 'general',
  tags text[] not null default '{}',
  importance integer not null default 3 check (importance between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memory_user_updated_idx
on public.memory (user_id, updated_at desc);

create index if not exists memory_user_importance_idx
on public.memory (user_id, importance desc, updated_at desc);

create index if not exists memory_tags_idx
on public.memory using gin (tags);

create or replace function public.set_memory_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_memory_updated_at on public.memory;
create trigger set_memory_updated_at
before update on public.memory
for each row
execute function public.set_memory_updated_at();

alter table public.memory enable row level security;

drop policy if exists "Users can read own memory" on public.memory;
drop policy if exists "Users can insert own memory" on public.memory;
drop policy if exists "Users can update own memory" on public.memory;
drop policy if exists "Users can delete own memory" on public.memory;

create policy "Users can read own memory"
on public.memory
for select
to authenticated
using (user_id = auth.uid());

create policy "Users can insert own memory"
on public.memory
for insert
to authenticated
with check (user_id = auth.uid());

create policy "Users can update own memory"
on public.memory
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Users can delete own memory"
on public.memory
for delete
to authenticated
using (user_id = auth.uid());
