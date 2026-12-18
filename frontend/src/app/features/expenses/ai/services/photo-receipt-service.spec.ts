import { ImageTextRepository } from '../repository/image-text-repository';
import { PhotoReceiptService } from './photo-receipt-service';
import { ReceiptScanService } from './receipt-scan-service';

const photo = new Blob([new Uint8Array(10)], { type: 'image/jpeg' });

function service(repository: ImageTextRepository): PhotoReceiptService {
  return new PhotoReceiptService(repository, new ReceiptScanService());
}

describe('PhotoReceiptService', () => {
  it('scans the text read from the photo and marks the source as photo-ocr', async () => {
    const result = await service({
      extractText: () => Promise.resolve('Cafe Aroma\n15/03/2026\nTotal 30.50'),
    }).scan(photo);

    expect(result.source).toBe('photo-ocr');
    expect(result.amountMinor).toBe(3050);
    expect(result.spentOn).toBe('2026-03-15');
    expect(result.place).toBe('Cafe Aroma');
    expect(result.note).toBe('');
  });

  it('explains a photo with no readable text', async () => {
    await expect(service({ extractText: () => Promise.resolve('  \n ') }).scan(photo)).rejects.toThrow(
      'No text could be read',
    );
  });

  it('rejects an invalid file before reading it', async () => {
    let called = false;
    const guarded = service({
      extractText: () => {
        called = true;
        return Promise.resolve('x');
      },
    });

    await expect(guarded.scan(new Blob(['x'], { type: 'application/pdf' }))).rejects.toThrow('Only JPG');
    await expect(guarded.scan(null)).rejects.toThrow('Choose a photo');
    expect(called).toBe(false);
  });

  it('passes reader errors along', async () => {
    await expect(
      service({ extractText: () => Promise.reject(new Error('The photo could not be read.')) }).scan(photo),
    ).rejects.toThrow('could not be read');
  });
});
