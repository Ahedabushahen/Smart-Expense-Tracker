import { binarize, ocrTargetSize, stretchContrast } from './image-preprocess';

function pixelsOf(...greys: number[]): Uint8ClampedArray {
  return new Uint8ClampedArray(greys.flatMap((grey) => [grey, grey, grey, 255]));
}

describe('stretchContrast', () => {
  it('pushes a dull photo to full black and white', () => {
    // Faint grey ink (100) on grey paper (150), 50 pixels each.
    const pixels = pixelsOf(...Array(50).fill(100), ...Array(50).fill(150));

    stretchContrast(pixels);

    expect(pixels[0]).toBe(0);
    expect(pixels[pixels.length - 4]).toBe(255);
  });

  it('turns colour into grey and keeps the alpha channel', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 128]);

    stretchContrast(pixels);

    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
    expect(pixels[3]).toBe(255);
    expect(pixels[7]).toBe(128);
  });

  it('leaves a flat picture alone instead of exploding the noise', () => {
    const pixels = pixelsOf(...Array(100).fill(200));

    stretchContrast(pixels);

    expect(Array.from(pixels.filter((_, index) => index % 4 === 0))).toEqual(Array(100).fill(200));
  });
});

describe('ocrTargetSize', () => {
  it('shrinks a 12 megapixel photo so its longest side is 2000', () => {
    expect(ocrTargetSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  });

  it('enlarges a small photo so the text is readable', () => {
    expect(ocrTargetSize(800, 600)).toEqual({ width: 1600, height: 1200 });
  });

  it('never enlarges more than 2.5 times', () => {
    expect(ocrTargetSize(400, 300)).toEqual({ width: 1000, height: 750 });
  });

  it('keeps a photo that is already a good size', () => {
    expect(ocrTargetSize(1800, 1200)).toEqual({ width: 1800, height: 1200 });
  });
});

describe('binarize', () => {
  it('turns faint ink black and paper white', () => {
    const pixels = pixelsOf(...Array(50).fill(40), ...Array(50).fill(210));

    binarize(pixels);

    expect(pixels[0]).toBe(0);
    expect(pixels[pixels.length - 4]).toBe(255);
  });
});
