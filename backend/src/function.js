import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './app.js';
import { createTokenVerifier } from './auth/auth.js';
import { createGeminiChat } from './chat/gemini-chat.js';
import { createGeminiEmbedder } from './embed/gemini-embedder.js';
import { createGeminiReceiptScanner } from './scan/gemini-receipt.js';
import { createGeminiSuggester } from './suggest/gemini-suggester.js';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

let app;

function liveApp() {
  if (app) {
    return app;
  }

  const apiKey = geminiApiKey.value()?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || undefined;
  app = createApp({
    verifyToken: createTokenVerifier(),
    suggestCategory: createGeminiSuggester({ apiKey, model }),
    chatModel: apiKey
      ? createGeminiChat({ apiKey, model: process.env.GEMINI_CHAT_MODEL?.trim() || model })
      : undefined,
    embedder: apiKey ? createGeminiEmbedder({ apiKey }) : undefined,
    scanReceipt: apiKey ? createGeminiReceiptScanner({ apiKey, model }) : undefined,
    secrets: apiKey ? [apiKey] : [],
  });
  return app;
}

/** The live AI API. Firebase Hosting sends `/ai/**` here. */
export const api = onRequest(
  {
    secrets: [geminiApiKey],
    region: 'us-central1',
    memory: '1GiB',
    timeoutSeconds: 120,
    cors: false,
  },
  (request, response) => liveApp()(request, response),
);
