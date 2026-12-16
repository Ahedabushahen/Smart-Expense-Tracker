export interface PdfText {
  /** The text found in the PDF. Empty when the PDF has no text layer. */
  rawText: string;
  /** A short explanation the screen can show when rawText is empty. */
  message: string;
}

export interface PdfTextRepository {
  extractText(file: File): Promise<PdfText>;
}
