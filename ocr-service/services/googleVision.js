import vision from '@google-cloud/vision';

const createVisionClient = () => {
  const credentialsJson = process.env.GOOGLE_CREDENTIALS_JSON;

  if (credentialsJson) {
    const credentials = JSON.parse(credentialsJson);

    return new vision.ImageAnnotatorClient({
      credentials,
    });
  }

  return new vision.ImageAnnotatorClient();
};

const client = createVisionClient();

const getPageText = (pageResponse) => {
  const fullText = pageResponse?.fullTextAnnotation?.text;
  if (typeof fullText === 'string' && fullText.trim()) return fullText.trim();

  const annotations = pageResponse?.textAnnotations;
  if (Array.isArray(annotations) && typeof annotations[0]?.description === 'string') {
    return annotations[0].description.trim();
  }

  return '';
};

export async function extractTextFromPdfBuffer(pdfBuffer, options = {}) {
  const maxPages = Math.max(Number(options.maxPages || process.env.MAX_PDF_PAGES || 5), 1);
  const pages = Array.from({ length: maxPages }, (_, index) => index + 1);

  const [result] = await client.batchAnnotateFiles({
    requests: [
      {
        inputConfig: {
          content: pdfBuffer,
          mimeType: 'application/pdf',
        },
        features: [
          {
            type: 'DOCUMENT_TEXT_DETECTION',
          },
        ],
        pages,
      },
    ],
  });

  const fileResponses = result?.responses?.[0]?.responses || [];
  const pageTexts = fileResponses
    .map((pageResponse, index) => ({
      page: index + 1,
      text: getPageText(pageResponse),
      error: pageResponse?.error?.message || '',
    }))
    .filter((page) => page.text || page.error);

  return {
    text: pageTexts.map((page) => page.text).filter(Boolean).join('\n\n'),
    pages: pageTexts,
    provider: 'google-vision',
  };
}
