-- Finanças por empresa (Gestor Obras, 2026-12-17)
--
-- Lançamentos financeiros leves (só texto/números, sem anexos, para
-- economizar o plano gratuito de 500 MB), separados por empresa com o
-- mesmo isolamento de obras/materials: company_id carimbado por
-- trigger a partir de current_company_id() e RLS por empresa.
-- Finanças é área interna da empresa: nunca entra em orçamento/PDF
-- do cliente. Acesso somente para owner/admin da empresa (regra de
-- Wlisses): funcionário (member) não lê, não escreve e não exporta.
--
-- Idempotente. Aplicar depois de companies_foundation.sql e
-- company_isolation.sql (usa current_company_id()). Backup antes.

create table if not exists public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  obra_id text references public.obras (id) on delete set null,
  type text not null check (type in ('entrada', 'saida')),
  description text not null,
  category text not null default 'Outros',
  amount numeric(14, 2) not null check (amount > 0),
  entry_date date not null default current_date,
  payment_method text,
  status text not null default 'pago' check (status in ('pago', 'pendente')),
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists financial_entries_company_date_idx
  on public.financial_entries (company_id, entry_date desc);
create index if not exists financial_entries_company_obra_idx
  on public.financial_entries (company_id, obra_id);

-- Carimba empresa e autor a partir da sessão; o cliente nunca escolhe
-- a empresa do lançamento (mesma defesa de obras/materials).
create or replace function public.set_financial_entry_company_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.company_id := public.current_company_id();
    if new.created_by is null then
      new.created_by := auth.uid();
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists set_financial_entry_company_id on public.financial_entries;
create trigger set_financial_entry_company_id
before insert or update on public.financial_entries
for each row execute function public.set_financial_entry_company_id();

alter table public.financial_entries enable row level security;

revoke all on public.financial_entries from anon;
grant select, insert, update, delete on public.financial_entries to authenticated;

drop policy if exists "Company members can read financial entries" on public.financial_entries;
drop policy if exists "Company members can insert financial entries" on public.financial_entries;
drop policy if exists "Company members can update financial entries" on public.financial_entries;
drop policy if exists "Company members can delete financial entries" on public.financial_entries;
drop policy if exists "Company managers can read financial entries" on public.financial_entries;
drop policy if exists "Company managers can insert financial entries" on public.financial_entries;
drop policy if exists "Company managers can update financial entries" on public.financial_entries;
drop policy if exists "Company managers can delete financial entries" on public.financial_entries;

-- A obra/serviço vinculado, quando houver, precisa ser da mesma
-- empresa: ninguém liga lançamento a obra de outra empresa.
create policy "Company managers can read financial entries"
on public.financial_entries
for select
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);

create policy "Company managers can insert financial entries"
on public.financial_entries
for insert
to authenticated
with check (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
  and (
    obra_id is null
    or exists (
      select 1 from public.obras o
      where o.id = obra_id and o.company_id = public.current_company_id()
    )
  )
);

create policy "Company managers can update financial entries"
on public.financial_entries
for update
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
)
with check (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
  and (
    obra_id is null
    or exists (
      select 1 from public.obras o
      where o.id = obra_id and o.company_id = public.current_company_id()
    )
  )
);

create policy "Company managers can delete financial entries"
on public.financial_entries
for delete
to authenticated
using (
  company_id = public.current_company_id()
  and public.current_company_role() in ('owner', 'admin')
);
