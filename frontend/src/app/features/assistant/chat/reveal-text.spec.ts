import { describe, expect, it, vi } from 'vitest';
import { prefersReducedMotion, writeGradually, writingChunks } from './reveal-text';

describe('writingChunks', () => {
  it('breaks text into short readable steps', () => {
    expect(writingChunks('Hello there friend')).toEqual(['Hel', 'lo ', 'the', 're ', 'fri', 'end']);
  });

  it('splits a long unbroken run so Hebrew or a URL still appears gradually', () => {
    const chunks = writingChunks('א'.repeat(40));
    expect(chunks.join('')).toBe('א'.repeat(40));
    expect(chunks.every((chunk) => chunk.length <= 3)).toBe(true);
  });
});

describe('writeGradually', () => {
  it('writes the whole answer at once when motion should be reduced', async () => {
    const seen: string[] = [];
    const shown = await writeGradually('Hello world', (part) => seen.push(part), { reducedMotion: true });

    expect(shown).toBe('Hello world');
    expect(seen).toEqual(['Hello world']);
  });

  it('grows the text step by step', async () => {
    const seen: string[] = [];
    const wait = vi.fn(async () => undefined);

    const shown = await writeGradually('Hi there', (part) => seen.push(part), { wait });

    expect(shown).toBe('Hi there');
    expect(seen[0]).toBe('Hi ');
    expect(seen.at(-1)).toBe('Hi there');
    expect(wait).toHaveBeenCalled();
  });

  it('stops early when the person aborts', async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    let steps = 0;

    const shown = await writeGradually('one two three four five', (part) => {
      seen.push(part);
      steps += 1;
      if (steps === 2) {
        controller.abort();
      }
    }, { signal: controller.signal, wait: async () => undefined });

    expect(shown.length).toBeLessThan('one two three four five'.length);
    expect(seen.at(-1)).toBe(shown);
  });
});

describe('prefersReducedMotion', () => {
  it('reads the media query result', () => {
    expect(prefersReducedMotion({ matches: true })).toBe(true);
    expect(prefersReducedMotion({ matches: false })).toBe(false);
  });
});
