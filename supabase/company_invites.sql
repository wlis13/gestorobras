-- ============================================================================
-- company_invites.sql
-- Convites de funcionarios por codigo: owner/admin gera um codigo na tela
-- Minha Empresa e compartilha (WhatsApp etc.); quem recebe, ja com conta
-- criada e ainda sem empresa, digita o codigo no app e entra na empresa.
--
-- ORDEM DE EXECUCAO: depois de companies_foundation.sql (precisa de
-- companies, profiles.company_id/company_role e das funcoes helper).
-- Recomendado depois de company_isolation.sql, mas nao depende dele.
--   1) companies_foundation.sql
--   2) company_isolation.sql
--   3) company_invites.sql   (este arquivo)
--
-- ANTES DE EXECUTAR: backup do banco.
-- Idempotente e sem apagar dados.
--
-- SEGURANCA DO CODIGO: o codigo e o segredo do convite (8 caracteres de um
-- alfabeto sem letras ambiguas, gerado no app; validade padrao de 7 dias).
-- A tabela NAO e legivel por quem recebe o convite: consultar/aceitar passa
-- pelas RPCs security definer abaixo, que so respondem para quem apresenta
-- o codigo exato. Se o convite tiver e-mail preenchido, so a conta com esse
-- e-mail consegue aceitar. Convite nunca concede 'owner' (so admin/member).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1) Tabela company_invites
-- ----------------------------------------------------------------------------
create table if not exists public.company_invites (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  email       text,
  role        text not null default 'member' check (role in ('admin', 'member')),
  code        text not null unique,
  status      text not null default 'pending'
              check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at  timestamptz not null default (now() + interval '7 days'),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.company_invites add column if not exists email text;
alter table public.company_invites add column if not exists accepted_by uuid references auth.users(id) on delete set null;
alter table public.company_invites add column if not exists accepted_at timestamptz;
alter table public.company_invites add column if not exists updated_at timestamptz not null default now();

create index if not exists company_invites_company_idx
  on public.company_invites (company_id, status);

create or replace function public.set_company_invites_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_company_invites_updated_at on public.company_invites;
create trigger set_company_invites_updated_at
before update on public.company_invites
for each row
execute function public.set_company_invites_updated_at();

-- Helpers (ja criados na fundacao; repetidos para independencia do arquivo)
create or replace function public.current_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id
  from public.profiles
  where profiles.id = auth.uid();
$$;

create or replace function public.current_company_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select company_role
  from public.profiles
  where profiles.id = auth.uid();
$$;

-- ----------------------------------------------------------------------------
-- 2) RLS: somente owner/admin da empresa gerencia os convites dela
--    (listar, criar, revogar via update de status). Convidado nao le a
--    tabela diretamente -- usa as RPCs do passo 3.
-- ----------------------------------------------------------------------------
alter table public.company_invites enable row level security;

grant select, insert, update on public.company_invites to authenticated;

drop policy if exists "Company managers can read invites" on public.company_invites;
drop policy if exists "Company managers can create invites" on public.company_invites;
drop policy if exists "Company managers can update invites" on public.company_invites;

create policy "Company managers can read invites"
on public.company_invites
for select
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);

create policy "Company managers can create invites"
on public.company_invites
for insert
to authenticated
with check (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
  and created_by = auth.uid()
  and role in ('admin', 'member')
);

create policy "Company managers can update invites"
on public.company_invites
for update
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
)
with check (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);

-- ----------------------------------------------------------------------------
-- 3) RPCs do convidado (security definer, validacao completa no banco)
-- ----------------------------------------------------------------------------

-- Normaliza o codigo digitado: maiusculas, sem espacos nem hifens.
create or replace function public.normalize_invite_code(p_code text)
returns text
language sql
immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Previa para a tela de confirmacao: so revela nome da empresa/papel para
-- quem ja tem o codigo exato e o convite esta pendente e dentro da validade.
create or replace function public.preview_company_invite(p_code text)
returns table (company_name text, invite_role text, expires_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select c.name, i.role, i.expires_at
  from public.company_invites i
  join public.companies c on c.id = i.company_id
  where i.code = public.normalize_invite_code(p_code)
    and i.status = 'pending'
    and i.expires_at > now();
$$;

-- Aceite: vincula o profile a empresa com o papel do convite e marca o
-- convite como aceito, numa unica transacao. Devolve a empresa.
create or replace function public.accept_company_invite(p_code text)
returns public.companies
language plpgsql
security definer
set search_path = public
as $$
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

  if v_current_company_id is not null
     and v_current_company_id <> v_invite.company_id then
    raise exception 'Voce ja pertence a outra empresa';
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
$$;

revoke all on function public.preview_company_invite(text) from public;
grant execute on function public.preview_company_invite(text) to authenticated;

revoke all on function public.accept_company_invite(text) from public;
grant execute on function public.accept_company_invite(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 4) Conferencia (manual):
--
--   select i.code, i.email, i.role, i.status, i.expires_at, c.name as empresa
--   from public.company_invites i
--   join public.companies c on c.id = i.company_id
--   order by i.created_at desc;
--
--   select p.email, p.company_role, c.name as empresa
--   from public.profiles p
--   left join public.companies c on c.id = p.company_id
--   order by c.name nulls last, p.email;
-- ----------------------------------------------------------------------------
