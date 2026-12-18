import { ReceiptScanResult } from '../models/receipt-scan-result';
import { PdfTextRepository } from '../repository/pdf-text-repository';
import { validatePdfFile } from './pdf-file';
import { ReceiptScanService } from './receipt-scan-service';

/** Turns a PDF file into a receipt scan result: validate, read the text, then scan the text. */
export class PdfReceiptService {
  constructor(
    private readonly pdfText: PdfTextRepository,
    private readonly scanner: ReceiptScanService,
  ) {}

  async scan(file: File | null | undefined): Promise<ReceiptScanResult> {
    const problem = validatePdfFile(file);
    if (problem || !file) {
      throw new Error(problem ?? 'Choose a PDF file first.');
    }

    const { rawText, message } = await this.pdfText.extractText(file);
    if (rawText.trim() === '') {
      throw new Error(message || 'This PDF has no text to read. It may be a scanned image.');
    }

    return this.scanner.scan(rawText, 'pdf-text');
  }
}
