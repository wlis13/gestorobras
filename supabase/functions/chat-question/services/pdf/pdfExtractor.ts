export type ExtractedPdfPage = {
  page: number;
  text: string;
};

export type ExtractedPdf = {
  text: string;
  pages: ExtractedPdfPage[];
};

const cleanPdfText = (text: string) =>
  text
    .replace(/\u0000/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const ensurePdfRuntimePolyfills = () => {
  const runtime = globalThis as unknown as {
    DOMMatrix?: new (init?: number[] | string) => {
      a: number;
      b: number;
      c: number;
      d: number;
      e: number;
      f: number;
      multiplySelf(matrix?: { a?: number; b?: number; c?: number; d?: number; e?: number; f?: number }): unknown;
      translateSelf(x?: number, y?: number): unknown;
      scaleSelf(scaleX?: number, scaleY?: number): unknown;
      inverse(): unknown;
    };
  };

  if (!runtime.DOMMatrix) {
    runtime.DOMMatrix = class DOMMatrix {
      a = 1;
      b = 0;
      c = 0;
      d = 1;
      e = 0;
      f = 0;

      constructor(init?: number[] | string) {
        if (Array.isArray(init) && init.length >= 6) {
          [this.a, this.b, this.c, this.d, this.e, this.f] = init.slice(0, 6);
        }
      }

      multiplySelf(matrix?: { a?: number; b?: number; c?: number; d?: number; e?: number; f?: number }) {
        if (!matrix) return this;

        const a = this.a * (matrix.a ?? 1) + this.c * (matrix.b ?? 0);
        const b = this.b * (matrix.a ?? 1) + this.d * (matrix.b ?? 0);
        const c = this.a * (matrix.c ?? 0) + this.c * (matrix.d ?? 1);
        const d = this.b * (matrix.c ?? 0) + this.d * (matrix.d ?? 1);
        const e = this.a * (matrix.e ?? 0) + this.c * (matrix.f ?? 0) + this.e;
        const f = this.b * (matrix.e ?? 0) + this.d * (matrix.f ?? 0) + this.f;

        this.a = a;
        this.b = b;
        this.c = c;
        this.d = d;
        this.e = e;
        this.f = f;

        return this;
      }

      translateSelf(x = 0, y = 0) {
        this.e += x;
        this.f += y;
        return this;
      }

      scaleSelf(scaleX = 1, scaleY = scaleX) {
        this.a *= scaleX;
        this.d *= scaleY;
        return this;
      }

      inverse() {
        return this;
      }
    };
  }
};

export const extractPdfText = async (bytes: Uint8Array): Promise<ExtractedPdf> => {
  try {
    ensurePdfRuntimePolyfills();

    // Supabase Edge Functions support npm imports through Deno. pdfjs is loaded lazily
    // so normal chat requests do not pay this cost.
    // @ts-ignore - Deno npm specifier is resolved by the Edge runtime.
    const pdfjs = await import('npm:pdfjs-dist/legacy/build/pdf.mjs');
    const loadingTask = pdfjs.getDocument({
      data: bytes,
      disableWorker: true,
      isEvalSupported: false,
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const pages: ExtractedPdfPage[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = cleanPdfText(
        content.items
          .map((item: { str?: string }) => item.str || '')
          .join(' ')
      );

      if (text) {
        pages.push({
          page: pageNumber,
          text,
        });
      }
    }

    return {
      text: cleanPdfText(pages.map((page) => page.text).join('\n\n')),
      pages,
    };
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Nao foi possivel extrair texto do PDF: ${error.message}`
        : 'Nao foi possivel extrair texto do PDF.'
    );
  }
};
