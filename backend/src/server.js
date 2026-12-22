import { createApp } from './app.js';
import { createTokenVerifier } from './auth/auth.js';
import { createGeminiChat } from './chat/gemini-chat.js';
import { createGeminiEmbedder } from './embed/gemini-embedder.js';
import { createGeminiSuggester } from './suggest/gemini-suggester.js';
import { createGeminiReceiptScanner } from './scan/gemini-receipt.js';

const port = Number(process.env.PORT ?? 8787);

// The key comes from backend/.env (loaded by "npm start"). It is never sent to the browser.
const apiKey = process.env.GEMINI_API_KEY?.trim();
const suggestCategory = createGeminiSuggester({
  apiKey,
  model: process.env.GEMINI_MODEL?.trim() || undefined,
});

// Without a key these stay off and their routes answer 503, so the app uses its offline answers.
const chatModel = apiKey
  ? createGeminiChat({ apiKey, model: process.env.GEMINI_CHAT_MODEL?.trim() || process.env.GEMINI_MODEL?.trim() || undefined })
  : undefined;
const embedder = apiKey ? createGeminiEmbedder({ apiKey }) : undefined;
const scanReceipt = apiKey
  ? createGeminiReceiptScanner({ apiKey, model: process.env.GEMINI_MODEL?.trim() || undefined })
  : undefined;

// Only a signed-in person may call the AI routes. The check needs just the Firebase project id.
const verifyToken = createTokenVerifier();

// Listen on the loopback address only: this backend is for local development.
createApp({ verifyToken, suggestCategory, chatModel, embedder, scanReceipt, secrets: apiKey ? [apiKey] : [] }).listen(port, '127.0.0.1', () => {
  console.log(`AI backend listening on http://127.0.0.1:${port}`);
  console.log('Sign-in check: on (Firebase ID token required for every /ai route).');
  console.log(
    apiKey
      ? 'Category suggestions, chat, photo receipts, and search by meaning: Gemini model (suggestions fall back to keywords on errors).'
      : 'Category suggestions: keyword rules. Chat, photo AI, and search by meaning: off (set GEMINI_API_KEY in backend/.env).',
  );
});
