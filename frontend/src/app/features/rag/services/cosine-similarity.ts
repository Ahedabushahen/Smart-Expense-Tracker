/**
 * How alike two vectors are in direction: 1 means the same meaning, 0 means unrelated, -1 means opposite.
 * Vectors of different length, or with no length, give 0, so a damaged chunk is never a match.
 */
export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length === 0 || left.length !== right.length) {
    return 0;
  }

  let dot = 0;
  let leftSquares = 0;
  let rightSquares = 0;

  for (let index = 0; index < left.length; index += 1) {
    dot += left[index] * right[index];
    leftSquares += left[index] * left[index];
    rightSquares += right[index] * right[index];
  }

  const divisor = Math.sqrt(leftSquares) * Math.sqrt(rightSquares);
  return divisor === 0 ? 0 : dot / divisor;
}
