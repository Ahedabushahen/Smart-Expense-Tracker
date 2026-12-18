import { splitText } from './split-text';

const sentence = (n: number) => `This is sentence number ${n} and it has a few more words in it.`;
const longText = Array.from({ length: 40 }, (_, index) => sentence(index + 1)).join(' ');

describe('splitText', () => {
  it('makes one chunk out of a short note', () => {
    expect(splitText('Paid the electric bill for March.')).toEqual(['Paid the electric bill for March.']);
  });

  it('returns nothing for empty or whitespace-only text', () => {
    expect(splitText('')).toEqual([]);
    expect(splitText('   \n\n \t ')).toEqual([]);
  });

  it('splits a long text into several chunks, none above 800 characters', () => {
    const chunks = splitText(longText);

    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(800);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  it('keeps chunks near 500 characters', () => {
    const chunks = splitText(longText);

    for (const chunk of chunks.slice(0, -1)) {
      expect(chunk.length).toBeGreaterThan(300);
      expect(chunk.length).toBeLessThanOrEqual(500);
    }
  });

  it('starts each chunk with the last sentence of the one before', () => {
    const chunks = splitText(longText);

    for (let index = 1; index < chunks.length; index += 1) {
      const previousSentences = chunks[index - 1].split(/(?<=\.)\s+/);
      const lastSentence = previousSentences[previousSentences.length - 1];
      expect(chunks[index].startsWith(lastSentence)).toBe(true);
    }
  });

  it('covers all of the text, so nothing is lost', () => {
    const chunks = splitText(longText);
    const numbersSeen = new Set(chunks.flatMap((chunk) => [...chunk.matchAll(/sentence number (\d+)/g)].map((match) => match[1])));

    expect(numbersSeen.size).toBe(40);
  });

  it('splits on paragraph breaks first', () => {
    const first = 'First paragraph about groceries. '.repeat(10).trim();
    const second = 'Second paragraph about fuel. '.repeat(10).trim();

    const chunks = splitText(`${first}\n\n${second}`);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.some((chunk) => chunk.includes('\n\n'))).toBe(true);
  });

  it('keeps one line per row when rows have no full stops', () => {
    const rows = Array.from({ length: 30 }, (_, index) => `Date: 2026-03-${String(index + 1).padStart(2, '0')}, Category: Food, Amount: 12.50`);

    const chunks = splitText(rows.join('\n'));

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      for (const line of chunk.split('\n')) {
        expect(line).toMatch(/^Date: 2026-03-\d\d, Category: Food, Amount: 12\.50$/);
      }
    }
  });

  it('cuts one very long sentence at spaces, never above the limit', () => {
    const chunks = splitText('word '.repeat(600).trim());

    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(800);
    }
  });

  it('cuts a very long text with no spaces', () => {
    const chunks = splitText('x'.repeat(2000));

    expect(chunks.length).toBeGreaterThan(2);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(800);
    }
  });

  it('handles Hebrew text', () => {
    const hebrew = Array.from({ length: 30 }, (_, index) => `שילמתי חשבון חשמל מספר ${index + 1} עבור הדירה.`).join(' ');

    const chunks = splitText(hebrew);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]).toContain('שילמתי חשבון חשמל');
  });
});
