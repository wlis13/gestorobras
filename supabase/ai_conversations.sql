create extension if not exists pgcrypto;

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Nova conversa',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.ai_conversations
alter column user_id set default auth.uid();

alter table public.ai_messages
alter column user_id set default auth.uid();

grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, delete on public.ai_messages to authenticated;

create index if not exists ai_conversations_user_updated_idx
on public.ai_conversations (user_id, updated_at desc);

create index if not exists ai_messages_conversation_created_idx
on public.ai_messages (conversation_id, created_at desc);

create index if not exists ai_messages_user_created_idx
on public.ai_messages (user_id, created_at desc);

create or replace function public.set_ai_conversation_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_ai_conversation_updated_at on public.ai_conversations;
create trigger set_ai_conversation_updated_at
before update on public.ai_conversations
for each row
execute function public.set_ai_conversation_updated_at();

create or replace function public.touch_ai_conversation_from_message()
returns trigger
language plpgsql
as $$
begin
  update public.ai_conversations
  set updated_at = now()
  where id = new.conversation_id;

  return new;
end;
$$;

drop trigger if exists touch_ai_conversation_from_message on public.ai_messages;
create trigger touch_ai_conversation_from_message
after insert on public.ai_messages
for each row
execute function public.touch_ai_conversation_from_message();

alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;

drop policy if exists "Users can read own AI conversations" on public.ai_conversations;
drop policy if exists "Users can insert own AI conversations" on public.ai_conversations;
drop policy if exists "Users can update own AI conversations" on public.ai_conversations;
drop policy if exists "Users can delete own AI conversations" on public.ai_conversations;

create policy "Users can read own AI conversations"
on public.ai_conversations
for select
to authenticated
using (user_id = auth.uid());

create policy "Users can insert own AI conversations"
on public.ai_conversations
for insert
to authenticated
with check (user_id = auth.uid());

create policy "Users can update own AI conversations"
on public.ai_conversations
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Users can delete own AI conversations"
on public.ai_conversations
for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can read own AI messages" on public.ai_messages;
drop policy if exists "Users can insert own AI messages" on public.ai_messages;
drop policy if exists "Users can delete own AI messages" on public.ai_messages;

create policy "Users can read own AI messages"
on public.ai_messages
for select
to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.ai_conversations c
    where c.id = ai_messages.conversation_id
      and c.user_id = auth.uid()
  )
);

create policy "Users can insert own AI messages"
on public.ai_messages
for insert
to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.ai_conversations c
    where c.id = conversation_id
      and c.user_id = auth.uid()
  )
);

create policy "Users can delete own AI messages"
on public.ai_messages
for delete
to authenticated
using (
  user_id = auth.uid()
  and exists (
    select 1
    from public.ai_conversations c
    where c.id = ai_messages.conversation_id
      and c.user_id = auth.uid()
  )
);
