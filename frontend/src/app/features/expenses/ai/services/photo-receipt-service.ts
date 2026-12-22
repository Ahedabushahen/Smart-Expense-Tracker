import { ReceiptScanResult } from '../models/receipt-scan-result';
import { ImageTextRepository } from '../repository/image-text-repository';
import { PhotoVisionRepository, PhotoVisionUnavailable } from '../repository/photo-vision-repository';
import { validateImageFile } from './image-file';
import { ReceiptScanService } from './receipt-scan-service';

/**
 * Turns a receipt photo into a scan result.
 * When the AI backend is on, the photo is read with the vision model.
 * If that is off or unreachable, the browser OCR reader is used instead.
 */
export class PhotoReceiptService {
  constructor(
    private readonly imageText: ImageTextRepository,
    private readonly scanner: ReceiptScanService,
    private readonly vision?: PhotoVisionRepository,
  ) {}

  async scan(photo: Blob | null | undefined): Promise<ReceiptScanResult> {
    const problem = validateImageFile(photo);
    if (problem || !photo) {
      throw new Error(problem ?? 'Choose a photo first.');
    }

    if (this.vision) {
      try {
        return await this.fromVision(photo);
      } catch (error) {
        if (!(error instanceof PhotoVisionUnavailable)) {
          throw error;
        }
      }
    }

    const rawText = await this.imageText.extractText(photo);
    if (rawText.trim() === '') {
      throw new Error(
        'No text could be read in this photo. Try again with a flat, well-lit, sharp photo of the whole receipt.',
      );
    }

    return this.scanner.scan(rawText, 'photo-ocr');
  }

  /** Uses the model's fields, and fills any gap from the same rules the PDF reader uses. */
  private async fromVision(photo: Blob): Promise<ReceiptScanResult> {
    const seen = await this.vision!.scan(photo);
    if (seen.rawText.trim() === '') {
      return seen;
    }

    const fromText = await this.scanner.scan(seen.rawText, seen.source);
    return {
      amountMinor: seen.amountMinor ?? fromText.amountMinor,
      currency: seen.currency || fromText.currency,
      category: seen.category || fromText.category,
      place: seen.place || fromText.place,
      note: '',
      spentOn: seen.spentOn || fromText.spentOn,
      rawText: seen.rawText,
      source: 'photo-ai',
    };
  }
}
