/**
 * Makes a receipt photo easier for OCR: grey, with the darkest ink pushed to black and the paper
 * pushed to white. Receipts photographed in dim light or on thermal paper are often low contrast.
 * Works on RGBA pixel data in place (the format of canvas ImageData).
 */
export function stretchContrast(pixels: Uint8ClampedArray): void {
  const histogram = new Uint32Array(256);
  const count = pixels.length / 4;

  for (let i = 0; i < pixels.length; i += 4) {
    const grey = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    pixels[i] = pixels[i + 1] = pixels[i + 2] = grey;
    histogram[grey]++;
  }

  const low = percentile(histogram, count * 0.02);
  const high = percentile(histogram, count * 0.98);

  // A flat picture (one colour) has nothing to stretch.
  if (high - low < 16) {
    return;
  }

  const scale = 255 / (high - low);
  for (let i = 0; i < pixels.length; i += 4) {
    const stretched = Math.max(0, Math.min(255, Math.round((pixels[i] - low) * scale)));
    pixels[i] = pixels[i + 1] = pixels[i + 2] = stretched;
  }
}

function percentile(histogram: Uint32Array, target: number): number {
  let seen = 0;

  for (let value = 0; value < histogram.length; value++) {
    seen += histogram[value];
    if (seen >= target) {
      return value;
    }
  }

  return 255;
}

/** The size to draw the photo at: small photos grow, huge ones shrink, so text is neither tiny nor slow. */
export function ocrTargetSize(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  const scale = longest < minSide ? Math.min(maxUpscale, minSide / longest) : Math.min(1, maxSide / longest);

  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const minSide = 1600;
const maxSide = 2000;
const maxUpscale = 2.5;
