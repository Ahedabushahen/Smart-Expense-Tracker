# Smart Expense Tracker backend

A small local backend for the AI features. It is for development only: it listens on `127.0.0.1` and is not deployed.

## Run it

```bash
cd backend
npm install
npm start
```

It listens on http://127.0.0.1:8787. Set `PORT` to use another port.

Run the tests with `npm test`.

## Routes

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

## Using the Gemini model for suggestions

By default `POST /ai/suggest-category` uses the free keyword rules. To use the Gemini model instead:

1. Copy `.env.example` to `.env` (git ignores `.env`).
2. Put your own key after `GEMINI_API_KEY=`.
3. Run `npm start`. The startup message says which engine is active.

With a key, the route sends only the note text (cut to 200 characters) to Google's Interactions API and answers with `"source": "model"`. If the call fails for any reason (network, quota, bad answer), the route falls back to the keyword rules and answers with `"source": "keywords"`. The request and response shape never change, so the Angular app is the same either way.

The key lives only in `backend/.env`. It is never sent to the browser, never logged, and never committed. Set a spending limit on the key in Google AI Studio.

## Notes

- Only `http://localhost:4200` and `http://127.0.0.1:4200` may call it from a browser.
- The keyword list in `src/keyword-rules.js` mirrors the Angular fake repository. Keep them in step until a real model replaces them.
- No Firebase deploy, no Firebase Admin, and no paid plan are used.
- Secrets belong in a gitignored `.env` file, never in the repository.
