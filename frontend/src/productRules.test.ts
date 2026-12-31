import { describe, expect, it } from 'vitest';
import { formatAmountToEdit } from './format.ts';
import { checkProduct, trimText } from './productRules.ts';

const valid = { sku: 'AB-1', name: 'Drill', description: '', measure: 'unit', price: '' };
const check = (values: Partial<typeof valid>) => checkProduct({ ...valid, ...values });
const errorsOf = (values: Partial<typeof valid>) => check(values).errors;

const wrongPrice =
  'Escribí el precio sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.';

const tooLong = {
  sku: 'El código puede tener hasta 50 caracteres.',
  name: 'El nombre puede tener hasta 200 caracteres.',
  description: 'La descripción puede tener hasta 1.000 caracteres.',
};
const characters = {
  sku: 'El código tiene más de un renglón o símbolos que no se pueden usar.',
  name: 'El nombre tiene más de un renglón o símbolos que no se pueden usar.',
  description: 'La descripción tiene símbolos que no se pueden usar.',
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
  it('returns the trimmed values, and null for a blank description or price', () => {
    expect(
      check({ sku: ' aB-1 ', name: '\tBig  drill\n', description: ' \n ', price: ' ' }),
    ).toEqual({
      values: { sku: 'aB-1', name: 'Big  drill', description: null, measure: 'unit', price: null },
      errors: {},
    });
  });

  it.each(['unit', 'weight'])(
    'returns the measure "%s", with the same rules for the price',
    (measure) => {
      expect(check({ measure, price: '12,5' })).toMatchObject({
        values: { measure, price: 12.5 },
        errors: {},
      });
      expect(errorsOf({ measure, price: '1.250' })).toEqual({ price: wrongPrice });
    },
  );

  it('returns every error at once', () => {
    expect(errorsOf({ sku: '', name: ' ', description: 'a'.repeat(1001), price: 'abc' })).toEqual({
      sku: 'Escribí un código.',
      name: 'Escribí un nombre.',
      description: tooLong.description,
      price: wrongPrice,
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

  it.each([
    ['', null],
    [' \t', null],
    ['0', 0],
    ['1250', 1250],
    ['1250,5', 1250.5],
    ['1250,50', 1250.5],
    ['1250.50', 1250.5],
    [' 0,01 ', 0.01],
    ['9999999999,99', 9999999999.99],
  ])('accepts the price "%s"', (price, expected) => {
    expect(check({ price })).toMatchObject({ values: { price: expected }, errors: {} });
  });

  it.each([
    ['-1', 'El precio no puede ser menor que 0.'],
    ['-0,01', 'El precio no puede ser menor que 0.'],
    ['10000000000', 'El precio no puede ser mayor que 9.999.999.999,99 pesos.'],
    ...['1.250', '1,250', '1.250,00', '$ 1250', '12,555', 'abc', '12,', ',50', '1e3', '-'].map(
      (text) => [text, wrongPrice],
    ),
  ])('rejects the price "%s"', (price, error) => {
    expect(errorsOf({ price })).toEqual({ price: error });
  });

  it('reads back every price to edit', () => {
    for (const price of [0, 0.01, 0.1, 12.5, 1234.5, 9999999999.99]) {
      expect(check({ price: formatAmountToEdit(price) })).toMatchObject({
        values: { price },
        errors: {},
      });
    }
  });
});
