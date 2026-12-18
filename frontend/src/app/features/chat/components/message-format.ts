/**
 * Turns the plain text of an assistant answer into a few simple blocks the chat can show nicely:
 * paragraphs, short headings, bullet or numbered lists, tables, bold words, and highlighted amounts.
 *
 * It only ever produces data, never HTML. The template shows each piece as text, so nothing the
 * model (or a document it read) writes can add a tag, a link, or a script to the page.
 */

export interface InlinePart {
  kind: 'text' | 'bold' | 'amount';
  text: string;
}

export type MessageBlock =
  | { kind: 'paragraph'; parts: InlinePart[] }
  | { kind: 'heading'; level: 2 | 3; parts: InlinePart[] }
  | { kind: 'list'; ordered: boolean; items: InlinePart[][] }
  | { kind: 'table'; header: InlinePart[][]; rows: InlinePart[][][] };

const heading = /^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/;
const bullet = /^\s*[-*•]\s+(.+)$/;
const numbered = /^\s*\d{1,2}[.)]\s+(.+)$/;
const tableRow = /^\s*\|.*\|\s*$/;
const tableSeparator = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** A money amount, a percentage, or a number with a currency, in English or Hebrew. */
const amount =
  /(?:[₪$€£]\s?\d(?:[\d,]*\d)?(?:\.\d+)?|\d(?:[\d,]*\d)?(?:\.\d+)?\s?(?:ILS|NIS|USD|EUR|GBP|CAD|AUD|JPY|CHF|₪|\$|€|£|%|ש"ח|שקלים|שקל))/gu;

export function formatMessage(text: string): MessageBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MessageBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = (): void => {
    if (paragraph.length > 0) {
      blocks.push({ kind: 'paragraph', parts: inline(paragraph.join('\n')) });
      paragraph = [];
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (line.trim() === '') {
      flushParagraph();
      continue;
    }

    const headingMatch = heading.exec(line);
    if (headingMatch) {
      flushParagraph();
      blocks.push({ kind: 'heading', level: headingMatch[1].length === 3 ? 3 : 2, parts: inline(headingMatch[2]) });
      continue;
    }

    if (tableRow.test(line) && index + 1 < lines.length && tableSeparator.test(lines[index + 1])) {
      flushParagraph();
      const header = cells(line);
      const rows: InlinePart[][][] = [];
      index += 2;
      while (index < lines.length && tableRow.test(lines[index])) {
        rows.push(cells(lines[index]));
        index += 1;
      }
      index -= 1;
      blocks.push({ kind: 'table', header, rows });
      continue;
    }

    const bulletMatch = bullet.exec(line);
    const numberedMatch = bulletMatch ? null : numbered.exec(line);
    if (bulletMatch || numberedMatch) {
      flushParagraph();
      const ordered = numberedMatch !== null;
      const pattern = ordered ? numbered : bullet;
      const items: InlinePart[][] = [];
      while (index < lines.length) {
        const match = pattern.exec(lines[index]);
        if (!match) {
          break;
        }
        items.push(inline(match[1]));
        index += 1;
      }
      index -= 1;
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  return blocks;
}

function cells(line: string): InlinePart[][] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => inline(cell.trim()));
}

/** Splits a line into plain text, **bold** words, and highlighted amounts. */
export function inline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];

  text.split(/(\*\*[^*\n]+\*\*)/g).forEach((piece) => {
    if (piece === '') {
      return;
    }

    if (piece.startsWith('**') && piece.endsWith('**') && piece.length > 4) {
      parts.push({ kind: 'bold', text: piece.slice(2, -2) });
      return;
    }

    let last = 0;
    for (const match of piece.matchAll(amount)) {
      if (match.index > last) {
        parts.push({ kind: 'text', text: piece.slice(last, match.index) });
      }
      parts.push({ kind: 'amount', text: match[0] });
      last = match.index + match[0].length;
    }

    if (last < piece.length) {
      parts.push({ kind: 'text', text: piece.slice(last) });
    }
  });

  return parts;
}
