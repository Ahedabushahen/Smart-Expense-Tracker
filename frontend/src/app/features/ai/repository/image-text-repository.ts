export interface ImageTextRepository {
  /** Reads the text in a photo. Returns an empty string when none could be read. */
  extractText(image: Blob): Promise<string>;
}
