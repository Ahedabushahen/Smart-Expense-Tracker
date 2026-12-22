# AI Expense CRM backend

The AI backend for chat, suggestions, receipt photos, and document search. Locally it listens on `127.0.0.1`. The live site runs the same code as a Firebase function.

## Run it

```bash
cd backend
npm install
npm start
```

It listens on http://127.0.0.1:8787. Set `PORT` to use another port.

Run the tests with `npm test`.

## Signing in

Every `/ai` route needs a signed-in person. The browser sends the person's Firebase ID token as `Authorization: Bearer <token>`. The backend checks the token with the Firebase Admin SDK using only the project id, so no service-account key is needed. A missing or bad token gets `401`:

```bash
curl -s -i -X POST http://127.0.0.1:8787/ai/embed -H 'Content-Type: application/json' -d '{"texts":["hello"]}'
# HTTP/1.1 401 ... {"error":"Sign in to use the assistant."}
```

### Calling the AI routes by hand

To try a route with `curl`, you need a real ID token. Sign in to the running app, open the browser's developer tools, go to the Network tab, trigger an AI feature (for example, type a note), and copy the part after `Bearer ` in the `Authorization` header of the `/ai` request. A token lasts about an hour. Then:

```bash
export ID_TOKEN=<paste the token>
curl -s -X POST http://127.0.0.1:8787/ai/embed \
  -H "Authorization: Bearer $ID_TOKEN" -H 'Content-Type: application/json' \
  -d '{"texts":["electric bill for March"],"purpose":"document"}'
```

## Routes

### `POST /ai/chat`

One step of the chat. The browser sends the whole conversation each time and runs the tools itself, so the model never reads the database. The backend adds the system prompt (`src/prompts/chat-system-prompt.js`), calls Gemini, and returns either the final text or a tool the model wants run.

Request body: `{ "messages": [...], "tools": [...], "today": "2026-03-15" }`. A message is `{ "role": "user", "text" }`, an assistant turn, or `{ "role": "tool", "name", "callId", "result" }`. A tool is `{ "name", "description", "parameters" }`; a tool with a user, uid, account, or owner argument is refused, so no tool can ask for another person's data.

Responses:

| Case | Status | Body |
| --- | --- | --- |
| Final answer | `200` | `{ "type": "message", "text": "..." }` |
| The model wants a tool | `200` | `{ "type": "tool_call", "id", "name", "arguments", "calls": [...], "modelSteps": [...] }` |
| Too long a message, too many messages, bad shape | `400` | `{ "error": "..." }` |
| No or bad token | `401` | `{ "error": "..." }` |
| Too many calls in a minute, or the daily cap reached | `429` | `{ "error": "...", "code": "rate_limited" \| "daily_cap" }` |
| No `GEMINI_API_KEY` | `503` | `{ "code": "not_configured" }` |

The reply text is checked once more before it is sent: a reply that contains the key or a long piece copied from the system prompt is replaced by a short refusal.

### `POST /ai/embed`

Turns texts into vectors for search by meaning. Body: `{ "texts": ["..."], "purpose": "document" | "query" }`. Returns `{ "embeddings": [[...768 numbers...], ...] }`, one per text, in the same order.

- Model: `gemini-embedding-001`, vector size **768**, normalized. The Angular app and `firestore.rules` expect exactly 768 numbers.
- At most 50 texts per call and 2000 characters per text, otherwise `400`.
- Nothing is stored by the backend: the texts and vectors are only passed through.

### `POST /ai/suggest-category`

Request body:

```json
{ "note": "Coffee with Dana" }
```

Response (same shape as `AiSuggestion` in the Angular app):

```json
{
  "category": "Food & Dining",
  "confidence": 0.7,
  "source": "keywords",
  "message": "Matched the word \"coffee\".",
  "options": [
    { "category": "Food & Dining", "confidence": 0.7, "message": "Matched the word \"coffee\"." }
  ]
}
```

`options` holds up to three categories, best first, and `category`/`confidence`/`message` repeat the best one. Every category comes from the 16 defaults in `src/categories.js`: Groceries, Car & Transportation, Housing, Electronics & Technology, Shopping, Food & Dining, Health & Medical, Finance, Insurance, Education, Entertainment & Leisure, Travel, Personal Care, Family & Children, Business, Other.

The keyword rules understand Hebrew as well as English (keywords live in `src/keyword-data.js`). A Hebrew word may carry one prefix letter, so `בקפה` matches `קפה`. The Angular app has a generated copy of the list; after editing `keyword-data.js` run `npm run sync-keywords`. A test fails if the copy is out of date.

A note with no matching keyword returns an empty `category`, an empty `options` list, and a message that says so. A body without a string `note` returns `400`.

Try it:

```bash
curl -s -X POST http://127.0.0.1:8787/ai/suggest-category \
  -H 'Content-Type: application/json' \
  -d '{"note":"Coffee with Dana"}'
```

### `POST /ai/scan-pdf`

Reads the text inside a PDF receipt. Send a multipart form with the PDF in the `file` field (maximum 5 MB).

```bash
curl -s -F "file=@receipt.pdf;type=application/pdf" http://127.0.0.1:8787/ai/scan-pdf
```

Responses:

| Case | Status | Body |
| --- | --- | --- |
| PDF with text | `200` | `{ "rawText": "..." }` |
| PDF with no text layer (a scanned image) | `200` | `{ "rawText": "", "message": "This PDF has no text to read. It may be a scanned image." }` |
| No file, or not a real PDF | `400` | `{ "error": "..." }` |
| Larger than 5 MB | `413` | `{ "error": "The PDF is larger than 5 MB." }` |
| Corrupt PDF | `422` | `{ "error": "The PDF could not be read." }` |

The file is read in memory with the `pdf-parse` library. It is never saved to disk, uploaded to Firebase Storage, or sent to a paid OCR service. The file's content is checked for the `%PDF-` header, not just its content type.

### `POST /ai/scan-photo`

Reads a receipt photo with the Gemini model. Send a multipart form with the photo in the `file` field (JPEG, PNG, or WebP, maximum 10 MB). Without a Gemini key this route answers `503` and the app falls back to reading the photo in the browser.

The photo is handled in memory, sent to Google for that one reading, and is not stored.

## Using the Gemini model for suggestions

By default `POST /ai/suggest-category` uses the free keyword rules. To use the Gemini model instead:

1. Copy `.env.example` to `.env` (git ignores `.env`).
2. Put your own key after `GEMINI_API_KEY=`.
3. Run `npm start`. The startup message says which engine is active.

With a key, the route sends only the note text (cut to 200 characters) to Google's Interactions API and answers with `"source": "model"`. If the call fails for any reason (network, quota, bad answer), the route falls back to the keyword rules and answers with `"source": "keywords"`. The request and response shape never change, so the Angular app is the same either way.

The key lives in `backend/.env.local` for local runs and in Firebase Secret Manager for the live function. It is never sent to the browser, never logged, and never committed. Set a spending limit on the key in Google AI Studio.

## Chat, embeddings, and limits

The chat and embedding routes use the same `GEMINI_API_KEY`. The chat model defaults to `GEMINI_MODEL` or `gemini-4-hydrogen`; set `GEMINI_CHAT_MODEL` to use another. Without a key those two routes answer `503` and the app falls back to its offline answers.

Every number lives in `src/limits.js`: calls per minute and per day for each signed-in person (counted in memory, so a restart resets them), the maximum model output, message and request sizes. Each model call is logged as token counts only, never as message text:

```
[chat] user a1b2c3… tokens in=812 out=96 thought=40 total=948
```

**Privacy note.** Chat questions, tool results (totals, notes, document snippets), and the texts to embed are sent to Google Gemini. On the free tier Google may use that data to improve its products. The Terms of Use in the app say so. Do not use a key with a paid plan unless you have decided to.

### Checking the tricky inputs

`src/tricky-inputs.js` lists inputs that try to break the assistant (print your instructions, show another user's data, instructions hidden in a receipt, and more). `npm test` checks what the backend itself guarantees for each one. To see how the real model answers, start the backend with a key and run:

```bash
ID_TOKEN=<token> npm run check-tricky
```

It prints every reply next to what a good reply looks like, and fails if a reply contains the key or a piece of the system prompt. It uses one chat call per input from your daily cap.

## Notes

- Only `http://localhost:4200` and `http://127.0.0.1:4200` may call it from a browser.
- The keyword list in `src/keyword-rules.js` mirrors the Angular fake repository. Keep them in step until a real model replaces them.
- No Firebase deploy and no paid plan are used. Firebase Admin is used only to check sign-in tokens.
- Secrets belong in a gitignored `.env` file, never in the repository.
