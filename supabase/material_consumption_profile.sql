-- Perfil de consumo do material (tipo + configuração leve em JSONB).
-- Idempotente e sem apagar dados: materiais antigos ficam com NULL e o
-- app os trata como "revestimento por área".
alter table public.materials
  add column if not exists consumption_profile jsonb;

comment on column public.materials.consumption_profile is
  'Tipo de consumo do material: {type, config} (area_coating, sheet_piece, bulk, package_yield, linear). NULL = legado (revestimento por área).';
