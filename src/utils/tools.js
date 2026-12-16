import { generateId } from './helpers';

const toText = (value) => (value ?? '').toString().trim();

const normalizeQuantity = (value) => {
  const parsed = Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return 1;
  return Math.round(parsed * 100) / 100;
};

// Ferramentas sao informacao interna da obra/servico (quem executa),
// nunca entram no orcamento do cliente. Lista leve: nome + quantidade.
export const normalizeToolItems = (tools) => {
  const source = Array.isArray(tools) ? tools : [];
  return source
    .map((tool) => {
      const name = toText(tool?.name ?? tool?.title ?? tool?.description ?? tool);
      if (!name) return null;
      return {
        id: toText(tool?.id) || generateId(),
        name,
        quantity: normalizeQuantity(tool?.quantity),
      };
    })
    .filter(Boolean);
};
