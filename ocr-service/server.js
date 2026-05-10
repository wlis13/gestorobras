import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { runPdfOcr } from './services/ocrPipeline.js';

const app = express();
const port = Number(process.env.PORT || 8787);

app.use(helmet());
app.use(express.json({ limit: '16mb' }));

const requireApiKey = (req, res, next) => {
  const configuredKey = process.env.OCR_API_KEY || '';

  if (!configuredKey) return next();

  const authHeader = req.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';

  if (token !== configuredKey) {
    return res.status(401).json({
      error: 'Unauthorized',
    });
  }

  return next();
};

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gestorobras-ocr-service',
    provider: 'google-vision',
  });
});

app.post('/ocr/pdf', requireApiKey, async (req, res) => {
  const startedAt = Date.now();

  try {
    const { name, mimeType, base64 } = req.body || {};

    if (typeof base64 !== 'string' || !base64.trim()) {
      return res.status(400).json({
        error: 'Campo base64 e obrigatorio.',
      });
    }

    const result = await runPdfOcr({
      name,
      mimeType,
      base64,
    });

    return res.json({
      text: result.text,
      provider: result.provider,
      pages: result.pages,
      meta: {
        ...result.meta,
        elapsedMs: Date.now() - startedAt,
      },
    });
  } catch (error) {
    console.error('[ocr-service] OCR failed', error);

    return res.status(500).json({
      error: error instanceof Error ? error.message : 'OCR failed',
    });
  }
});

app.listen(port, () => {
  console.log(`[ocr-service] listening on http://localhost:${port}`);
});
