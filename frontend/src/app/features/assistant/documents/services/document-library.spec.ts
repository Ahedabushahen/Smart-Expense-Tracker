import writeExcelFile from 'write-excel-file/universal-single-thread';
import { PdfText, PdfTextRepository } from '../../../expenses/ai/repository/pdf-text-repository';
import { DocumentChunk } from '../models/document-chunk';
import { EmbeddingError } from '../repository/embedding-client';
import { FakeChunkRepository } from '../repository/fake-chunk-repository';
import { FakeEmbeddingClient } from '../repository/fake-embedding-client';
import { DocumentLibrary, UploadError } from './document-library';

function setup(pdf: PdfText = { rawText: 'Electric company bill. Total 450 shekels for March.', message: '' }) {
  const embedder = new FakeEmbeddingClient();
  const chunks = new FakeChunkRepository();
  const extractText = vi.fn(async () => pdf);
  const pdfText: PdfTextRepository = { extractText };
  let counter = 0;
  const library = new DocumentLibrary(chunks, embedder, pdfText, () => new Date('2026-03-15T10:00:00.000Z'), () => `id-${(counter += 1)}`);
  return { library, chunks, embedder, extractText };
}

async function xlsxFile(rows: unknown[][], name = 'sales.xlsx'): Promise<File> {
  return new File([await writeExcelFile(rows as never).toBlob()], name);
}

const pdfFile = (name = 'electric-bill.pdf') => new File(['%PDF-1.4 fake'], name, { type: 'application/pdf' });

function chunkOf(overrides: Partial<DocumentChunk>): DocumentChunk {
  return {
    id: 'x',
    text: 'text',
    sourceType: 'note',
    sourceLabel: 'Note',
    expenseId: '',
    embedding: new Array(768).fill(0),
    createdAt: '2026-03-15T10:00:00.000Z',
    ...overrides,
  };
}

describe('DocumentLibrary.addFile', () => {
  it('makes a text PDF searchable, with the file name as the label', async () => {
    const { library, chunks, embedder, extractText } = setup();

    const added = await library.addFile(pdfFile());

    expect(added).toEqual({ label: 'electric-bill.pdf', pieces: 1, cut: false });
    expect(extractText).toHaveBeenCalledOnce();
    expect(chunks.chunks).toHaveLength(1);
    expect(chunks.chunks[0]).toMatchObject({
      sourceType: 'pdf',
      sourceLabel: 'electric-bill.pdf',
      expenseId: '',
      text: 'Electric company bill. Total 450 shekels for March.',
    });
    expect(embedder.calls[0].purpose).toBe('document');
  });

  it('makes the rows of an .xlsx file searchable, with headers attached', async () => {
    const { library, chunks } = setup();

    const added = await library.addFile(await xlsxFile([['Item', 'Price'], ['Milk', 6], ['Bread', 9]]));

    expect(added.pieces).toBe(1);
    expect(chunks.chunks[0].sourceType).toBe('excel');
    expect(chunks.chunks[0].sourceLabel).toBe('sales.xlsx');
    expect(chunks.chunks[0].text).toContain('Item: Milk, Price: 6');
  });

  it('says so and indexes nothing for an image-only PDF', async () => {
    const { library, chunks, embedder } = setup({ rawText: '', message: 'This PDF has no text to read. It may be a scanned image.' });

    await expect(library.addFile(pdfFile('scan.pdf'))).rejects.toThrow('This PDF has no text to read. It may be a scanned image.');
    expect(chunks.chunks).toEqual([]);
    expect(embedder.calls).toEqual([]);
  });

  it('rejects the wrong file type with a clear message and reads nothing', async () => {
    const { library, extractText, chunks } = setup();

    await expect(library.addFile(new File(['x'], 'photo.png', { type: 'image/png' }))).rejects.toThrow(
      'Only PDF files and Excel (.xlsx) files can be added.',
    );
    await expect(library.addFile(new File(['a,b'], 'data.csv'))).rejects.toBeInstanceOf(UploadError);
    expect(extractText).not.toHaveBeenCalled();
    expect(chunks.chunks).toEqual([]);
  });

  it('rejects a file that is too large', async () => {
    const { library, extractText } = setup();
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.pdf');

    await expect(library.addFile(big)).rejects.toThrow(/too large/);
    expect(extractText).not.toHaveBeenCalled();
  });

  it('says so for an Excel file with no data rows', async () => {
    const { library, chunks } = setup();

    await expect(library.addFile(await xlsxFile([['Only a header']]))).rejects.toThrow(/No rows with data/);
    expect(chunks.chunks).toEqual([]);
  });

  it('shows the reader\'s clear message for a damaged Excel file', async () => {
    const { library } = setup();

    await expect(library.addFile(new File(['not a zip'], 'broken.xlsx'))).rejects.toThrow(/could not be read as an Excel file/);
  });

  it('adding the same file again replaces the earlier copy', async () => {
    const { library, chunks } = setup();
    await library.addFile(pdfFile());

    await library.addFile(pdfFile());

    expect(chunks.chunks).toHaveLength(1);
  });

  it('does not touch an expense chunk that happens to have the same label', async () => {
    const { library, chunks } = setup();
    chunks.chunks.push(chunkOf({ id: 'keep', sourceType: 'note', sourceLabel: 'electric-bill.pdf', expenseId: 'e1' }));

    await library.addFile(pdfFile());

    expect(chunks.chunks.map((chunk) => chunk.id)).toContain('keep');
  });

  it('stops a file that would need more than 100 pieces, with a clear message, before anything is embedded or saved', async () => {
    const long = Array.from({ length: 800 }, (_, index) => `Line number ${index} with some more words in it to make it longer.`).join('\n');
    const { library, chunks, embedder } = setup({ rawText: long, message: '' });

    await expect(library.addFile(pdfFile('long.pdf'))).rejects.toThrow(/too long to add.*limit is 100/);

    expect(embedder.calls).toEqual([]);
    expect(chunks.chunks).toHaveLength(0);
  });

  it('says it was cut when an Excel sheet had more rows than the limit', async () => {
    const { library } = setup();
    const rows = [['N'], ...Array.from({ length: 600 }, (_, index) => [index])];

    expect((await library.addFile(await xlsxFile(rows))).cut).toBe(true);
  });

  it('shows a friendly message and saves nothing when the search service is off', async () => {
    const { library, chunks, embedder } = setup();
    embedder.failWith = new EmbeddingError('The search service is not reachable.', 0, 'unreachable');

    await expect(library.addFile(pdfFile())).rejects.toThrow('The search service is not available right now, so the file was not added.');
    expect(chunks.chunks).toEqual([]);
  });

  it('shows a friendly message for rate limits and passes on the daily limit message', async () => {
    const { library, embedder } = setup();

    embedder.failWith = new EmbeddingError('x', 429, 'rate_limited');
    await expect(library.addFile(pdfFile())).rejects.toThrow(/too many requests/i);

    embedder.failWith = new EmbeddingError("You've reached today's limit.", 429, 'daily_cap');
    await expect(library.addFile(pdfFile())).rejects.toThrow("You've reached today's limit.");
  });

  it('keeps the earlier copy of a file when the new one could not be embedded', async () => {
    const { library, chunks, embedder } = setup();
    await library.addFile(pdfFile());
    embedder.failWith = new EmbeddingError('down', 0, 'unreachable');

    await expect(library.addFile(pdfFile())).rejects.toBeInstanceOf(UploadError);

    expect(chunks.chunks).toHaveLength(1);
  });

  it('shows the PDF reader\'s own error, such as the backend being off', async () => {
    const { library, extractText } = setup();
    extractText.mockRejectedValueOnce(new Error('The AI backend is not reachable. Start it with "npm start" in the backend folder.'));

    const failure = library.addFile(pdfFile());
    await expect(failure).rejects.toThrow('The AI backend is not reachable.');
    await expect(failure).rejects.toBeInstanceOf(UploadError);
  });
});

describe('DocumentLibrary sources', () => {
  async function withChunks() {
    const { library, chunks } = setup();
    chunks.chunks = [
      chunkOf({ id: '1', sourceType: 'pdf', sourceLabel: 'electric-bill.pdf' }),
      chunkOf({ id: '2', sourceType: 'pdf', sourceLabel: 'electric-bill.pdf' }),
      chunkOf({ id: '3', sourceType: 'excel', sourceLabel: 'sales.xlsx' }),
      chunkOf({ id: '4', sourceType: 'note', sourceLabel: 'Note 2026-03-15, Food, 5.00 ILS', expenseId: 'e1' }),
      chunkOf({ id: '5', sourceType: 'receipt', sourceLabel: 'Receipt 2026-03-15, Food, 5.00 ILS', expenseId: 'e1' }),
      chunkOf({ id: '6', sourceType: 'receipt', sourceLabel: 'Receipt 2026-03-15, Food, 5.00 ILS', expenseId: 'e1' }),
    ];
    return { library, chunks };
  }

  it('lists each source once with its number of pieces', async () => {
    const { library } = await withChunks();

    expect(await library.listSources()).toEqual([
      { sourceType: 'pdf', sourceLabel: 'electric-bill.pdf', expenseId: '', pieces: 2 },
      { sourceType: 'note', sourceLabel: 'Note 2026-03-15, Food, 5.00 ILS', expenseId: 'e1', pieces: 1 },
      { sourceType: 'receipt', sourceLabel: 'Receipt 2026-03-15, Food, 5.00 ILS', expenseId: 'e1', pieces: 2 },
      { sourceType: 'excel', sourceLabel: 'sales.xlsx', expenseId: '', pieces: 1 },
    ].sort((a, b) => a.sourceLabel.localeCompare(b.sourceLabel)));
  });

  it('removes only the chunks of the chosen file', async () => {
    const { library, chunks } = await withChunks();

    await library.removeSource({ sourceType: 'pdf', sourceLabel: 'electric-bill.pdf', expenseId: '', pieces: 2 });

    expect(chunks.chunks.map((chunk) => chunk.id)).toEqual(['3', '4', '5', '6']);
  });

  it('removes only the receipt pieces of an expense and keeps its note pieces', async () => {
    const { library, chunks } = await withChunks();

    await library.removeSource({ sourceType: 'receipt', sourceLabel: 'Receipt 2026-03-15, Food, 5.00 ILS', expenseId: 'e1', pieces: 2 });

    expect(chunks.chunks.map((chunk) => chunk.id)).toEqual(['1', '2', '3', '4']);
  });

  it('removes everything with removeAll', async () => {
    const { library, chunks } = await withChunks();

    await library.removeAll();

    expect(chunks.chunks).toEqual([]);
    expect(await library.listSources()).toEqual([]);
  });
});
