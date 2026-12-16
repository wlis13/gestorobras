-- Ferramentas da obra/servico: informacao interna de quem executa.
-- Lista leve em JSONB (nome + quantidade), salva junto da obra e
-- mostrada apenas no PDF de detalhes da obra/servico. Nunca entra
-- no orcamento do cliente. Idempotente e sem apagar dados.
-- Aplicado em 2026-12-16 apos backup da tabela obras.

alter table public.obras
  add column if not exists tools jsonb not null default '[]'::jsonb;
