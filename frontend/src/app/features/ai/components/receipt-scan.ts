import { Component, OnDestroy, inject, output, signal } from '@angular/core';
import { ReceiptScanResult } from '../models/receipt-scan-result';
import { validateImageFile } from '../services/image-file';
import { validatePdfFile } from '../services/pdf-file';
import { PdfReceiptService } from '../services/pdf-receipt-service';
import { PhotoReceiptService } from '../services/photo-receipt-service';
import { CameraCapture } from './camera-capture';

@Component({
  selector: 'app-receipt-scan',
  imports: [CameraCapture],
  templateUrl: './receipt-scan.html',
  styleUrl: './receipt-scan.css',
})
export class ReceiptScan implements OnDestroy {
  private readonly pdfReceipt = inject(PdfReceiptService);
  private readonly photoReceipt = inject(PhotoReceiptService);

  /** Emits a scan result. The parent decides what to do with it; nothing is saved here. */
  readonly scanned = output<ReceiptScanResult>();

  protected readonly working = signal(false);
  protected readonly workingLabel = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly fileName = signal<string | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly cameraOpen = signal(false);

  ngOnDestroy(): void {
    this.clearPreview();
  }

  protected async pdfChosen(event: Event): Promise<void> {
    const file = takeFile(event);
    if (!file) {
      return;
    }

    this.clearPreview();
    this.fileName.set(file.name);

    const problem = validatePdfFile(file);
    if (problem) {
      this.error.set(problem);
      return;
    }

    await this.run('Reading the PDF…', () => this.pdfReceipt.scan(file));
  }

  protected async photoChosen(event: Event): Promise<void> {
    const file = takeFile(event);
    if (file) {
      await this.scanPhoto(file);
    }
  }

  protected openCamera(): void {
    this.error.set(null);
    this.cameraOpen.set(true);
  }

  protected async cameraCaptured(file: File): Promise<void> {
    this.cameraOpen.set(false);
    await this.scanPhoto(file);
  }

  private async scanPhoto(file: File): Promise<void> {
    this.clearPreview();
    this.fileName.set(file.name);

    const problem = validateImageFile(file);
    if (problem) {
      this.error.set(problem);
      return;
    }

    if (typeof URL.createObjectURL === 'function') {
      this.previewUrl.set(URL.createObjectURL(file));
    }

    await this.run('Reading the photo… the first photo takes longer while the reader downloads.', () =>
      this.photoReceipt.scan(file),
    );
  }

  private async run(label: string, scan: () => Promise<ReceiptScanResult>): Promise<void> {
    this.error.set(null);
    this.workingLabel.set(label);
    this.working.set(true);

    try {
      this.scanned.emit(await scan());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'The receipt could not be scanned.');
    } finally {
      this.working.set(false);
    }
  }

  private clearPreview(): void {
    const url = this.previewUrl();
    if (url) {
      URL.revokeObjectURL(url);
    }

    this.previewUrl.set(null);
    this.fileName.set(null);
    this.error.set(null);
  }
}

/** Takes the chosen file and clears the input, so choosing the same file again still works. */
function takeFile(event: Event): File | null {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  input.value = '';
  return file;
}
