const hebrewLetter = /[\u0590-\u05FF\uFB1D-\uFB4F]/;

/** True when the text has any Hebrew letters. */
export function hasHebrew(text: string): boolean {
  return hebrewLetter.test(text);
}

type BidiEngine = { doBidiReorder(text: string): string };
type BidiEngineConstructor = new (options: Record<string, boolean>) => BidiEngine;

/** What to pass to every `doc.text(...)` call, so the PDF library does not reorder the text a second time. */
export const alreadyVisual = { isInputVisual: true, isOutputVisual: true } as const;

/**
 * A PDF draws letters from left to right, so Hebrew has to be handed over already in the order it
 * appears on the page. This returns a function that turns one line of text into that order.
 *
 * It uses the standard bidirectional-text engine that ships inside the PDF library (jsPDF), so
 * Hebrew words read right to left, numbers and Latin words inside them stay left to right, and
 * brackets are mirrored. Text without Hebrew is returned unchanged.
 */
export async function createVisualOrder(): Promise<(line: string) => string> {
  const { jsPDF } = await import('jspdf');
  const Engine = (jsPDF as unknown as { __bidiEngine__?: BidiEngineConstructor }).__bidiEngine__;

  if (!Engine) {
    throw new Error('The PDF library has no Hebrew support. Reports with Hebrew cannot be made.');
  }

  return (line) =>
    hasHebrew(line)
      ? new Engine({
          isInputVisual: false,
          isOutputVisual: true,
          isOutputRtl: false,
          isSymmetricSwapping: true,
        }).doBidiReorder(line)
      : line;
}
