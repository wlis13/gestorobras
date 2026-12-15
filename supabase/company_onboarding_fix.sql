-- GestorObras — correção do isolamento multi-empresa (lado banco)
-- Data: 2026-12-15
-- Idempotente: pode ser reaplicado sem efeito colateral.
--
-- Diagnóstico que motivou este arquivo:
--   * Leitura já estava isolada: usuário sem empresa via RLS enxerga
--     0 obras / 0 materials / 0 companies (provado por simulação com
--     role authenticated + claims JWT, em transação com rollback).
--   * FALHA REAL: a policy de UPDATE/INSERT em public.profiles só exigia
--     id = auth.uid(), sem proteger as colunas privilegiadas. Qualquer
--     usuário autenticado podia fazer, direto pela API REST:
--       update profiles set company_id = '<uuid de outra empresa>',
--                           company_role = 'owner', role = 'admin'
--     e passar a ler/escrever todos os dados daquela empresa
--     (provado em simulação com rollback: 0 -> 7 obras / 21 materials).
--
-- Correções:
--   1. Trigger em profiles que neutraliza company_id/company_role/role
--      em INSERT/UPDATE feitos pelos roles anon/authenticated.
--      Os RPCs create_my_company/accept_company_invite são
--      SECURITY DEFINER (rodam como owner), então continuam podendo
--      vincular o usuário — é o único caminho de vínculo.
--   2. Policies recriadas com current_company_id() IS NOT NULL explícito
--      e remoção das policies legadas duplicadas de profiles (role public).
--   3. accept_company_invite recusa quem já pertence a QUALQUER empresa
--      (antes aceitava re-vínculo/upgrade de role na mesma empresa).
--   4. create_my_company recusa quem já tem empresa
--      (antes devolvia a empresa atual silenciosamente).
--   5. companies UPDATE só para owner/admin da própria empresa
--      (removido o fallback created_by; SELECT mantém o fallback para
--      recuperação de cadastro parcial).
--   6. Revoga TRUNCATE/REFERENCES/TRIGGER (não passam por RLS) e o
--      EXECUTE anon nos RPCs de vínculo.

begin;

-- ---------------------------------------------------------------------
-- 1. Proteção das colunas privilegiadas de profiles
--    SECURITY INVOKER de propósito: current_user precisa refletir quem
--    chamou (authenticated/anon via PostgREST x owner dentro dos RPCs
--    SECURITY DEFINER x service_role/postgres administrativos).
-- ---------------------------------------------------------------------
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
security invoker
set search_path to 'public'
as $function$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.company_id := null;
      new.company_role := null;
      new.role := 'user';
    elsif tg_op = 'UPDATE' then
      new.id := old.id;
      new.company_id := old.company_id;
      new.company_role := old.company_role;
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists protect_profile_privileged_columns on public.profiles;
create trigger protect_profile_privileged_columns
  before insert or update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();

-- ---------------------------------------------------------------------
-- 2. Policies
-- ---------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.companies       enable row level security;
alter table public.company_invites enable row level security;
alter table public.obras           enable row level security;
alter table public.materials       enable row level security;

-- profiles: só a própria linha; vínculo/role só via RPC (trigger acima)
drop policy if exists "insert profile" on public.profiles;
drop policy if exists "select profile" on public.profiles;
drop policy if exists "update profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can read own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Users can read own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy "Users can insert own profile"
  on public.profiles for insert to authenticated
  with check (
    id = auth.uid()
    and company_id is null
    and company_role is null
    and role = 'user'
  );

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (
    id = auth.uid()
    and company_id is not distinct from public.current_company_id()
    and company_role is not distinct from public.current_company_role()
  )
  with check (
    id = auth.uid()
    and company_id is not distinct from public.current_company_id()
    and company_role is not distinct from public.current_company_role()
  );

-- obras: membros da empresa, e só com empresa definida
drop policy if exists "Company members can read obras" on public.obras;
drop policy if exists "Company members can insert obras" on public.obras;
drop policy if exists "Company members can update obras" on public.obras;
drop policy if exists "Company members can delete obras" on public.obras;

create policy "Company members can read obras"
  on public.obras for select to authenticated
  using (public.current_company_id() is not null and company_id = public.current_company_id());

create policy "Company members can insert obras"
  on public.obras for insert to authenticated
  with check (public.current_company_id() is not null and company_id = public.current_company_id());

create policy "Company members can update obras"
  on public.obras for update to authenticated
  using (public.current_company_id() is not null and company_id = public.current_company_id())
  with check (public.current_company_id() is not null and company_id = public.current_company_id());

create policy "Company members can delete obras"
  on public.obras for delete to authenticated
  using (public.current_company_id() is not null and company_id = public.current_company_id());

-- materials: leitura para membros, escrita para owner/admin
drop policy if exists "Company members can read materials" on public.materials;
drop policy if exists "Company managers can insert materials" on public.materials;
drop policy if exists "Company managers can update materials" on public.materials;
drop policy if exists "Company managers can delete materials" on public.materials;

create policy "Company members can read materials"
  on public.materials for select to authenticated
  using (public.current_company_id() is not null and company_id = public.current_company_id());

create policy "Company managers can insert materials"
  on public.materials for insert to authenticated
  with check (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

create policy "Company managers can update materials"
  on public.materials for update to authenticated
  using (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  )
  with check (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

create policy "Company managers can delete materials"
  on public.materials for delete to authenticated
  using (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

-- companies: lê a própria (ou a que criou e ainda não vinculou);
-- cria só sem empresa; atualiza só owner/admin da própria empresa
drop policy if exists "Users can read own company" on public.companies;
drop policy if exists "Users without company can create company" on public.companies;
drop policy if exists "Company managers can update own company" on public.companies;

create policy "Users can read own company"
  on public.companies for select to authenticated
  using (
    (public.current_company_id() is not null and id = public.current_company_id())
    or created_by = auth.uid()
  );

create policy "Users without company can create company"
  on public.companies for insert to authenticated
  with check (created_by = auth.uid() and public.current_company_id() is null);

create policy "Company managers can update own company"
  on public.companies for update to authenticated
  using (
    public.current_company_id() is not null
    and id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  )
  with check (
    public.current_company_id() is not null
    and id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

-- company_invites: só owner/admin da empresa dona do convite
drop policy if exists "Company managers can read invites" on public.company_invites;
drop policy if exists "Company managers can create invites" on public.company_invites;
drop policy if exists "Company managers can update invites" on public.company_invites;

create policy "Company managers can read invites"
  on public.company_invites for select to authenticated
  using (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

create policy "Company managers can create invites"
  on public.company_invites for insert to authenticated
  with check (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
    and created_by = auth.uid()
    and role = any (array['admin', 'member'])
  );

create policy "Company managers can update invites"
  on public.company_invites for update to authenticated
  using (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  )
  with check (
    public.current_company_id() is not null
    and company_id = public.current_company_id()
    and public.current_company_role() = any (array['owner', 'admin'])
  );

-- ---------------------------------------------------------------------
-- 3. accept_company_invite: recusa quem já tem empresa (qualquer uma)
-- ---------------------------------------------------------------------
create or replace function public.accept_company_invite(p_code text)
returns public.companies
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_user_email text;
  v_invite public.company_invites;
  v_company public.companies;
  v_current_company_id uuid;
begin
  if v_user_id is null then
    raise exception 'Usuario nao autenticado';
  end if;

  select email into v_user_email from auth.users where id = v_user_id;

  select * into v_invite
  from public.company_invites
  where code = public.normalize_invite_code(p_code)
  for update;

  if not found or v_invite.status <> 'pending' then
    raise exception 'Convite invalido ou ja utilizado';
  end if;

  if v_invite.expires_at <= now() then
    update public.company_invites set status = 'expired' where id = v_invite.id;
    raise exception 'Convite expirado. Peca um novo codigo.';
  end if;

  if v_invite.email is not null
     and lower(btrim(v_invite.email)) <> lower(coalesce(v_user_email, '')) then
    raise exception 'Este convite foi emitido para outro e-mail';
  end if;

  insert into public.profiles (id, email, role)
  values (v_user_id, v_user_email, 'user')
  on conflict (id) do nothing;

  select company_id into v_current_company_id
  from public.profiles
  where id = v_user_id;

  if v_current_company_id is not null then
    raise exception 'Voce ja pertence a uma empresa';
  end if;

  update public.profiles
  set company_id = v_invite.company_id,
      company_role = v_invite.role
  where id = v_user_id;

  update public.company_invites
  set status = 'accepted',
      accepted_by = v_user_id,
      accepted_at = now()
  where id = v_invite.id;

  select * into v_company from public.companies where id = v_invite.company_id;
  return v_company;
end;
$function$;

-- ---------------------------------------------------------------------
-- 4. create_my_company: só para quem ainda não tem empresa
-- ---------------------------------------------------------------------
create or replace function public.create_my_company(
  p_name text,
  p_legal_name text default null,
  p_tax_id text default null,
  p_address text default null,
  p_postal_code text default null,
  p_city text default null,
  p_phone text default null,
  p_email text default null,
  p_website text default null,
  p_logo_url text default null,
  p_branch text default null,
  p_color_palette text default null,
  p_budget_modules jsonb default '{}'::jsonb
)
returns public.companies
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user_id uuid := auth.uid();
  v_company public.companies;
  v_existing_id uuid;
begin
  if v_user_id is null then
    raise exception 'Usuario nao autenticado';
  end if;

  if p_name is null or btrim(p_name) = '' then
    raise exception 'Nome da empresa e obrigatorio';
  end if;

  insert into public.profiles (id, email, role)
  select v_user_id, u.email, 'user'
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do nothing;

  select company_id into v_existing_id
  from public.profiles
  where id = v_user_id;

  if v_existing_id is not null then
    raise exception 'Voce ja pertence a uma empresa';
  end if;

  insert into public.companies (
    name, legal_name, tax_id, address, postal_code, city,
    phone, email, website, logo_url, branch, color_palette,
    budget_modules, created_by
  ) values (
    btrim(p_name), p_legal_name, p_tax_id, p_address, p_postal_code, p_city,
    p_phone, p_email, p_website, p_logo_url, p_branch, p_color_palette,
    coalesce(p_budget_modules, '{}'::jsonb), v_user_id
  )
  returning * into v_company;

  update public.profiles
  set company_id = v_company.id,
      company_role = 'owner'
  where id = v_user_id;

  return v_company;
end;
$function$;

-- ---------------------------------------------------------------------
-- 5. Grants: sem TRUNCATE/REFERENCES/TRIGGER para anon/authenticated
--    (TRUNCATE não passa por RLS); RPCs de vínculo só autenticado.
--    preview_company_invite continua acessível (código é o segredo e
--    o app pode mostrar a prévia antes do aceite).
-- ---------------------------------------------------------------------
revoke truncate, references, trigger
  on public.profiles, public.companies, public.company_invites,
     public.obras, public.materials
  from anon, authenticated;

revoke execute on function public.accept_company_invite(text) from anon;
revoke execute on function public.create_my_company(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb
) from anon;
grant execute on function public.accept_company_invite(text) to authenticated;
grant execute on function public.create_my_company(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb
) to authenticated;

commit;
