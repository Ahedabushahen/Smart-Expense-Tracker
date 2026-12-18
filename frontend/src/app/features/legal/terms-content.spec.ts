import { termsSections, termsVersion } from './terms-content';

describe('terms content', () => {
  it('has a date-shaped version so a new version is easy to recognise', () => {
    expect(termsVersion).toMatch(/^\d{4}-\d{2}-\d{2}(-\d+)?$/);
  });

  it('has unique section ids and text in every section', () => {
    const ids = termsSections.map((section) => section.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const section of termsSections) {
      expect(section.title.length).toBeGreaterThan(0);
      expect(section.paragraphs.length).toBeGreaterThan(0);
    }
  });

  it('covers the topics a user must be told about', () => {
    const ids = termsSections.map((section) => section.id);

    expect(ids).toEqual(
      expect.arrayContaining(['your-data', 'receipts-ai', 'chat-assistant', 'liability', 'ending', 'changes']),
    );
  });
});
