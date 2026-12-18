import { ParameterSchema, ToolArgumentError, parseArguments } from './tool-arguments';

const schema: ParameterSchema = {
  type: 'object',
  properties: {
    category: { type: 'string', description: 'c', maxLength: 10 },
    kind: { type: 'string', description: 'k', enum: ['excel', 'pdf'] },
    year: { type: 'integer', description: 'y', minimum: 2000, maximum: 2100 },
    ratio: { type: 'number', description: 'r' },
  },
  required: ['year'],
};

describe('parseArguments', () => {
  it('accepts valid arguments and skips missing optional ones', () => {
    expect(parseArguments({ year: 2026, category: 'Food' }, schema)).toEqual({ year: 2026, category: 'Food' });
  });

  it('treats no arguments as an empty object', () => {
    expect(parseArguments(undefined, { type: 'object', properties: {} })).toEqual({});
  });

  it('requires the required arguments', () => {
    expect(() => parseArguments({}, schema)).toThrow('"year" is required');
    expect(() => parseArguments({ year: null }, schema)).toThrow('"year" is required');
  });

  it('rejects unknown fields, including anything that looks like a user id', () => {
    expect(() => parseArguments({ year: 2026, userId: 'someone-else' }, schema)).toThrow('Unknown argument "userId"');
    expect(() => parseArguments({ year: 2026, uid: 'x' }, schema)).toThrow(ToolArgumentError);
    expect(() => parseArguments({ year: 2026, __proto__x: 1 }, schema)).toThrow(ToolArgumentError);
  });

  it('rejects wrong types', () => {
    expect(() => parseArguments({ year: '2026' }, schema)).toThrow('must be a number');
    expect(() => parseArguments({ year: 2026, category: 5 }, schema)).toThrow('must be text');
    expect(() => parseArguments({ year: 2026.5 }, schema)).toThrow('whole number');
    expect(() => parseArguments({ year: Number.NaN }, schema)).toThrow('must be a number');
    expect(() => parseArguments('2026', schema)).toThrow('must be an object');
    expect(() => parseArguments([1], schema)).toThrow('must be an object');
  });

  it('rejects values out of range, over-long text, and values outside an enum', () => {
    expect(() => parseArguments({ year: 1999 }, schema)).toThrow('between 2000 and 2100');
    expect(() => parseArguments({ year: 2026, category: 'x'.repeat(11) }, schema)).toThrow('too long');
    expect(() => parseArguments({ year: 2026, kind: 'word' }, schema)).toThrow('one of: excel, pdf');
    expect(() => parseArguments({ year: 9e99 }, schema)).toThrow('between');
  });

  it('limits text to 200 characters unless the schema says otherwise', () => {
    const loose: ParameterSchema = { type: 'object', properties: { q: { type: 'string', description: 'q' } } };

    expect(() => parseArguments({ q: 'x'.repeat(201) }, loose)).toThrow('too long');
    expect(parseArguments({ q: 'x'.repeat(200) }, loose)['q']).toHaveLength(200);
  });
});
