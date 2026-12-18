import { PdfTextRepository } from '../../../expenses/ai/repository/pdf-text-repository';
import { ChunkSourceType, DocumentChunk } from '../models/document-chunk';
import { ChunkRepository } from '../repository/chunk-repository';
import { EmbeddingClient, EmbeddingError } from '../repository/embedding-client';
import { maxChunksPerUpload, maxUploadBytes } from '../document-limits';
import { ExcelReadError, readExcel } from './read-excel';
import { splitText } from './split-text';

/** The message is safe to show to the person as it is. */
export class UploadError extends Error {}

/** One document the person has made searchable: a file, or the note or receipt of one expense. */
export interface DocumentSource {
  sourceType: ChunkSourceType;
  sourceLabel: string;
  /** The expense it belongs to, or an empty string for a file. */
  expenseId: string;
  /** How many pieces (chunks) it was split into. */
  pieces: number;
}

export interface AddedFile {
  /** The file name, which is also the source label. */
  label: string;
  pieces: number;
  /** True when a long spreadsheet was only read up to its row limit. */
  cut: boolean;
}

/**
 * Everything about the person's own searchable documents besides expenses: adding a PDF or an Excel
 * file, listing what is indexed, and removing it. The original file is read in the browser or sent
 * only to the local backend to read its text. It is never stored anywhere, only its text pieces are.
 */
export class DocumentLibrary {
  constructor(
    private readonly chunks: ChunkRepository,
    private readonly embedder: EmbeddingClient,
    private readonly pdfText: PdfTextRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  /** Reads a file, splits its text, and saves the pieces so the chat can find them. Throws an UploadError the person can read. */
  async addFile(file: File, signal?: AbortSignal): Promise<AddedFile> {
    const kind = fileKind(file.name);
    if (kind === null) {
      throw new UploadError('Only PDF files and Excel (.xlsx) files can be added.');
    }

    if (file.size > maxUploadBytes) {
      throw new UploadError(`That file is too large. The limit is ${Math.round(maxUploadBytes / (1024 * 1024))} MB.`);
    }

    const { text, cutByReader } = kind === 'pdf' ? await this.readPdf(file) : await this.readSheet(file);

    const pieces = splitText(text);
    if (pieces.length > maxChunksPerUpload) {
      // Nothing is sent to be embedded and nothing is saved, so a file that is too long costs nothing.
      throw new UploadError(
        `That file is too long to add. It would need ${pieces.length} pieces and the limit is ${maxChunksPerUpload}. Try a shorter file or split it into parts.`,
      );
    }

    const label = file.name.trim().slice(0, 200);

    let embeddings: number[][];
    try {
      embeddings = await this.embedder.embed(pieces, 'document', signal);
    } catch (error) {
      throw toUploadError(error);
    }

    // Adding the same file again replaces the earlier copy instead of doubling it.
    await this.chunks.removeBySource({ sourceLabel: label, sourceType: kind });

    const createdAt = this.now().toISOString();
    const made: DocumentChunk[] = pieces.map((piece, index) => ({
      id: this.newId(),
      text: piece,
      sourceType: kind,
      sourceLabel: label,
      expenseId: '',
      embedding: embeddings[index],
      createdAt,
    }));
    await this.chunks.add(made);

    return { label, pieces: made.length, cut: cutByReader };
  }

  /** Every indexed source with its number of pieces, sorted by label. */
  async listSources(): Promise<DocumentSource[]> {
    const sources = new Map<string, DocumentSource>();

    for (const chunk of await this.chunks.list()) {
      const key = `${chunk.sourceType}\u0000${chunk.sourceLabel}\u0000${chunk.expenseId}`;
      const source = sources.get(key) ?? {
        sourceType: chunk.sourceType,
        sourceLabel: chunk.sourceLabel,
        expenseId: chunk.expenseId,
        pieces: 0,
      };
      source.pieces += 1;
      sources.set(key, source);
    }

    return [...sources.values()].sort(
      (left, right) => left.sourceLabel.localeCompare(right.sourceLabel) || left.sourceType.localeCompare(right.sourceType),
    );
  }

  /** Removes the pieces of one source. It never deletes an expense. */
  async removeSource(source: DocumentSource): Promise<void> {
    await this.chunks.removeBySource(
      source.expenseId !== ''
        ? { expenseId: source.expenseId, sourceType: source.sourceType }
        : { sourceLabel: source.sourceLabel, sourceType: source.sourceType },
    );
  }

  /** Removes every piece of every source. It never deletes an expense. */
  async removeAll(): Promise<void> {
    await this.chunks.removeAll();
  }

  private async readPdf(file: File): Promise<{ text: string; cutByReader: boolean }> {
    let result;
    try {
      result = await this.pdfText.extractText(file);
    } catch (error) {
      // The PDF reader writes its messages for the person, for example when the backend is off.
      throw new UploadError(error instanceof Error && error.message ? error.message : 'The PDF could not be read.');
    }

    if (result.rawText.trim() === '') {
      throw new UploadError(
        result.message || 'No text could be read from this PDF. It may be a scanned image, so nothing was added.',
      );
    }

    return { text: result.rawText, cutByReader: false };
  }

  private async readSheet(file: File): Promise<{ text: string; cutByReader: boolean }> {
    try {
      const result = await readExcel(file);
      if (result.rows === 0) {
        throw new UploadError('No rows with data were found in this file, so nothing was added.');
      }

      return { text: result.text, cutByReader: result.truncated };
    } catch (error) {
      throw error instanceof ExcelReadError ? new UploadError(error.message) : error;
    }
  }
}

function fileKind(name: string): 'pdf' | 'excel' | null {
  if (/\.pdf$/i.test(name)) {
    return 'pdf';
  }

  return /\.xlsx$/i.test(name) ? 'excel' : null;
}

function toUploadError(error: unknown): Error {
  if (error instanceof EmbeddingError) {
    if (error.code === 'rate_limited') {
      return new UploadError('That is too many requests at once. Please wait a minute and try again.');
    }

    if (error.code === 'daily_cap') {
      return new UploadError(error.message);
    }

    if (error.code === 'unreachable' || error.code === 'not_configured') {
      return new UploadError('The search service is not available right now, so the file was not added.');
    }

    return new UploadError('The file could not be prepared for searching. Please try again.');
  }

  return error instanceof Error ? error : new Error('The file could not be added.');
}
