import { extractTextFromPdfBuffer } from './googleVision.js';

const PDF_SIGNATURE = Buffer.from('%PDF');

export function normalizeBase64Payload(rawBase64 = '') {
  const raw = String(rawBase64).trim();

  if (!raw) {
    throw new Error('Base64 vazio.');
  }

  if (raw.startsWith('data:')) {
    const match = raw.match(/^data:([^;,]+)?;base64,(.*)$/s);

    if (!match || !match[2]?.trim()) {
      throw new Error('Data URI Base64 invalido ou sem conteudo.');
    }

    return {
      payload: match[2].replace(/\s/g, ''),
      mimeType: match[1] || '',
    };
  }

  if (raw.includes(',')) {
    throw new Error('Base64 contem virgula, mas nao e uma Data URI valida.');
  }

  return {
    payload: raw.replace(/\s/g, ''),
    mimeType: '',
  };
}

export function decodeBase64ToBuffer(rawBase64, options = {}) {
  const maxChars = Number(options.maxBase64Chars || process.env.MAX_PDF_BASE64_CHARS || 10 * 1024 * 1024);
  const normalized = normalizeBase64Payload(rawBase64);
  let payload = normalized.payload.replace(/-/g, '+').replace(/_/g, '/');

  if (!payload) {
    throw new Error('Base64 vazio.');
  }

  if (payload.length > maxChars) {
    throw new Error(`PDF excede o limite de Base64 permitido (${maxChars} caracteres).`);
  }

  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(payload) || /=/.test(payload.slice(0, -2))) {
    throw new Error('Base64 contem caracteres ou padding invalidos.');
  }

  const remainder = payload.length % 4;
  if (remainder === 1) {
    throw new Error('Base64 com tamanho invalido.');
  }

  if (remainder > 0) {
    payload = payload.padEnd(payload.length + (4 - remainder), '=');
  }

  const buffer = Buffer.from(payload, 'base64');

  if (buffer.length < 32) {
    throw new Error('Arquivo decodificado muito pequeno ou vazio.');
  }

  return {
    buffer,
    mimeTypeFromDataUri: normalized.mimeType,
  };
}

export async function runPdfOcr({ name = 'arquivo.pdf', mimeType = 'application/pdf', base64 }) {
  const decoded = decodeBase64ToBuffer(base64);
  const declaredMime = decoded.mimeTypeFromDataUri || mimeType;

  if (!decoded.buffer.subarray(0, 4).equals(PDF_SIGNATURE)) {
    throw new Error(`Assinatura PDF invalida para ${name}. MIME declarado: ${declaredMime}.`);
  }

  const result = await extractTextFromPdfBuffer(decoded.buffer);
  const text = result.text.trim();

  return {
    text,
    provider: result.provider,
    pages: result.pages,
    meta: {
      name,
      mimeType: declaredMime,
      bytes: decoded.buffer.length,
      pagesRequested: Number(process.env.MAX_PDF_PAGES || 5),
      pagesWithText: result.pages.filter((page) => page.text).length,
    },
  };
}
