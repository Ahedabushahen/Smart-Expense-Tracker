import { ReceiptScanResult } from '../models/receipt-scan-result';

/** Reads a receipt photo with the AI model. Throws when the backend cannot do that. */
export interface PhotoVisionRepository {
  scan(photo: Blob): Promise<ReceiptScanResult>;
}

/** A vision scan that failed in a way the local OCR reader may still recover from. */
export class PhotoVisionUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoVisionUnavailable';
  }
}
