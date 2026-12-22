import { binarize, ocrTargetSize, stretchContrast } from '../services/image-preprocess';
import { ImageTextRepository } from './image-text-repository';

/**
 * Reads receipt photos with Tesseract OCR, entirely in the browser.
 * The photo is never uploaded. The OCR library and its Hebrew and English language data are
 * downloaded the first time a photo is scanned (several MB, then cached by the browser), so the
 * page stays light.
 */
export class TesseractImageTextRepository implements ImageTextRepository {
  async extractText(image: Blob): Promise<string> {
    try {
      const { createWorker, PSM } = await import('tesseract.js');
      // Hebrew and English together, because Israeli receipts mix both (Hebrew words, Latin numbers).
      const worker = await createWorker(['heb', 'eng']);

      try {
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
        const { data } = await worker.recognize(await prepare(image));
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

/**
 * Gets the photo ready for OCR: scaled to a readable size (phone photos can be 12 megapixels, which is
 * slow and not better; tiny photos are too small to read), then grey with stretched contrast.
 */
async function prepare(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const { width, height } = ocrTargetSize(bitmap.width, bitmap.height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (!context) {
    bitmap.close();
    return image;
  }

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const pixels = context.getImageData(0, 0, width, height);
  stretchContrast(pixels.data);
  binarize(pixels.data);
  context.putImageData(pixels, 0, 0);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('prepare failed'))), 'image/png'),
  );
}
