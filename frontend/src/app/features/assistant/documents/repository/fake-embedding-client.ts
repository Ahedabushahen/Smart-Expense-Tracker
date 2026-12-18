import { embeddingDimensions } from '../document-limits';
import { EmbedPurpose, EmbeddingClient } from './embedding-client';

/**
 * An embedding client with no model, for tests and for working offline.
 * Each word is mapped to a spot in the vector, so texts that share words get similar vectors.
 * It records every call, so a test can check what was sent.
 */
export class FakeEmbeddingClient implements EmbeddingClient {
  readonly calls: { texts: string[]; purpose: EmbedPurpose }[] = [];
  failWith: Error | null = null;

  async embed(texts: string[], purpose: EmbedPurpose): Promise<number[][]> {
    this.calls.push({ texts: [...texts], purpose });

    if (this.failWith) {
      throw this.failWith;
    }

    return texts.map((text) => wordVector(text));
  }
}

/** A normalized vector where every word of the text adds weight to one position. */
export function wordVector(text: string): number[] {
  const vector = new Array<number>(embeddingDimensions).fill(0);

  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    vector[hash(word) % embeddingDimensions] += 1;
  }

  const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return length === 0 ? vector : vector.map((value) => value / length);
}

function hash(word: string): number {
  let result = 5381;
  for (const character of word) {
    result = ((result << 5) + result + character.codePointAt(0)!) >>> 0;
  }

  return result;
}
