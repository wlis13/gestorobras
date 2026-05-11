alter table public.obras
add column if not exists services jsonb not null default '[]'::jsonb;

comment on column public.obras.services is
'Lista estruturada de servicos da obra. Cada item usa {id, title, completed, createdAt, updatedAt}.';
