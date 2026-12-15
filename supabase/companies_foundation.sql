-- ============================================================================
-- companies_foundation.sql
-- Fundacao multi-empresa do gestorobras: tabela companies, vinculo em
-- profiles, bucket de logos, RLS e seed da empresa atual (GRUPO BSS).
--
-- ORDEM DE EXECUCAO (SQL Editor do Supabase, um arquivo de cada vez):
--   1) companies_foundation.sql   (este arquivo)
--   2) company_isolation.sql      (company_id + RLS em obras/materials)
--   3) company_invites.sql        (convites de funcionarios)
--
-- ANTES DE EXECUTAR:
--   * Faca backup do banco (Dashboard > Database > Backups, ou pg_dump).
--   * Confira quem sao os admins atuais (eles serao vinculados a BSS como
--     'owner' no passo 8):
--       select id, email, role from public.profiles where role = 'admin';
--   * Este script e idempotente: pode ser executado de novo sem apagar
--     dados. Ele NAO apaga tabelas, colunas nem registros. As unicas
--     remocoes sao "drop policy if exists" das policies criadas por ele
--     mesmo (recriadas em seguida com a mesma definicao).
--
-- DEPOIS DE EXECUTAR, confira com os SELECTs do passo 9.
--
-- ROLLBACK CONCEITUAL (sem apagar dados): se algo der errado, o app continua
-- funcionando como antes, porque ele trata "tabela/coluna inexistente" e
-- "usuario sem empresa" com fallback. Para desfazer o acesso, basta remover
-- as policies deste arquivo (drop policy ...) e/ou desvincular profiles
-- (update public.profiles set company_id = null, company_role = null).
-- Nao e necessario apagar a tabela companies nem o bucket.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Extensao para gen_random_uuid()
-- ----------------------------------------------------------------------------
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 2) Tabela companies
--    created_by: quem criou a empresa. Alem de auditoria, permite a policy
--    de SELECT devolver a linha recem-criada (insert ... returning) antes de
--    o profile ser vinculado, e permite ao app recuperar/revincular uma
--    empresa criada numa tentativa que falhou no meio.
-- ----------------------------------------------------------------------------
create table if not exists public.companies (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  legal_name     text,
  tax_id         text,
  address        text,
  postal_code    text,
  city           text,
  phone          text,
  email          text,
  website        text,
  logo_url       text,
  branch         text,
  color_palette  text,
  budget_modules jsonb not null default '{}'::jsonb,
  created_by     uuid default auth.uid() references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Se a tabela ja existia de uma execucao parcial, garante as colunas.
alter table public.companies add column if not exists legal_name text;
alter table public.companies add column if not exists tax_id text;
alter table public.companies add column if not exists address text;
alter table public.companies add column if not exists postal_code text;
alter table public.companies add column if not exists city text;
alter table public.companies add column if not exists phone text;
alter table public.companies add column if not exists email text;
alter table public.companies add column if not exists website text;
alter table public.companies add column if not exists logo_url text;
alter table public.companies add column if not exists branch text;
alter table public.companies add column if not exists color_palette text;
alter table public.companies add column if not exists budget_modules jsonb not null default '{}'::jsonb;
alter table public.companies add column if not exists created_by uuid default auth.uid() references auth.users(id) on delete set null;
alter table public.companies add column if not exists created_at timestamptz not null default now();
alter table public.companies add column if not exists updated_at timestamptz not null default now();

create index if not exists companies_created_by_idx
  on public.companies (created_by);

-- updated_at automatico (mesmo padrao de ai_conversations.sql)
create or replace function public.set_companies_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_companies_updated_at on public.companies;
create trigger set_companies_updated_at
before update on public.companies
for each row
execute function public.set_companies_updated_at();

-- ----------------------------------------------------------------------------
-- 3) Vinculo do usuario com a empresa em profiles
--    company_role: papel DENTRO da empresa (owner/admin/member). Nao confundir
--    com profiles.role, que e o papel global legado ('admin'/'user').
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists company_id uuid references public.companies(id) on delete set null;

alter table public.profiles
  add column if not exists company_role text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_company_role_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_company_role_check
      check (company_role is null or company_role in ('owner', 'admin', 'member'));
  end if;
end;
$$;

create index if not exists profiles_company_id_idx
  on public.profiles (company_id);

-- ----------------------------------------------------------------------------
-- 4) Funcoes helper (security definer para nao cair em recursao de RLS ao
--    ler profiles dentro das policies; mesmo padrao de
--    current_user_is_admin() em obras_admin_update_policy.sql)
-- ----------------------------------------------------------------------------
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
-- 5) RLS de companies
--    - SELECT: so a propria empresa (ou a que o usuario acabou de criar e
--      ainda nao vinculou).
--    - INSERT: usuario autenticado SEM empresa, criando para si mesmo
--      (created_by = auth.uid()). Quem ja tem empresa nao cria outra por
--      esta via; isso evita empresas orfas/duplicadas por engano.
--    - UPDATE: owner/admin da propria empresa (ou o criador, na janela
--      entre criar e vincular). Member nao edita dados da empresa.
--    - DELETE: sem policy = negado para todos via API. Apagar empresa e
--      operacao manual no Dashboard, de proposito.
-- ----------------------------------------------------------------------------
alter table public.companies enable row level security;

grant select, insert, update on public.companies to authenticated;

drop policy if exists "Users can read own company" on public.companies;
drop policy if exists "Users without company can create company" on public.companies;
drop policy if exists "Company managers can update own company" on public.companies;

create policy "Users can read own company"
on public.companies
for select
to authenticated
using (
  id = public.current_company_id()
  or created_by = auth.uid()
);

create policy "Users without company can create company"
on public.companies
for insert
to authenticated
with check (
  created_by = auth.uid()
  and public.current_company_id() is null
);

create policy "Company managers can update own company"
on public.companies
for update
to authenticated
using (
  (id = public.current_company_id()
    and public.current_company_role() in ('owner', 'admin'))
  or created_by = auth.uid()
)
with check (
  (id = public.current_company_id()
    and public.current_company_role() in ('owner', 'admin'))
  or created_by = auth.uid()
);

-- Leitura do proprio profile (necessaria para o app descobrir company_id).
-- Policy permissiva restrita a propria linha: nao amplia acesso de ninguem.
-- NAO criamos policy de UPDATE em profiles de proposito: uma policy
-- "atualizar a propria linha" permitiria ao usuario mudar o proprio
-- role/company_id/company_role livremente. Vincular empresa e feito pela
-- RPC create_my_company (passo 6) e aceitar convite pela RPC
-- accept_company_invite (company_invites.sql), ambas security definer e
-- com validacao. Se ja existir uma policy antiga de update em profiles,
-- revise-a: ela pode permitir essa escalacao.
alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles
for select
to authenticated
using (id = auth.uid());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
on public.profiles
for insert
to authenticated
with check (id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6) RPC create_my_company: cria a empresa E vincula o profile como owner
--    numa unica transacao. E o caminho oficial usado pelo app
--    (companyService.createCompany). Se o usuario ja tem empresa, devolve a
--    empresa atual (retry seguro, sem duplicar).
-- ----------------------------------------------------------------------------
create or replace function public.create_my_company(
  p_name           text,
  p_legal_name     text default null,
  p_tax_id         text default null,
  p_address        text default null,
  p_postal_code    text default null,
  p_city           text default null,
  p_phone          text default null,
  p_email          text default null,
  p_website        text default null,
  p_logo_url       text default null,
  p_branch         text default null,
  p_color_palette  text default null,
  p_budget_modules jsonb default '{}'::jsonb
)
returns public.companies
language plpgsql
security definer
set search_path = public
as $$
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

  -- Garante que existe profile (mesmo comportamento do AuthContext).
  insert into public.profiles (id, email, role)
  select v_user_id, u.email, 'user'
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do nothing;

  select company_id into v_existing_id
  from public.profiles
  where id = v_user_id;

  if v_existing_id is not null then
    select * into v_company from public.companies where id = v_existing_id;
    return v_company;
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
$$;

revoke all on function public.create_my_company(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb
) from public;
grant execute on function public.create_my_company(
  text, text, text, text, text, text, text, text, text, text, text, text, jsonb
) to authenticated;

-- ----------------------------------------------------------------------------
-- 7) Bucket de logos (leitura publica; escrita so owner/admin da empresa
--    dona da pasta). Convencao de caminho: <company_id>/logo-<timestamp>.jpg
--
--    Comparacao em TEXTO ((storage.foldername(name))[1] = company_id::text)
--    em vez de cast para uuid: pasta com nome invalido simplesmente nao
--    casa, sem erro de cast quebrando a policy.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('company-logos', 'company-logos', true)
on conflict (id) do nothing;

drop policy if exists "Company logos are publicly readable" on storage.objects;
drop policy if exists "Company managers can upload logo" on storage.objects;
drop policy if exists "Company managers can update logo" on storage.objects;
drop policy if exists "Company managers can delete logo" on storage.objects;

create policy "Company logos are publicly readable"
on storage.objects
for select
to public
using (bucket_id = 'company-logos');

create policy "Company managers can upload logo"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = public.current_company_id()::text
  and public.current_company_role() in ('owner', 'admin')
);

create policy "Company managers can update logo"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = public.current_company_id()::text
  and public.current_company_role() in ('owner', 'admin')
)
with check (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = public.current_company_id()::text
  and public.current_company_role() in ('owner', 'admin')
);

create policy "Company managers can delete logo"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'company-logos'
  and (storage.foldername(name))[1] = public.current_company_id()::text
  and public.current_company_role() in ('owner', 'admin')
);

-- ----------------------------------------------------------------------------
-- 8) Seed da empresa atual (GRUPO BSS) + vinculo dos admins existentes.
--    Valores copiados da constante COMPANY em
--    src/budgetLayouts/htmlPdfEngine.js (postal '2970-643 Sesimbra' foi
--    dividido em postal_code + city). tax_id nao consta no app: fica null,
--    preencher depois na tela Minha Empresa.
--    Idempotente: so insere se ainda nao houver empresa com esse nome, e so
--    vincula profiles admin que ainda estejam sem empresa. Se houver mais
--    de um admin, TODOS viram owner da BSS -- confira a lista antes (ver
--    cabecalho) e ajuste depois se necessario:
--      update public.profiles set company_role = 'admin'
--      where email = '...';
-- ----------------------------------------------------------------------------
insert into public.companies (
  name, legal_name, address, postal_code, city,
  website, email, phone, branch, color_palette, budget_modules
)
select
  'GRUPO BSS',
  'Genuíno Chão Lda',
  'Rua Costa Azul, Casal Henrique nº1',
  '2970-643',
  'Sesimbra',
  'www.grupobss.pt',
  'geral@grupobss.pt',
  '934654132',
  'revestimento-epoxi',
  'azul-industrial',
  '{"area_m2": true, "materiais": true, "etapas": true, "mao_de_obra": true, "produtos": false, "garantia": true, "veiculo": false, "deslocamento": true}'::jsonb
where not exists (
  select 1 from public.companies where name = 'GRUPO BSS'
);

update public.profiles p
set company_id = c.id,
    company_role = 'owner'
from public.companies c
where c.name = 'GRUPO BSS'
  and p.role = 'admin'
  and p.company_id is null;

-- ----------------------------------------------------------------------------
-- 9) Conferencia (rodar manualmente depois; nao faz parte da migracao):
--
--   select id, name, legal_name, branch, color_palette, created_at
--   from public.companies;
--
--   select p.email, p.role, p.company_role, c.name as empresa
--   from public.profiles p
--   left join public.companies c on c.id = p.company_id
--   order by p.email;
--
--   select id, name, public from storage.buckets where id = 'company-logos';
--
--   select policyname, cmd, roles, qual, with_check
--   from pg_policies
--   where schemaname = 'public' and tablename in ('companies', 'profiles')
--   order by tablename, policyname;
-- ----------------------------------------------------------------------------
