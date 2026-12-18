import { formatMessage, inline } from './message-format';

const texts = (parts: { text: string }[]) => parts.map((part) => part.text).join('');

describe('formatMessage', () => {
  it('keeps a plain sentence as one paragraph', () => {
    expect(formatMessage('Hello! How can I help?')).toEqual([
      { kind: 'paragraph', parts: [{ kind: 'text', text: 'Hello! How can I help?' }] },
    ]);
  });

  it('splits paragraphs on blank lines and keeps single line breaks inside one', () => {
    const blocks = formatMessage('First line\nsecond line\n\nNext paragraph');

    expect(blocks).toHaveLength(2);
    const [first] = blocks;
    expect(first.kind === 'paragraph' && texts(first.parts)).toBe('First line\nsecond line');
  });

  it('makes a bullet list from hyphen, asterisk, and dot lines', () => {
    const [list] = formatMessage('- Groceries: 312.25 ILS\n* Food\n• Travel');

    expect(list.kind).toBe('list');
    expect(list.kind === 'list' && list.ordered).toBe(false);
    expect(list.kind === 'list' && list.items.length).toBe(3);
  });

  it('makes a numbered list', () => {
    const [list] = formatMessage('1. Save more\n2) Track daily');

    expect(list.kind === 'list' && list.ordered).toBe(true);
    expect(list.kind === 'list' && list.items.map(texts)).toEqual(['Save more', 'Track daily']);
  });

  it('reads headings, whatever their level', () => {
    const blocks = formatMessage('# Plan\n### Tips');

    expect(blocks.map((block) => block.kind === 'heading' && block.level)).toEqual([2, 3]);
  });

  it('reads a table with a header row and a separator', () => {
    const [table] = formatMessage('| Category | Amount |\n| --- | ---: |\n| Food | 845.5 ILS |\n| Travel | 120 ILS |');

    expect(table.kind).toBe('table');
    if (table.kind === 'table') {
      expect(table.header.map(texts)).toEqual(['Category', 'Amount']);
      expect(table.rows).toHaveLength(2);
      expect(table.rows[0].map(texts)).toEqual(['Food', '845.5 ILS']);
    }
  });

  it('does not make a table out of one line with pipes', () => {
    expect(formatMessage('a | b | c')[0].kind).toBe('paragraph');
  });

  it('closes a list before the next paragraph', () => {
    const blocks = formatMessage('- one\n- two\nDone.');

    expect(blocks.map((block) => block.kind)).toEqual(['list', 'paragraph']);
  });

  it('gives back no blocks for empty text', () => {
    expect(formatMessage('  \n \n')).toEqual([]);
  });
});

describe('inline', () => {
  it('highlights amounts with a currency code, a symbol, or a percent', () => {
    const parts = inline('You spent 845.5 ILS (₪1,200 budget, $5, 12%) on food.');

    expect(parts.filter((part) => part.kind === 'amount').map((part) => part.text)).toEqual([
      '845.5 ILS',
      '₪1,200',
      '$5',
      '12%',
    ]);
    expect(texts(parts)).toBe('You spent 845.5 ILS (₪1,200 budget, $5, 12%) on food.');
  });

  it('highlights a Hebrew amount', () => {
    expect(inline('הוצאת 845.5 ש"ח על אוכל').filter((part) => part.kind === 'amount').map((part) => part.text)).toEqual(['845.5 ש"ח']);
  });

  it('shows **bold** words as bold, without the stars', () => {
    const parts = inline('This is **important** now');

    expect(parts).toEqual([
      { kind: 'text', text: 'This is ' },
      { kind: 'bold', text: 'important' },
      { kind: 'text', text: ' now' },
    ]);
  });

  it('does not highlight a plain number, a date, or a word', () => {
    expect(inline('On 2026-12-16 there were 14 expenses').every((part) => part.kind === 'text')).toBe(true);
  });

  it('leaves HTML as plain text, because nothing is ever rendered as markup', () => {
    const parts = inline('<img src=x onerror=alert(1)> 5 ILS');

    expect(parts[0]).toEqual({ kind: 'text', text: '<img src=x onerror=alert(1)> ' });
    expect(parts[1]).toEqual({ kind: 'amount', text: '5 ILS' });
  });
});
