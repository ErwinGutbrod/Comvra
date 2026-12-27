import { describe, expect, it } from 'vitest';
import { checkProduct, trimText } from './productRules.ts';

const valid = { sku: 'AB-1', name: 'Drill', description: '' };
const errorsOf = (values: Partial<typeof valid>) => checkProduct({ ...valid, ...values }).errors;

const tooLong = {
  sku: 'The SKU can have at most 50 characters.',
  name: 'The name can have at most 200 characters.',
  description: 'The description can have at most 1,000 characters.',
};
const characters = {
  sku: "The SKU has line breaks or other characters that can't be used.",
  name: "The name has line breaks or other characters that can't be used.",
  description: "The description has characters that can't be used.",
};
const maximums = [
  ['sku', 50],
  ['name', 200],
  ['description', 1000],
] as const;

describe('trimText', () => {
  it.each([' ', '\t', '\n', '\r\n', '\u00a0', '\u0085', '\u2028', '\u3000'])(
    'removes %j at both ends, not inside',
    (space) => {
      expect(trimText(`${space}${space}a${space}B${space}`)).toBe(`a${space}B`);
      expect(trimText(space)).toBe('');
    },
  );

  it('keeps U+FEFF, like the API', () => {
    expect(trimText('\ufeffa\ufeff')).toBe('\ufeffa\ufeff');
  });
});

describe('checkProduct', () => {
  it('returns the trimmed values, and null for a blank description', () => {
    expect(checkProduct({ sku: ' aB-1 ', name: '\tBig  drill\n', description: ' \n ' })).toEqual({
      values: { sku: 'aB-1', name: 'Big  drill', description: null },
      errors: {},
    });
  });

  it('returns every error at once', () => {
    expect(checkProduct({ sku: '', name: ' ', description: 'a'.repeat(1001) }).errors).toEqual({
      sku: 'Enter a SKU.',
      name: 'Enter a name.',
      description: tooLong.description,
    });
  });

  it.each(maximums)('counts the characters of %s after trimming, up to %i', (field, maximum) => {
    expect(errorsOf({ [field]: `  ${'a'.repeat(maximum)}  ` })).toEqual({});
    expect(errorsOf({ [field]: 'a'.repeat(maximum + 1) })).toEqual({ [field]: tooLong[field] });
    expect(errorsOf({ [field]: '😀'.repeat(maximum / 2) })).toEqual({});
    expect(errorsOf({ [field]: `${'😀'.repeat(maximum / 2)}a` })).toEqual({
      [field]: tooLong[field],
    });
  });

  it.each(['\0', '\u001b', '\u007f', '\u0085', '\ud83d', '\ude00'])(
    'rejects %j in every field',
    (character) => {
      const text = `a${character}b`;
      expect(errorsOf({ sku: text, name: text, description: text })).toEqual(characters);
    },
  );

  it.each(['\t', '\n', '\r', '\u2028', '\u2029'])(
    'accepts %j only in the description',
    (character) => {
      const text = `a${character}b`;
      expect(errorsOf({ sku: text, name: text, description: text })).toEqual({
        sku: characters.sku,
        name: characters.name,
      });
    },
  );
});
