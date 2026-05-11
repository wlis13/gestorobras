alter table public.ai_conversations
alter column user_id set default auth.uid();

alter table public.ai_messages
alter column user_id set default auth.uid();

grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, delete on public.ai_messages to authenticated;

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
    where c.id = ai_messages.conversation_id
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
