import { beforeAll, describe, expect, it } from 'vitest';
import { createVisualOrder, hasHebrew } from './visual-order';

describe('createVisualOrder', () => {
  let toVisual: (line: string) => string;

  beforeAll(async () => {
    toVisual = await createVisualOrder();
  });

  it('leaves text without Hebrew unchanged', () => {
    expect(toVisual('Lunch at work, 12.50 (2)')).toBe('Lunch at work, 12.50 (2)');
    expect(toVisual('')).toBe('');
  });

  it('reverses one Hebrew word', () => {
    expect(toVisual('שלום')).toBe('םולש');
  });

  it('puts Hebrew words in right-to-left order', () => {
    expect(toVisual('אבג דהו')).toBe('והד גבא');
  });

  it('keeps numbers and Latin words left to right inside Hebrew', () => {
    expect(toVisual('סופר 120')).toBe('120 רפוס');
    expect(toVisual('סופר IKEA')).toBe('IKEA רפוס');
  });

  it('keeps a Latin start left to right', () => {
    expect(toVisual('Sonol תחנה')).toBe('Sonol הנחת');
  });

  it('mirrors brackets around Hebrew', () => {
    expect(toVisual('(קפה)')).toBe('(הפק)');
  });
});

describe('hasHebrew', () => {
  it('detects Hebrew letters', () => {
    expect(hasHebrew('abc')).toBe(false);
    expect(hasHebrew('abc א')).toBe(true);
  });
});
