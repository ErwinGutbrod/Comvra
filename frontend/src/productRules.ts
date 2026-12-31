import type { FieldErrors, Measure, ProductValues } from './api.ts';

// What the user typed.
export type ProductTexts = Record<keyof ProductValues, string>;

// The API has the same rules and texts, in ProductRequest.cs. The rules about how a number is
// written are only here.
const maxLengths = { sku: 50, name: 200, description: 1000 };
const maxAmount = 9999999999.99;

const texts = {
  sku: {
    empty: 'Escribí un código.',
    tooLong: 'El código puede tener hasta 50 caracteres.',
    characters: 'El código tiene más de un renglón o símbolos que no se pueden usar.',
  },
  name: {
    empty: 'Escribí un nombre.',
    tooLong: 'El nombre puede tener hasta 200 caracteres.',
    characters: 'El nombre tiene más de un renglón o símbolos que no se pueden usar.',
  },
  description: {
    empty: undefined,
    tooLong: 'La descripción puede tener hasta 1.000 caracteres.',
    characters: 'La descripción tiene símbolos que no se pueden usar.',
  },
};

// Control characters, line breaks and half of an emoji.
export const notInOneLine = /[\p{Cc}\u2028\u2029\p{Surrogate}]/u;
// The same, except tabs and line breaks.
const notInDescription = /[^\P{Cc}\t\n\r]|\p{Surrogate}/u;

export const negative = /^-\d/;

// Not `trim()`, which differs from the API for U+0085 and U+FEFF.
export function trimText(text: string) {
  return text.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '');
}

// Of an amount that isn't empty.
export function checkAmount(name: 'costo' | 'precio', text: string) {
  if (negative.test(text)) {
    return `El ${name} no puede ser menor que 0.`;
  }
  // `1.250` could be a thousand or three decimals, so it is never guessed.
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) {
    return `Escribí el ${name} sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.`;
  }
  return readAmount(text) > maxAmount
    ? `El ${name} no puede ser mayor que 9.999.999.999,99 pesos.`
    : undefined;
}

export function readAmount(text: string) {
  return Number(text.replace(',', '.'));
}

export function checkProduct(typed: ProductTexts): { values: ProductValues; errors: FieldErrors } {
  const sku = trimText(typed.sku);
  const name = trimText(typed.name);
  const description = trimText(typed.description);
  const price = trimText(typed.price);
  const errors: FieldErrors = {};

  function check(field: keyof typeof maxLengths, text: string, forbidden: RegExp) {
    const error =
      text === ''
        ? texts[field].empty
        : text.length > maxLengths[field]
          ? texts[field].tooLong
          : forbidden.test(text)
            ? texts[field].characters
            : undefined;
    if (error) {
      errors[field] = error;
    }
  }

  check('sku', sku, notInOneLine);
  check('name', name, notInOneLine);
  check('description', description, notInDescription);
  const priceError = price === '' ? undefined : checkAmount('precio', price);
  if (priceError) {
    errors.price = priceError;
  }
  return {
    values: {
      sku,
      name,
      description: description || null,
      // Only the options of the form.
      measure: typed.measure as Measure,
      // Without a price, never 0.
      price: price === '' ? null : readAmount(price),
    },
    errors,
  };
}
