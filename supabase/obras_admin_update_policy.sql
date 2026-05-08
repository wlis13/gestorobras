alter table public.obras enable row level security;

create or replace function public.current_user_is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role = 'admin'
  );
$$;

drop policy if exists "Admins can update any obra" on public.obras;
drop policy if exists "Users can update own obras" on public.obras;

create policy "Users can update own obras"
on public.obras
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "Admins can update any obra"
on public.obras
for update
to authenticated
using (public.current_user_is_admin())
with check (public.current_user_is_admin());

-- Verificacoes uteis no SQL Editor do Supabase:
-- 1) Confirme se o usuario esta como admin:
-- select id, email, role from public.profiles where email = 'email-do-admin@exemplo.com';
--
-- 2) Se nao estiver, promova o usuario:
-- update public.profiles set role = 'admin' where email = 'email-do-admin@exemplo.com';
--
-- 3) Teste se a obra existe e quem e o dono:
-- select id, user_id, name, status, manual_status, updated_at from public.obras order by created_at desc limit 5;
