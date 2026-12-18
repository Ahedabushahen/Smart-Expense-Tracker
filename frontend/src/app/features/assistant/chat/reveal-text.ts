/**
 * Breaks an answer into small pieces so it can appear on screen as if it is being written.
 * Prefers whole words when the text has spaces; otherwise grows by a few characters.
 */
export function writingChunks(text: string): string[] {
  if (text === '') {
    return [];
  }

  const chunks: string[] = [];
  const word = /[^\s]+(?:\s+|$)/g;
  let match: RegExpExecArray | null;
  let last = 0;

  while ((match = word.exec(text)) !== null) {
    chunks.push(match[0]);
    last = match.index + match[0].length;
  }

  if (last < text.length) {
    chunks.push(text.slice(last));
  }

  // One short step at a time so people can read along comfortably.
  return chunks.flatMap((piece) => (piece.length > 4 ? splitFixed(piece, 3) : [piece]));
}

/**
 * Calls `write` with a growing prefix of `text` until the whole answer is shown.
 * Respects Stop (`signal`) and "reduce motion" (shows everything at once).
 */
export async function writeGradually(
  text: string,
  write: (shown: string) => void,
  options: {
    signal?: AbortSignal;
    reducedMotion?: boolean;
    wait?: (ms: number) => Promise<void>;
  } = {},
): Promise<string> {
  const wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  if (options.reducedMotion || text.length === 0 || options.signal?.aborted) {
    const shown = options.signal?.aborted ? '' : text;
    write(shown);
    return shown;
  }

  let shown = '';
  const pieces = writingChunks(text);
  const stepMs = paceMs(text.length);

  for (const piece of pieces) {
    if (options.signal?.aborted) {
      break;
    }

    shown += piece;
    write(shown);
    await wait(stepMs);
  }

  return shown;
}

/** Comfortable reading pace; a bit quicker only on very long answers. */
function paceMs(length: number): number {
  if (length > 900) {
    return 55;
  }

  if (length > 400) {
    return 70;
  }

  return 85;
}

function splitFixed(text: string, size: number): string[] {
  const parts: string[] = [];
  for (let index = 0; index < text.length; index += size) {
    parts.push(text.slice(index, index + size));
  }

  return parts;
}

export function prefersReducedMotion(
  media: Pick<MediaQueryList, 'matches'> | null = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null,
): boolean {
  return media?.matches === true;
}
