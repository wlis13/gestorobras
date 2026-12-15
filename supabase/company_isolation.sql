-- ============================================================================
-- company_isolation.sql
-- Isolamento por empresa em obras e materials: coluna company_id, backfill
-- dos dados legados para a GRUPO BSS, trigger de preenchimento e policies
-- RLS por empresa (substituindo o acesso global/admin-global).
--
-- ORDEM DE EXECUCAO: depois de companies_foundation.sql e ANTES de criar a
-- segunda empresa de teste. Quanto antes rodar, menor a chance de existir
-- dado novo sem company_id para o backfill classificar errado.
--   1) companies_foundation.sql
--   2) company_isolation.sql   (este arquivo)
--   3) company_invites.sql
--
-- ANTES DE EXECUTAR:
--   * Backup do banco.
--   * Confira a fundacao: a BSS existe e os admins estao vinculados
--     (SELECTs no fim de companies_foundation.sql).
--   * LISTE AS POLICIES ATUAIS de obras/materials:
--       select tablename, policyname, cmd, roles, qual, with_check
--       from pg_policies
--       where schemaname = 'public' and tablename in ('obras', 'materials')
--       order by tablename, policyname;
--     Policies permissivas se somam (OR): qualquer policy antiga que este
--     script nao conheca e que libere leitura/escrita ampla (ex.: using
--     (true)) CONTINUA valendo e quebra o isolamento. Este script remove as
--     policies conhecidas do repo (obras_admin_update_policy.sql) e nomes
--     comuns provaveis; se a lista acima mostrar outra policy ampla,
--     remova-a manualmente (drop policy "nome" on public.<tabela>;) depois
--     de confirmar que ela nao e necessaria.
--
-- Idempotente e sem apagar dados: so adiciona colunas/indices/triggers/
-- policies e preenche company_id onde estiver null.
--
-- PRESSUPOSTO DO BACKFILL: registros legados sem company_id pertencem a
-- GRUPO BSS (era a unica empresa). Registros cujo user_id ja pertence a uma
-- empresa vinculada sao atribuidos a empresa desse usuario primeiro; o que
-- sobrar vai para a BSS. Se ja existir dado de outra empresa sem
-- company_id, NAO rode o backfill as cegas: atribua manualmente antes.
--
-- ROLLBACK CONCEITUAL (sem apagar dados): remover as policies "Company ..."
-- deste arquivo e recriar as antigas devolve o comportamento anterior; a
-- coluna company_id pode ficar (o app a ignora se nao houver empresa).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Colunas company_id (FK para companies; on delete set null para nunca
--    apagar obra/material junto com uma empresa removida manualmente)
-- ----------------------------------------------------------------------------
alter table public.obras
  add column if not exists company_id uuid references public.companies(id) on delete set null;

alter table public.materials
  add column if not exists company_id uuid references public.companies(id) on delete set null;

create index if not exists obras_company_id_idx
  on public.obras (company_id);

create index if not exists materials_company_id_idx
  on public.materials (company_id);

-- ----------------------------------------------------------------------------
-- 2) Helper (ja criado na fundacao; repetido aqui para este arquivo ser
--    executavel de forma independente e na ordem certa)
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
-- 3) Backfill (somente onde company_id is null; rodar de novo nao muda nada)
--    a) pela empresa do dono (user_id -> profiles.company_id);
--    b) o restante legado vai para a GRUPO BSS (seed da fundacao).
--    Se a BSS nao existir (fundacao nao executada), o passo (b) nao faz
--    nada e os registros ficam null -- confira no passo 7.
-- ----------------------------------------------------------------------------
update public.obras o
set company_id = p.company_id
from public.profiles p
where o.company_id is null
  and p.id = o.user_id
  and p.company_id is not null;

update public.materials m
set company_id = p.company_id
from public.profiles p
where m.company_id is null
  and p.id = m.user_id
  and p.company_id is not null;

update public.obras o
set company_id = c.id
from public.companies c
where o.company_id is null
  and c.name = 'GRUPO BSS';

update public.materials m
set company_id = c.id
from public.companies c
where m.company_id is null
  and c.name = 'GRUPO BSS';

-- ----------------------------------------------------------------------------
-- 4) Trigger: preenche company_id no INSERT a partir do profile de quem
--    esta logado (o app tambem envia, mas o banco e a garantia) e impede
--    trocar a empresa de um registro existente via UPDATE (mantem a
--    original; se estava null, preenche com a do usuario atual).
--    Em contexto sem auth.uid() (SQL Editor/service role), nao mexe em nada:
--    manutencao manual continua possivel.
-- ----------------------------------------------------------------------------
create or replace function public.set_company_id_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.company_id is null and auth.uid() is not null then
      new.company_id := public.current_company_id();
    end if;
  elsif tg_op = 'UPDATE' then
    if old.company_id is not null then
      new.company_id := old.company_id;
    elsif new.company_id is null and auth.uid() is not null then
      new.company_id := public.current_company_id();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists set_obras_company_id on public.obras;
create trigger set_obras_company_id
before insert or update on public.obras
for each row
execute function public.set_company_id_from_profile();

drop trigger if exists set_materials_company_id on public.materials;
create trigger set_materials_company_id
before insert or update on public.materials
for each row
execute function public.set_company_id_from_profile();

-- ----------------------------------------------------------------------------
-- 5) Policies RLS por empresa em obras
--    Remove as policies conhecidas do repo (admin-global de
--    obras_admin_update_policy.sql) e nomes comuns de policies amplas.
--    ATENCAO: confira a lista de pg_policies antes (cabecalho). Policy
--    antiga com outro nome continua valendo e fura o isolamento.
-- ----------------------------------------------------------------------------
alter table public.obras enable row level security;

grant select, insert, update, delete on public.obras to authenticated;

drop policy if exists "Admins can update any obra" on public.obras;
drop policy if exists "Users can update own obras" on public.obras;
drop policy if exists "Users can read own obras" on public.obras;
drop policy if exists "Users can insert own obras" on public.obras;
drop policy if exists "Users can delete own obras" on public.obras;
drop policy if exists "Enable read access for all users" on public.obras;
drop policy if exists "Enable insert for authenticated users only" on public.obras;
drop policy if exists "Enable update for authenticated users only" on public.obras;
drop policy if exists "Enable delete for authenticated users only" on public.obras;
drop policy if exists "Enable all for authenticated users" on public.obras;
drop policy if exists "obras_select" on public.obras;
drop policy if exists "obras_insert" on public.obras;
drop policy if exists "obras_update" on public.obras;
drop policy if exists "obras_delete" on public.obras;

drop policy if exists "Company members can read obras" on public.obras;
drop policy if exists "Company members can insert obras" on public.obras;
drop policy if exists "Company members can update obras" on public.obras;
drop policy if exists "Company members can delete obras" on public.obras;

create policy "Company members can read obras"
on public.obras
for select
to authenticated
using (company_id = public.current_company_id());

create policy "Company members can insert obras"
on public.obras
for insert
to authenticated
with check (company_id = public.current_company_id());

create policy "Company members can update obras"
on public.obras
for update
to authenticated
using (company_id = public.current_company_id())
with check (company_id = public.current_company_id());

create policy "Company members can delete obras"
on public.obras
for delete
to authenticated
using (company_id = public.current_company_id());

-- ----------------------------------------------------------------------------
-- 6) Policies RLS por empresa em materials (idem; substitui a leitura
--    global using (true) e a escrita restrita ao admin global -- agora
--    qualquer membro da empresa le, e owner/admin da empresa escreve.
--    Member comum nao cria/edita/apaga material do catalogo da empresa;
--    o app aplica a mesma regra.)
-- ----------------------------------------------------------------------------
alter table public.materials enable row level security;

grant select, insert, update, delete on public.materials to authenticated;

drop policy if exists "Enable read access for all users" on public.materials;
drop policy if exists "Enable insert for authenticated users only" on public.materials;
drop policy if exists "Enable update for authenticated users only" on public.materials;
drop policy if exists "Enable delete for authenticated users only" on public.materials;
drop policy if exists "Enable all for authenticated users" on public.materials;
drop policy if exists "Users can read materials" on public.materials;
drop policy if exists "Users can insert materials" on public.materials;
drop policy if exists "Users can update materials" on public.materials;
drop policy if exists "Users can delete materials" on public.materials;
drop policy if exists "Admins can insert materials" on public.materials;
drop policy if exists "Admins can update materials" on public.materials;
drop policy if exists "Admins can delete materials" on public.materials;
drop policy if exists "materials_select" on public.materials;
drop policy if exists "materials_insert" on public.materials;
drop policy if exists "materials_update" on public.materials;
drop policy if exists "materials_delete" on public.materials;

drop policy if exists "Company members can read materials" on public.materials;
drop policy if exists "Company managers can insert materials" on public.materials;
drop policy if exists "Company managers can update materials" on public.materials;
drop policy if exists "Company managers can delete materials" on public.materials;

create policy "Company members can read materials"
on public.materials
for select
to authenticated
using (company_id = public.current_company_id());

create policy "Company managers can insert materials"
on public.materials
for insert
to authenticated
with check (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);

create policy "Company managers can update materials"
on public.materials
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

create policy "Company managers can delete materials"
on public.materials
for delete
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);

-- ----------------------------------------------------------------------------
-- 7) Conferencia e teste de isolamento com 2 empresas (manual):
--
--   -- Nenhum registro pode sobrar sem empresa:
--   select count(*) as obras_sem_empresa from public.obras where company_id is null;
--   select count(*) as materiais_sem_empresa from public.materials where company_id is null;
--
--   -- Distribuicao por empresa:
--   select c.name, count(o.id) as obras
--   from public.companies c left join public.obras o on o.company_id = c.id
--   group by c.name;
--
--   -- Policies finais (nao pode sobrar policy ampla antiga):
--   select tablename, policyname, cmd, qual, with_check
--   from pg_policies
--   where schemaname = 'public' and tablename in ('obras', 'materials')
--   order by tablename, policyname;
--
--   Teste no app: (a) entrar com o e-mail admin da BSS e confirmar que as
--   obras/materiais atuais aparecem; (b) criar conta com outro e-mail,
--   criar a empresa 2 na tela Minha Empresa, criar uma obra e um material;
--   (c) voltar a conta BSS: a obra/material da empresa 2 NAO podem
--   aparecer, e vice-versa. Se aparecer algo da outra empresa, sobrou
--   policy antiga (ver cabecalho) ou cache local antigo do aparelho --
--   limpe os dados do app e teste de novo antes de concluir.
--
-- 8) NOT NULL (SOMENTE depois da conferencia acima, com zero registros sem
--    empresa e o teste de isolamento aprovado). Fica comentado de
--    proposito: com NOT NULL, usuario sem empresa nao consegue sincronizar
--    obra/material (o app mantem o dado local e avisa no log), entao so
--    ative quando todo usuario ativo ja tiver empresa:
--
--   -- alter table public.obras alter column company_id set not null;
--   -- alter table public.materials alter column company_id set not null;
-- ----------------------------------------------------------------------------
