import { maxChunkChars, targetChunkChars } from '../document-limits';

interface Unit {
  text: string;
  /** What separated this unit from the next one in the original text. */
  after: string;
}

/**
 * Splits text into pieces of about 500 characters (never more than 800) for searching.
 *
 * Paragraphs first, then lines, then sentences. Each piece after the first starts with the last
 * sentence of the piece before it, so a meaning that sits on the border is not cut in half.
 * Short text is one piece. Empty text is none. It never touches the network.
 */
export function splitText(text: string, target = targetChunkChars, max = maxChunkChars): string[] {
  const units = toUnits(text.replaceAll('\r\n', '\n').replaceAll('\r', '\n'), max);
  const chunks: string[] = [];

  let start = 0;
  while (start < units.length) {
    let end = start;
    let length = 0;

    while (end < units.length) {
      const addition = units[end].text.length + (end > start ? units[end - 1].after.length : 0);
      if (end > start && length + addition > target) {
        break;
      }

      length += addition;
      end += 1;
    }

    const chunk = join(units, start, end);
    chunks.push(chunk);

    if (end >= units.length) {
      break;
    }

    // The next piece starts with the last sentence of this one, when that leaves room and still moves forward.
    const overlapFits = end - 1 > start && join(units, end - 1, end).length <= target / 2;
    start = overlapFits ? end - 1 : end;
  }

  return chunks.filter((chunk) => chunk !== '');
}

function join(units: Unit[], start: number, end: number): string {
  let result = '';
  for (let index = start; index < end; index += 1) {
    result += units[index].text + (index < end - 1 ? units[index].after : '');
  }

  return result.trim();
}

/** Paragraphs, then lines, then sentences. A unit longer than `max` is cut at a space. */
function toUnits(text: string, max: number): Unit[] {
  const units: Unit[] = [];

  const paragraphs = text.split(/\n[ \t]*\n+/);
  paragraphs.forEach((paragraph, paragraphIndex) => {
    const lines = paragraph.split('\n');

    lines.forEach((line, lineIndex) => {
      const sentences = line.split(/(?<=[.!?…。])\s+/);

      sentences.forEach((sentence, sentenceIndex) => {
        const trimmed = sentence.trim();
        if (trimmed === '') {
          return;
        }

        const lastInLine = sentenceIndex === sentences.length - 1;
        const lastInParagraph = lastInLine && lineIndex === lines.length - 1;
        const after = lastInParagraph && paragraphIndex < paragraphs.length - 1 ? '\n\n' : lastInLine ? '\n' : ' ';

        const pieces = cutLongText(trimmed, max);
        pieces.forEach((piece, pieceIndex) => {
          units.push({ text: piece, after: pieceIndex === pieces.length - 1 ? after : ' ' });
        });
      });
    });
  });

  return units;
}

function cutLongText(text: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = text;

  while (rest.length > max) {
    const space = rest.lastIndexOf(' ', max);
    const cutAt = space > max / 2 ? space : max;
    pieces.push(rest.slice(0, cutAt).trim());
    rest = rest.slice(cutAt).trim();
  }

  if (rest !== '') {
    pieces.push(rest);
  }

  return pieces;
}
