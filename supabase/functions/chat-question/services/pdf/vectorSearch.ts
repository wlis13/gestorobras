import { createEmbedding } from './embeddingService.ts';

export type DocumentChunkMatch = {
  id: string;
  document_id: string;
  title: string;
  source_url: string;
  manufacturer: string | null;
  category: string | null;
  chunk_text: string;
  page: number | null;
  section: string | null;
  similarity: number;
};

export const searchDocumentChunks = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  query: string,
  matchCount = 6,
  matchThreshold = 0.5
) => {
  const embedding = await createEmbedding(query);
  console.log('[chat-question] Searching document_chunks', {
    queryLength: query.length,
    embeddingDimensions: embedding.length,
    matchCount,
    matchThreshold,
  });

  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/match_document_chunks`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query_embedding: embedding,
      match_count: matchCount,
      match_threshold: matchThreshold,
    }),
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    console.warn('[chat-question] match_document_chunks failed', data);
    throw new Error(data?.message || 'Erro ao buscar chunks de documentos.');
  }

  const matches = Array.isArray(data) ? data as DocumentChunkMatch[] : [];

  console.log('[chat-question] document_chunks search finished', {
    matchesCount: matches.length,
    documents: Array.from(new Set(matches.map((match) => match.title).filter(Boolean))),
  });

  return matches;
};
