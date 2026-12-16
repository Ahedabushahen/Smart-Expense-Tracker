import express from 'express';
import multer from 'multer';
import { suggestCategoryFromKeywords } from './keyword-rules.js';
import { extractPdfText, looksLikePdf } from './pdf-text.js';

// The Angular dev server runs here. Only these origins may call the backend from a browser.
const allowedOrigins = new Set(['http://localhost:4200', 'http://127.0.0.1:4200']);

const maxPdfBytes = 5 * 1024 * 1024;

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPdfBytes, files: 1 },
});

/** `suggestCategory(note)` may be async. It defaults to the free keyword rules. */
export function createApp({ suggestCategory = suggestCategoryFromKeywords } = {}) {
  const app = express();

  app.use((request, response, next) => {
    const origin = request.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    }

    if (request.method === 'OPTIONS') {
      response.sendStatus(204);
      return;
    }

    next();
  });

  app.use(express.json({ limit: '16kb' }));

  app.post('/ai/suggest-category', async (request, response) => {
    const note = request.body?.note;

    if (typeof note !== 'string') {
      response.status(400).json({ error: 'The request body must be { "note": string }.' });
      return;
    }

    response.json(await suggestCategory(note));
  });

  // The PDF is read in memory and never written to disk, Storage, or a paid OCR service.
  app.post('/ai/scan-pdf', pdfUpload.single('file'), async (request, response) => {
    const file = request.file;

    if (!file) {
      response.status(400).json({ error: 'Send a PDF in the "file" field.' });
      return;
    }

    if (!looksLikePdf(file.buffer)) {
      response.status(400).json({ error: 'The file is not a PDF.' });
      return;
    }

    let rawText;
    try {
      rawText = await extractPdfText(file.buffer);
    } catch {
      response.status(422).json({ error: 'The PDF could not be read.' });
      return;
    }

    if (rawText === '') {
      response.json({
        rawText: '',
        message: 'This PDF has no text to read. It may be a scanned image.',
      });
      return;
    }

    response.json({ rawText });
  });

  // Upload limits, bad JSON, and other parser errors become short JSON answers, never a stack trace.
  // eslint-disable-next-line no-unused-vars
  app.use((error, _request, response, _next) => {
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'The PDF is larger than 5 MB.' : 'The upload could not be read.',
      });
      return;
    }

    const status = error.status ?? 500;
    response.status(status).json({
      error: status === 500 ? 'Something went wrong.' : 'The request could not be read.',
    });
  });

  return app;
}
