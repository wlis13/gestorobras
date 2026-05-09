const PDF_DOWNLOAD_TIMEOUT_MS = 12000;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

const withTimeout = (timeoutMs: number) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  return {
    signal: controller.signal,
    clear: () => clearTimeout(timeoutId),
  };
};

export type DownloadedPdf = {
  bytes: Uint8Array;
  contentType: string;
  contentLength: number;
};

export const downloadPdf = async (url: string): Promise<DownloadedPdf> => {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('URL do PDF invalida ou nao publica.');
  }

  const timeout = withTimeout(PDF_DOWNLOAD_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: timeout.signal,
      headers: {
        Accept: 'application/pdf,*/*;q=0.2',
      },
    });

    if (!response.ok) {
      throw new Error(`Falha ao baixar PDF (${response.status}).`);
    }

    const contentType = response.headers.get('content-type') || '';
    const contentLength = Number(response.headers.get('content-length') || '0');

    if (contentLength > MAX_PDF_BYTES) {
      throw new Error('PDF maior que o limite permitido para indexacao.');
    }

    const buffer = await response.arrayBuffer();

    if (buffer.byteLength > MAX_PDF_BYTES) {
      throw new Error('PDF maior que o limite permitido para indexacao.');
    }

    return {
      bytes: new Uint8Array(buffer),
      contentType,
      contentLength: buffer.byteLength,
    };
  } finally {
    timeout.clear();
  }
};
