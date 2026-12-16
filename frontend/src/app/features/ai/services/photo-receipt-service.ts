import { ReceiptScanResult } from '../models/receipt-scan-result';
import { ImageTextRepository } from '../repository/image-text-repository';
import { validateImageFile } from './image-file';
import { ReceiptScanService } from './receipt-scan-service';

/** Turns a receipt photo into a scan result: validate, read the text (OCR), then scan the text. */
export class PhotoReceiptService {
  constructor(
    private readonly imageText: ImageTextRepository,
    private readonly scanner: ReceiptScanService,
  ) {}

  async scan(photo: Blob | null | undefined): Promise<ReceiptScanResult> {
    const problem = validateImageFile(photo);
    if (problem || !photo) {
      throw new Error(problem ?? 'Choose a photo first.');
    }

    const rawText = await this.imageText.extractText(photo);
    if (rawText.trim() === '') {
      throw new Error(
        'No text could be read in this photo. Try again with a flat, well-lit, sharp photo of the whole receipt.',
      );
    }

    return this.scanner.scan(rawText, 'photo-ocr');
  }
}
