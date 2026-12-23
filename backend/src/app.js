import express from 'express';
import multer from 'multer';
import { requireSignIn } from './auth/auth.js';
import { cleanText, validateChatRequest } from './chat/chat-messages.js';
import { ModelError } from './chat/gemini-chat.js';
import { suggestCategoryFromKeywords } from './suggest/keyword-rules.js';
import { limits as defaultLimits } from './limits/limits.js';
import { extractPdfText, looksLikePdf } from './pdf/pdf-text.js';
import { looksLikeReceiptImage } from './scan/receipt-image.js';
import { buildChatSystemPrompt } from './chat/prompts/chat-system-prompt.js';
import { guardReply } from './chat/reply-guard.js';
import { createUsageLimiter } from './limits/usage-limiter.js';

// The Angular dev server and the live site. Only these origins may call the backend from a browser.
const allowedOrigins = new Set([
  'http://localhost:4200',
  'http://127.0.0.1:4200',
  'https://smart-expense-tracker-ffe86.web.app',
  'https://smart-expense-tracker-ffe86.firebaseapp.com',
]);

const maxPdfBytes = 5 * 1024 * 1024;
const maxPhotoBytes = 10 * 1024 * 1024;

// Firebase Functions reads the request first and leaves the bytes on `rawBody`.
// Multer then finds an empty stream unless it is given those bytes again.
function feedUpload(request, busboy) {
  if (request.rawBody) {
    busboy.end(request.rawBody);
    return;
  }

  request.pipe(busboy);
}

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPdfBytes, files: 1 },
  streamHandler: feedUpload,
});

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxPhotoBytes, files: 1 },
  streamHandler: feedUpload,
});

const smallJson = express.json({ limit: '16kb' });
// Chat requests carry the conversation and tool results, and embedding requests carry up to 50 texts.
const largeJson = express.json({ limit: '256kb' });

const rejectAll = async () => {
  throw new Error('No sign-in check is set up.');
};

/**
 * Everything the backend needs from the outside is passed in, so tests can fake it.
 * - `verifyToken(token)` checks a Firebase ID token and returns `{ uid }`. Without it every AI route refuses everyone.
 * - `suggestCategory(note)` may be async. It defaults to the free keyword rules.
 * - `chatModel({ system, messages, tools })` and `embedder(texts, purpose)` talk to the model. When missing,
 *   the matching route answers 503 and the app falls back to its offline answers.
 */
export function createApp({
  verifyToken = rejectAll,
  suggestCategory = suggestCategoryFromKeywords,
  chatModel,
  embedder,
  scanReceipt,
  limits = defaultLimits,
  usageLimiter = createUsageLimiter({ limits }),
  logger = console,
  // Values that must never appear in a reply, such as the model key.
  secrets = [],
  today = () => new Date().toISOString().slice(0, 10),
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((_request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    response.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=()');
    next();
  });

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

  // Model calls cost money, so every AI route needs a signed-in person.
  app.use('/ai', requireSignIn(verifyToken));

  app.post('/ai/suggest-category', smallJson, async (request, response) => {
    const note = request.body?.note;

    if (typeof note !== 'string') {
      response.status(400).json({ error: 'The request body must be { "note": string }.' });
      return;
    }

    const cleaned = cleanText(note).trim();
    if (cleaned.length > 500) {
      response.status(400).json({ error: 'The note is too long.' });
      return;
    }

    response.json(await suggestCategory(cleaned));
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

    const allowedPdf = usageLimiter.use(request.uid, 'pdf');
    if (!allowedPdf.ok) {
      sendLimit(response, allowedPdf);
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

  // The photo is read in memory, sent to the model for this one call, and never stored.
  app.post('/ai/scan-photo', photoUpload.single('file'), async (request, response) => {
    if (!scanReceipt) {
      response.status(503).json({ error: 'Photo reading with the AI model is not set up on this backend.', code: 'not_configured' });
      return;
    }

    const file = request.file;
    if (!file) {
      response.status(400).json({ error: 'Send a photo in the "file" field.' });
      return;
    }

    if (!looksLikeReceiptImage(file.buffer)) {
      response.status(400).json({ error: 'Only JPG, PNG, or WebP photos can be scanned.' });
      return;
    }

    const allowed = usageLimiter.use(request.uid, 'scan');
    if (!allowed.ok) {
      sendLimit(response, allowed);
      return;
    }

    try {
      response.json(await scanReceipt(file.buffer));
    } catch (error) {
      sendModelError(response, error, logger);
    }
  });

  app.post('/ai/chat', largeJson, async (request, response) => {
    if (!chatModel) {
      response.status(503).json({ error: 'The chat assistant is not set up on this backend.', code: 'not_configured' });
      return;
    }

    const checked = validateChatRequest(request.body, limits);
    if (!checked.ok) {
      response.status(400).json({ error: checked.error });
      return;
    }

    const allowed = usageLimiter.use(request.uid, 'chat');
    if (!allowed.ok) {
      sendLimit(response, allowed);
      return;
    }

    try {
      const system = buildChatSystemPrompt(checked.today ?? today());
      const { usage, ...reply } = await chatModel({
        system,
        messages: checked.messages,
        tools: checked.tools,
      });

      // Token counts only. Never the messages, the prompt, or the key.
      logger.log(
        `[chat] user ${request.uid.slice(0, 6)}… tokens in=${usage.inputTokens} out=${usage.outputTokens} thought=${usage.thoughtTokens} total=${usage.totalTokens}`,
      );

      if (reply.type === 'tool_call') {
        response.json({ ...reply, ...reply.calls[0] });
        return;
      }

      // The model's words are checked once more so the prompt and the key never reach the browser.
      response.json({ ...reply, text: guardReply(reply.text, { system, secrets }) });
    } catch (error) {
      sendModelError(response, error, logger);
    }
  });

  app.post('/ai/embed', largeJson, async (request, response) => {
    if (!embedder) {
      response.status(503).json({ error: 'Search by meaning is not set up on this backend.', code: 'not_configured' });
      return;
    }

    const texts = request.body?.texts;
    const purpose = request.body?.purpose === 'query' ? 'query' : 'document';

    if (!Array.isArray(texts) || texts.length === 0 || !texts.every((text) => typeof text === 'string')) {
      response.status(400).json({ error: 'The request body must be { "texts": [non-empty strings] }.' });
      return;
    }

    const cleanedTexts = texts.map((text) => cleanText(text));
    if (!cleanedTexts.every((text) => text.trim() !== '')) {
      response.status(400).json({ error: 'The request body must be { "texts": [non-empty strings] }.' });
      return;
    }

    if (cleanedTexts.length > limits.maxEmbedTexts) {
      response.status(400).json({ error: `Send at most ${limits.maxEmbedTexts} texts at a time.` });
      return;
    }

    if (cleanedTexts.some((text) => text.length > limits.maxEmbedTextChars)) {
      response.status(400).json({ error: `Each text must be at most ${limits.maxEmbedTextChars} characters.` });
      return;
    }

    const allowed = usageLimiter.use(request.uid, 'embed', cleanedTexts.length);
    if (!allowed.ok) {
      sendLimit(response, allowed);
      return;
    }

    try {
      response.json({ embeddings: await embedder(cleanedTexts, purpose) });
    } catch (error) {
      sendModelError(response, error, logger);
    }
  });

  // Upload limits, bad JSON, and other parser errors become short JSON answers, never a stack trace.
  // eslint-disable-next-line no-unused-vars
  app.use((error, _request, response, _next) => {
    if (error instanceof multer.MulterError || error?.message === 'Unexpected end of form') {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      response.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'The file is larger than the upload limit.' : 'The upload could not be read.',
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

function sendLimit(response, limit) {
  if (limit.retryAfterSeconds) {
    response.setHeader('Retry-After', String(limit.retryAfterSeconds));
  }

  response.status(limit.status).json({ error: limit.error, code: limit.code });
}

/** A model problem becomes a short JSON answer. Details stay in the log, and never include the key or messages. */
function sendModelError(response, error, logger) {
  if (error instanceof ModelError) {
    response.status(error.status).json({ error: error.message, code: error.code });
    return;
  }

  logger.warn(`[ai] unexpected failure: ${error?.name ?? 'Error'}`);
  response.status(500).json({ error: 'Something went wrong.', code: 'error' });
}
