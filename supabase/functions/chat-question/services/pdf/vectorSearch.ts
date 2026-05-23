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
  retrieval_source?: 'vector' | 'keyword' | 'hybrid';
};

const stopWords = new Set([
  'a', 'as', 'o', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'sem', 'que', 'isso', 'isto',
  'meu', 'minha', 'meus', 'minhas', 'eu', 'ele', 'ela', 'eles', 'elas', 'voce', 'voces',
  'sobre', 'como', 'quando', 'onde', 'qual', 'quais', 'tambem', 'mais', 'menos',
  'fale', 'explique', 'preciso', 'quero', 'pode',
]);

const normalizeTextForSearch = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const tokenize = (text: string) =>
  normalizeTextForSearch(text)
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !stopWords.has(token));

const unique = <T,>(items: T[]) => Array.from(new Set(items));

const getSimilarity = (left: string, right: string) => {
  const leftTokens = new Set(tokenize(left));
  const rightTokens = new Set(tokenize(right));

  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;

  const intersection = Array.from(leftTokens).filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;

  return intersection / union;
};

const getKeywordTerms = (query: string) => {
  const rawTerms = query.match(/[a-zA-Z0-9]+(?:[-_/][a-zA-Z0-9]+)*/g) || [];
  const normalized = [
    ...rawTerms
      .map((term) => term.trim())
      .filter((term) => term.length >= 2)
      .filter((term) => /[0-9]/.test(term) || term.length >= 3),
    ...tokenize(query),
  ];

  return unique(normalized)
    .filter((term) => !stopWords.has(normalizeTextForSearch(term)))
    .slice(0, 8);
};

const sanitizeLikeTerm = (term: string) =>
  term
    .replace(/[*,%()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const mapKeywordRows = (rows: Array<Record<string, unknown>>, query: string): DocumentChunkMatch[] =>
  rows.map((row) => {
    const document = row.documents && typeof row.documents === 'object'
      ? row.documents as Record<string, unknown>
      : {};
    const chunkText = typeof row.chunk_text === 'string' ? row.chunk_text : '';
    const title = typeof document.title === 'string' ? document.title : '';
    const sourceUrl = typeof document.source_url === 'string' ? document.source_url : '';
    const manufacturer = typeof document.manufacturer === 'string' ? document.manufacturer : null;
    const category = typeof document.category === 'string' ? document.category : null;
    const page = typeof row.page === 'number' ? row.page : null;
    const section = typeof row.section === 'string' ? row.section : null;
    const score = Math.max(
      getSimilarity(chunkText, query),
      getSimilarity(`${title} ${sourceUrl} ${section || ''}`, query)
    );

    return {
      id: typeof row.id === 'string' ? row.id : '',
      document_id: typeof row.document_id === 'string' ? row.document_id : '',
      title,
      source_url: sourceUrl,
      manufacturer,
      category,
      chunk_text: chunkText,
      page,
      section,
      similarity: Math.max(score, 0.01),
      retrieval_source: 'keyword' as const,
    };
  }).filter((match) => match.id && match.chunk_text);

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

  const matches = Array.isArray(data)
    ? (data as DocumentChunkMatch[]).map((match) => ({ ...match, retrieval_source: 'vector' as const }))
    : [];

  console.log('[chat-question] document_chunks search finished', {
    matchesCount: matches.length,
    documents: Array.from(new Set(matches.map((match) => match.title).filter(Boolean))),
  });

  return matches;
};

export const searchDocumentChunksByKeyword = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  query: string,
  matchCount = 12
) => {
  const rpcResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/keyword_document_chunks`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query_text: query,
      match_count: matchCount,
    }),
  });
  const rpcData = await rpcResponse.json().catch(() => null);

  if (rpcResponse.ok && Array.isArray(rpcData)) {
    const matches = (rpcData as DocumentChunkMatch[])
      .map((match) => ({ ...match, retrieval_source: 'keyword' as const }));

    console.log('[chat-question] keyword RPC document_chunks search finished', {
      matchesCount: matches.length,
      documents: Array.from(new Set(matches.map((match) => match.title).filter(Boolean))),
    });

    return matches;
  }

  if (!rpcResponse.ok) {
    console.warn('[chat-question] keyword RPC unavailable; falling back to ilike search', rpcData);
  }

  const terms = getKeywordTerms(query).map(sanitizeLikeTerm).filter(Boolean);

  if (terms.length === 0) return [];

  const filters = terms.flatMap((term) => [
    `chunk_text.ilike.*${term}*`,
    `section.ilike.*${term}*`,
  ]);
  const params = new URLSearchParams({
    select: 'id,document_id,chunk_text,page,section,documents(title,source_url,manufacturer,category)',
    limit: String(matchCount),
    or: `(${filters.join(',')})`,
  });

  const response = await fetch(`${supabaseUrl}/rest/v1/document_chunks?${params.toString()}`, {
    headers: {
      apikey: supabaseAnonKey,
      Authorization: authorization,
      Accept: 'application/json',
    },
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    console.warn('[chat-question] keyword document_chunks search failed', data);
    return [];
  }

  const matches = Array.isArray(data) ? mapKeywordRows(data, query) : [];

  console.log('[chat-question] keyword document_chunks search finished', {
    terms,
    matchesCount: matches.length,
    documents: Array.from(new Set(matches.map((match) => match.title).filter(Boolean))),
  });

  return matches;
};

export const searchDocumentChunksHybrid = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  query: string,
  matchCount = 18,
  matchThreshold = 0.5
) => {
  const [vectorMatches, keywordMatches] = await Promise.all([
    searchDocumentChunks(supabaseUrl, supabaseAnonKey, authorization, query, matchCount, matchThreshold)
      .catch((error) => {
        console.warn('[chat-question] vector branch failed in hybrid search', error);
        return [] as DocumentChunkMatch[];
      }),
    searchDocumentChunksByKeyword(supabaseUrl, supabaseAnonKey, authorization, query, Math.max(matchCount, 12)),
  ]);
  const byId = new Map<string, DocumentChunkMatch>();

  [...vectorMatches, ...keywordMatches].forEach((match) => {
    const existing = byId.get(match.id);
    if (!existing) {
      byId.set(match.id, match);
      return;
    }

    byId.set(match.id, {
      ...existing,
      similarity: Math.max(existing.similarity || 0, match.similarity || 0),
      retrieval_source: 'hybrid',
    });
  });

  const matches = Array.from(byId.values());

  console.log('[chat-question] hybrid document_chunks search finished', {
    vectorCount: vectorMatches.length,
    keywordCount: keywordMatches.length,
    mergedCount: matches.length,
  });

  return matches;
};
