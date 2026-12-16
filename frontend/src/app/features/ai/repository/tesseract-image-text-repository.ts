import { ImageTextRepository } from './image-text-repository';

// Phone photos can be 12 megapixels. OCR gets slow, not better, above this size.
const maxSide = 2000;

/**
 * Reads receipt photos with Tesseract OCR, entirely in the browser.
 * The photo is never uploaded. The OCR library and its Hebrew and English language data are
 * downloaded the first time a photo is scanned (several MB, then cached by the browser), so the
 * page stays light.
 */
export class TesseractImageTextRepository implements ImageTextRepository {
  async extractText(image: Blob): Promise<string> {
    try {
      const { createWorker } = await import('tesseract.js');
      // Hebrew and English together, because Israeli receipts mix both (Hebrew words, Latin numbers).
      const worker = await createWorker(['heb', 'eng']);

      try {
        const { data } = await worker.recognize(await shrink(image));
        return data.text.trim();
      } finally {
        await worker.terminate();
      }
    } catch {
      throw new Error(
        'The photo could not be read. Check your internet connection (the reader downloads once) and try again.',
      );
    }
  }
}

/** Scales a big photo down so its longest side is at most maxSide. Small photos are untouched. */
async function shrink(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));

  if (scale === 1) {
    bitmap.close();
    return image;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('shrink failed'))), 'image/png'),
  );
}
