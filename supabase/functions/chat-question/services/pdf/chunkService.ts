import type { ExtractedPdfPage } from './pdfExtractor.ts';

export type DocumentChunkInput = {
  chunkText: string;
  page: number;
  section: string;
  chunkIndex: number;
};

const MAX_CHUNK_CHARS = 800;
const CHUNK_OVERLAP_CHARS = 100;

const sectionMatchers: Array<{ section: string; keywords: string[] }> = [
  { section: 'preparacao', keywords: ['preparacao', 'preparação', 'preparo', 'substrato', 'suporte', 'base'] },
  { section: 'mistura', keywords: ['mistura', 'misturar', 'homogeneizar', 'componente a', 'componente b', 'relacao de mistura', 'relação de mistura'] },
  { section: 'aplicacao', keywords: ['aplicacao', 'aplicação', 'aplicar', 'rolo', 'espátula', 'espatula', 'trincha', 'camada'] },
  { section: 'consumo', keywords: ['consumo', 'rendimento', 'dosagem', 'kg/m', 'kg / m', 'm2', 'm²', 'espessura'] },
  { section: 'cura', keywords: ['cura', 'secagem', 'tempo de espera', 'trafego', 'tráfego', 'pot life', 'vida util', 'vida útil'] },
  { section: 'seguranca', keywords: ['seguranca', 'segurança', 'epi', 'toxico', 'tóxico', 'inflamavel', 'inflamável', 'ventilacao', 'ventilação'] },
  { section: 'limpeza', keywords: ['limpeza', 'limpar', 'solvente', 'ferramentas', 'equipamentos'] },
];

const normalizeText = (text: string) =>
  text
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const detectSection = (text: string) => {
  const normalized = normalizeText(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const matched = sectionMatchers.find((item) =>
    item.keywords.some((keyword) =>
      normalized.includes(keyword.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())
    )
  );

  if (matched) return matched.section;

  const candidates = text
    .split(/\n|\. /)
    .map((line) => line.trim())
    .filter((line) => line.length >= 4 && line.length <= 90);

  return candidates[0] || 'Secao tecnica';
};

export const chunkPdfPages = (pages: ExtractedPdfPage[]): DocumentChunkInput[] => {
  const chunks: DocumentChunkInput[] = [];

  pages.forEach((page) => {
    const text = normalizeText(page.text);
    let cursor = 0;

    while (cursor < text.length) {
      const end = Math.min(cursor + MAX_CHUNK_CHARS, text.length);
      const chunkText = normalizeText(text.slice(cursor, end));

      if (chunkText.length >= 120) {
        chunks.push({
          chunkText,
          page: page.page,
          section: detectSection(chunkText),
          chunkIndex: chunks.length,
        });
      }

      if (end === text.length) break;
      cursor = Math.max(end - CHUNK_OVERLAP_CHARS, cursor + 1);
    }
  });

  return chunks;
};
