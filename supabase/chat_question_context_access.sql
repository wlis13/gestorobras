-- Ensures ChatQuestion can read the app context through the authenticated user.
-- Apply this if the diagnostic says the Edge Function found 0 obras/materials
-- even though the app shows records for the logged-in user.

create or replace function public.current_user_is_admin()
returns boolean
language sql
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

alter table public.obras enable row level security;
alter table public.materials enable row level security;

grant select on public.obras to authenticated;
grant select on public.materials to authenticated;

drop policy if exists "Users can read own obras" on public.obras;
drop policy if exists "Admins can read any obra" on public.obras;
drop policy if exists "Authenticated users can read materials" on public.materials;

create policy "Users can read own obras"
on public.obras
for select
to authenticated
using (user_id = auth.uid());

create policy "Admins can read any obra"
on public.obras
for select
to authenticated
using (public.current_user_is_admin());

create policy "Authenticated users can read materials"
on public.materials
for select
to authenticated
using (true);
