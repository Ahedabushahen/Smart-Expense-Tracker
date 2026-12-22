import { PDFParse } from 'pdf-parse';
import { repairHebrewOrder } from './hebrew-order.js';

/** A real PDF starts with "%PDF-". The browser-sent content type alone is not trusted. */
export function looksLikePdf(buffer) {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
}

/**
 * Reads the text layer of a PDF. A scanned, image-only PDF has no text layer and gives an empty string.
 * Throws when the bytes are not a readable PDF.
 */
export async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });

  try {
    const result = await parser.getText();
    // Join the pages' own text. The library's combined `text` adds "-- 1 of 1 --" markers,
    // which would make an image-only PDF look like it has content.
    const text = result.pages
      .slice(0, 20)
      .map((page) => page.text.trim())
      .filter((pageText) => pageText !== '')
      .join('\n\n');

    return repairHebrewOrder(text).slice(0, 80_000);
  } finally {
    await parser.destroy();
  }
}
