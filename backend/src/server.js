import { createApp } from './app.js';
import { createGeminiSuggester } from './gemini-suggester.js';

const port = Number(process.env.PORT ?? 8787);

// The key comes from backend/.env (loaded by "npm start"). It is never sent to the browser.
const apiKey = process.env.GEMINI_API_KEY?.trim();
const suggestCategory = createGeminiSuggester({
  apiKey,
  model: process.env.GEMINI_MODEL?.trim() || undefined,
});

// Listen on the loopback address only: this backend is for local development.
createApp({ suggestCategory }).listen(port, '127.0.0.1', () => {
  console.log(`AI backend listening on http://127.0.0.1:${port}`);
  console.log(
    apiKey
      ? 'Category suggestions: Gemini model (falls back to keywords on errors).'
      : 'Category suggestions: keyword rules (set GEMINI_API_KEY in backend/.env to use a model).',
  );
});
