/** Every size and threshold of the document search in one place. */

/** How many numbers one embedding has. The backend and the Firestore rules use the same number. */
export const embeddingDimensions = 768;

/** The most texts the backend embeds in one request. */
export const embedBatchSize = 50;

/** Chunks are about this long and never longer than the maximum. The Firestore rules allow 1000. */
export const targetChunkChars = 500;
export const maxChunkChars = 800;

/** A note shorter than this, with no receipt text, is not worth indexing. */
export const minNoteChars = 20;

/** One expense never makes more chunks than this, however long its receipt text is. */
export const maxChunksPerExpense = 12;

/** One uploaded file never makes more chunks than this. */
export const maxChunksPerUpload = 100;

/** Uploaded files above this size are refused. */
export const maxUploadBytes = 5 * 1024 * 1024;

/** An Excel sheet is cut after this many rows (all sheets together). */
export const maxExcelRows = 500;

/** The text the model sees for one snippet is cut to this length. */
export const maxSnippetChars = 600;

/** How many snippets a search returns by default and at most. */
export const defaultSearchResults = 4;
export const maxSearchResults = 6;

/**
 * Chunks less similar to the question than this are dropped, so an unrelated question finds nothing.
 * This number should be checked against real embeddings: too high hides good matches, too low lets
 * unrelated text through.
 */
export const minSimilarity = 0.5;
