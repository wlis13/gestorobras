/**
 * Reserved extension point for a future PDF -> image renderer.
 *
 * The first production path uses Google Vision's native PDF OCR support, which
 * avoids Poppler/GraphicsMagick native dependencies in deploy environments.
 * If native rendering becomes necessary, implement it here and call it from
 * ocrPipeline.js as a fallback.
 */
export async function convertPdfToImages() {
  throw new Error('PDF to image conversion is not enabled. Using Google Vision PDF OCR instead.');
}
