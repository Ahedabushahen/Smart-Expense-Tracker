import { PdfTextRepository } from '../repository/pdf-text-repository';
import { PdfReceiptService } from './pdf-receipt-service';
import { ReceiptScanService } from './receipt-scan-service';

const pdf = new File(['%PDF-1.4'], 'receipt.pdf', { type: 'application/pdf' });

function service(repository: PdfTextRepository): PdfReceiptService {
  return new PdfReceiptService(repository, new ReceiptScanService());
}

describe('PdfReceiptService', () => {
  it('scans the text found in the PDF and marks the source as pdf-text', async () => {
    const result = await service({
      extractText: () =>
        Promise.resolve({ rawText: 'Cafe Aroma\n15/03/2026\nTotal 30.50', message: '' }),
    }).scan(pdf);

    expect(result.source).toBe('pdf-text');
    expect(result.amountMinor).toBe(3050);
    expect(result.spentOn).toBe('2026-03-15');
    expect(result.place).toBe('Cafe Aroma');
    expect(result.note).toBe('');
  });

  it('explains a PDF that has no text and does not scan it', async () => {
    await expect(
      service({
        extractText: () => Promise.resolve({ rawText: '', message: 'No text to read.' }),
      }).scan(pdf),
    ).rejects.toThrow('No text to read.');
  });

  it('rejects an invalid file before calling the backend', async () => {
    let called = false;
    const guarded = service({
      extractText: () => {
        called = true;
        return Promise.resolve({ rawText: 'x', message: '' });
      },
    });

    await expect(guarded.scan(new File(['hi'], 'notes.txt', { type: 'text/plain' }))).rejects.toThrow(
      'Only PDF',
    );
    await expect(guarded.scan(null)).rejects.toThrow('Choose a PDF');
    expect(called).toBe(false);
  });

  it('passes backend errors along', async () => {
    await expect(
      service({ extractText: () => Promise.reject(new Error('The AI backend is not reachable.')) }).scan(
        pdf,
      ),
    ).rejects.toThrow('not reachable');
  });
});
