import type { FieldErrors, ProductValues } from './api.ts';

// What the user typed.
export type ProductTexts = Record<keyof ProductValues, string>;

// The API has the same rules and texts, in ProductRequest.cs.
const maxLengths = { sku: 50, name: 200, description: 1000 };

const texts = {
  sku: {
    empty: 'Enter a SKU.',
    tooLong: 'The SKU can have at most 50 characters.',
    characters: "The SKU has line breaks or other characters that can't be used.",
  },
  name: {
    empty: 'Enter a name.',
    tooLong: 'The name can have at most 200 characters.',
    characters: "The name has line breaks or other characters that can't be used.",
  },
  description: {
    empty: undefined,
    tooLong: 'The description can have at most 1,000 characters.',
    characters: "The description has characters that can't be used.",
  },
};

// Control characters, line breaks and half of an emoji.
export const notInOneLine = /[\p{Cc}\u2028\u2029\p{Surrogate}]/u;
// The same, except tabs and line breaks.
const notInDescription = /[^\P{Cc}\t\n\r]|\p{Surrogate}/u;

// Not `trim()`, which differs from the API for U+0085 and U+FEFF.
export function trimText(text: string) {
  return text.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, '');
}

export function checkProduct(typed: ProductTexts): { values: ProductValues; errors: FieldErrors } {
  const sku = trimText(typed.sku);
  const name = trimText(typed.name);
  const description = trimText(typed.description);
  const errors: FieldErrors = {};

  function check(field: keyof ProductValues, text: string, forbidden: RegExp) {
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
  return { values: { sku, name, description: description || null }, errors };
}
