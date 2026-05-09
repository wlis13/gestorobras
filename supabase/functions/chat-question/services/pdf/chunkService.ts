import type { ExtractedPdfPage } from './pdfExtractor.ts';

export type DocumentChunkInput = {
  chunkText: string;
  page: number;
  section: string;
  chunkIndex: number;
};

const MAX_CHUNK_CHARS = 1200;
const CHUNK_OVERLAP_CHARS = 180;

const normalizeText = (text: string) =>
  text
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const detectSection = (text: string) => {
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
