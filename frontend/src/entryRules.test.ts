import { describe, expect, it } from 'vitest';
import { checkEntry } from './entryRules.ts';

const valid = {
  quantity: '5',
  cost: '12.50',
  price: '20',
  expiryDate: '',
  serialNumber: '',
  location: '',
};
const check = (values: Partial<typeof valid>, isDateIncomplete = false) =>
  checkEntry({ ...valid, ...values }, isDateIncomplete);
const errorsOf = (values: Partial<typeof valid>) => check(values).errors;

const wrongQuantity = 'Write the quantity as a whole number, without separators.';
const wrongAmount = (name: string) =>
  `Write the ${name} with only digits, and a comma or a point before at most 2 decimals.`;
const wrongDate = 'Enter a complete date from the year 1900 on, or leave it empty.';
const withSerial = 'The quantity can only be 0 or 1 with a serial number.';

describe('checkEntry', () => {
  it('returns the trimmed values, and null for empty or blank optional ones', () => {
    const typed = { quantity: ' 1 ', cost: '\t12,50', price: '20 ', expiryDate: '2026-12-31' };
    expect(check({ ...typed, serialNumber: ' SN-1 ', location: ' Shelf  A\n' })).toEqual({
      values: {
        quantity: 1,
        cost: 12.5,
        price: 20,
        expiryDate: '2026-12-31',
        serialNumber: 'SN-1',
        location: 'Shelf  A',
      },
      errors: {},
    });
    expect(check({ serialNumber: ' ', location: '' }).values).toMatchObject({
      expiryDate: null,
      serialNumber: null,
      location: null,
    });
  });

  it('returns every error at once', () => {
    const typed = {
      quantity: '-1',
      cost: '',
      price: 'abc',
      expiryDate: '',
      serialNumber: 'a'.repeat(101),
      location: 'a\nb',
    };
    expect(checkEntry(typed, true).errors).toEqual({
      quantity: "The quantity can't be negative.",
      cost: 'Enter a cost.',
      price: wrongAmount('price'),
      expiryDate: wrongDate,
      serialNumber: 'The serial number can have at most 100 characters.',
      location: "The location has line breaks or other characters that can't be used.",
    });
  });

  it.each([
    ['0', 0],
    ['007', 7],
    ['2147483647', 2147483647],
  ])('accepts the quantity %s', (quantity, expected) => {
    expect(check({ quantity })).toMatchObject({ values: { quantity: expected }, errors: {} });
  });

  it.each([
    ['', 'Enter a quantity.'],
    [' ', 'Enter a quantity.'],
    ['-1', "The quantity can't be negative."],
    ['-1.5', "The quantity can't be negative."],
    ['-', wrongQuantity],
    ['+1', wrongQuantity],
    ['1.000', wrongQuantity],
    ['1,000', wrongQuantity],
    ['2,5', wrongQuantity],
    ['1 000', wrongQuantity],
    ['1e3', wrongQuantity],
    ['٣', wrongQuantity],
    ['2147483648', 'The quantity can be at most 2147483647.'],
    ['9'.repeat(400), 'The quantity can be at most 2147483647.'],
  ])('rejects the quantity "%s"', (quantity, error) => {
    expect(errorsOf({ quantity })).toEqual({ quantity: error });
  });

  it.each([
    ['12,50', 12.5],
    ['12.50', 12.5],
    ['12,5', 12.5],
    ['12', 12],
    ['1250,50', 1250.5],
    ['1250.50', 1250.5],
    ['0', 0],
    ['0,01', 0.01],
    ['9999999999.99', 9999999999.99],
    ['9999999999,99', 9999999999.99],
  ])('accepts the amount %s', (text, expected) => {
    expect(check({ cost: text, price: text })).toMatchObject({
      values: { cost: expected, price: expected },
      errors: {},
    });
  });

  it.each<[string, (name: string) => string]>([
    ['', (name) => `Enter a ${name}.`],
    ['-1', (name) => `The ${name} can't be negative.`],
    ['-0,01', (name) => `The ${name} can't be negative.`],
    ['10000000000', (name) => `The ${name} can be at most 9999999999.99.`],
    ...[
      '1.250',
      '1,250',
      '12,505',
      '1.250,50',
      '1,250.50',
      '1 250',
      '12,',
      ',50',
      '1e3',
      '$12',
      'abc',
      '-',
    ].map((text) => [text, wrongAmount] satisfies [string, typeof wrongAmount]),
  ])('rejects the amount "%s"', (text, error) => {
    expect(errorsOf({ cost: text, price: text })).toEqual({
      cost: error('cost'),
      price: error('price'),
    });
  });

  it('allows only 0 or 1 with a serial number, unless it is blank', () => {
    expect(errorsOf({ quantity: '2', serialNumber: 'SN-1' })).toEqual({ quantity: withSerial });
    expect(errorsOf({ quantity: '1', serialNumber: 'SN-1' })).toEqual({});
    expect(errorsOf({ quantity: '0', serialNumber: 'SN-1' })).toEqual({});
    expect(errorsOf({ quantity: '2', serialNumber: ' ' })).toEqual({});
  });

  it('accepts dates from 1900 to 9999, also in the past', () => {
    for (const expiryDate of ['1900-01-01', '2020-02-29', '9999-12-31']) {
      expect(check({ expiryDate })).toMatchObject({ values: { expiryDate }, errors: {} });
    }
  });

  it.each(['1899-12-31', '0027-12-31', '10000-01-01', '275760-09-13'])(
    'rejects the date %s',
    (expiryDate) => {
      expect(errorsOf({ expiryDate })).toEqual({ expiryDate: wrongDate });
    },
  );

  it('rejects a date that the browser can not read', () => {
    expect(check({ expiryDate: '' }, true).errors).toEqual({ expiryDate: wrongDate });
  });

  it.each([
    ['serialNumber', 'serial number'],
    ['location', 'location'],
  ])('counts the characters of %s after trimming, up to 100', (field, name) => {
    const text = 'a'.repeat(100);
    expect(errorsOf({ quantity: '1', [field]: `  ${text}  ` })).toEqual({});
    expect(errorsOf({ quantity: '1', [field]: `${text}a` })).toEqual({
      [field]: `The ${name} can have at most 100 characters.`,
    });
  });

  it.each(['\0', '\t', '\n', '\u0085', '\u2028', '\ud83d'])(
    'rejects %j in the texts',
    (character) => {
      const text = `a${character}b`;
      expect(errorsOf({ quantity: '1', serialNumber: text, location: text })).toEqual({
        serialNumber: "The serial number has line breaks or other characters that can't be used.",
        location: "The location has line breaks or other characters that can't be used.",
      });
    },
  );
});
