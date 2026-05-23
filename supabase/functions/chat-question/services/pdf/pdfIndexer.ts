import { chunkPdfPages } from './chunkService.ts';
import { downloadPdf } from './pdfDownloader.ts';
import { createEmbeddings } from './embeddingService.ts';
import { extractPdfText } from './pdfExtractor.ts';

type MaterialLike = {
  name: string;
  sourceUrl: string;
  manufacturer?: string;
  category?: string;
};

const restRequest = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  path: string,
  init: RequestInit = {}
) => fetch(`${supabaseUrl}/rest/v1/${path}`, {
  ...init,
  headers: {
    apikey: supabaseAnonKey,
    Authorization: authorization,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(init.headers || {}),
  },
});

const getExistingDocument = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  sourceUrl: string
) => {
  const response = await restRequest(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    `documents?select=id,title,source_url,content_hash,document_chunks(count)&source_url=eq.${encodeURIComponent(sourceUrl)}&limit=1`
  );
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || 'Erro ao verificar documento existente.');
  }

  return Array.isArray(data)
    ? data[0] as { id: string; content_hash?: string | null; document_chunks?: Array<{ count?: number }> } | undefined
    : undefined;
};

const getDocumentChunksCount = (document: { document_chunks?: Array<{ count?: number }> }) => {
  const count = document.document_chunks?.[0]?.count;
  return typeof count === 'number' ? count : 0;
};

const createDocument = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  userId: string,
  material: MaterialLike,
  contentHash: string
) => {
  const docResponse = await restRequest(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    'documents',
    {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        title: material.name,
        source_url: material.sourceUrl,
        manufacturer: material.manufacturer || null,
        category: material.category || 'ficha_tecnica',
        content_hash: contentHash,
        created_by: userId,
      }),
    }
  );
  const docData = await docResponse.json().catch(() => null);

  if (!docResponse.ok) {
    throw new Error(docData?.message || 'Erro ao salvar documento.');
  }

  const documentId = docData?.[0]?.id;
  if (!documentId) throw new Error('Documento salvo sem ID.');

  return documentId as string;
};

const updateDocumentHash = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  documentId: string,
  contentHash: string
) => {
  const response = await restRequest(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    `documents?id=eq.${encodeURIComponent(documentId)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ content_hash: contentHash }),
    }
  );
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || 'Erro ao atualizar hash do documento.');
  }
};

const deleteDocumentChunks = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  documentId: string
) => {
  const response = await restRequest(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    `document_chunks?document_id=eq.${encodeURIComponent(documentId)}`,
    { method: 'DELETE' }
  );
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || 'Erro ao limpar chunks antigos do documento.');
  }
};

const hashBytes = async (bytes: Uint8Array) => {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const digest = await crypto.subtle.digest('SHA-256', buffer);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

const saveDocumentChunks = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  documentId: string,
  rows: Array<Record<string, unknown>>
) => {
  const chunksResponse = await restRequest(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    'document_chunks',
    {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    }
  );
  const chunksData = await chunksResponse.json().catch(() => null);

  if (!chunksResponse.ok) {
    throw new Error(chunksData?.message || 'Erro ao salvar chunks do documento.');
  }

  return documentId;
};

export const indexPdfDocument = async (
  supabaseUrl: string,
  supabaseAnonKey: string,
  authorization: string,
  userId: string,
  material: MaterialLike
) => {
  const existing = await getExistingDocument(supabaseUrl, supabaseAnonKey, authorization, material.sourceUrl);
  const existingChunksCount = existing ? getDocumentChunksCount(existing) : 0;
  const downloaded = await downloadPdf(material.sourceUrl);
  const contentHash = await hashBytes(downloaded.bytes);

  if (existing?.id && existingChunksCount > 0 && existing.content_hash === contentHash) {
    console.log('[chat-question] PDF already indexed', {
      title: material.name,
      sourceUrl: material.sourceUrl,
      chunksCount: existingChunksCount,
      contentHash,
    });

    return {
      documentId: existing.id,
      indexed: false,
      chunksCount: existingChunksCount,
      message: 'Documento ja indexado.',
    };
  }

  if (existing?.id && existingChunksCount > 0 && existing.content_hash !== contentHash) {
    console.log('[chat-question] PDF changed; reindexing document', {
      title: material.name,
      sourceUrl: material.sourceUrl,
      oldHash: existing.content_hash,
      newHash: contentHash,
      oldChunksCount: existingChunksCount,
    });
    await deleteDocumentChunks(supabaseUrl, supabaseAnonKey, authorization, existing.id);
  }

  const extracted = await extractPdfText(downloaded.bytes);
  const chunks = chunkPdfPages(extracted.pages).slice(0, 80);

  console.log('[chat-question] PDF extracted for indexing', {
    title: material.name,
    sourceUrl: material.sourceUrl,
    pagesWithText: extracted.pages.length,
    chunksCount: chunks.length,
  });

  if (chunks.length === 0) {
    throw new Error('Nenhum texto util foi extraido do PDF.');
  }

  const documentId = existing?.id || await createDocument(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    userId,
    material,
    contentHash
  );
  if (existing?.id) {
    await updateDocumentHash(supabaseUrl, supabaseAnonKey, authorization, existing.id, contentHash);
  }

  const embeddings = await createEmbeddings(chunks.map((chunk) => chunk.chunkText));
  console.log('[chat-question] Embeddings created for PDF', {
    title: material.name,
    chunksCount: chunks.length,
    embeddingsCount: embeddings.length,
    embeddingDimensions: embeddings[0]?.length || 0,
  });

  const rows = chunks.map((chunk, index) => ({
    document_id: documentId,
    chunk_text: chunk.chunkText,
    embedding: embeddings[index],
    page: chunk.page,
    section: chunk.section,
    chunk_index: chunk.chunkIndex,
  }));
  await saveDocumentChunks(
    supabaseUrl,
    supabaseAnonKey,
    authorization,
    documentId,
    rows
  );

  return {
    documentId,
    indexed: true,
    chunksCount: rows.length,
    message: existing?.id
      ? 'Documento existente reprocessado e chunks salvos com sucesso.'
      : 'Documento indexado com sucesso.',
  };
};
