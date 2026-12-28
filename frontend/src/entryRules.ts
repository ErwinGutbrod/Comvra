import type { EntryErrors, EntryValues } from './api.ts';
import { notInOneLine, trimText } from './productRules.ts';

// What the user typed.
export type EntryTexts = Record<keyof EntryValues, string>;

// The API has the same limits and texts, in EntryRequest.cs. The rules about how a number is
// written are only here.
const maxQuantity = 2147483647;
const maxAmount = 9999999999.99;
const maxLength = 100;

export const quantityWithSerialText = 'The quantity can only be 0 or 1 with a serial number.';

const negative = /^-\d/;

// `isDateIncomplete` is true when the browser has a date that it can't read. Its text is then "".
export function checkEntry(
  typed: EntryTexts,
  isDateIncomplete: boolean,
): { values: EntryValues; errors: EntryErrors } {
  const quantity = trimText(typed.quantity);
  const cost = trimText(typed.cost);
  const price = trimText(typed.price);
  const { expiryDate } = typed;
  const serialNumber = trimText(typed.serialNumber);
  const location = trimText(typed.location);

  const found: EntryErrors = {
    quantity: checkQuantity(quantity, serialNumber !== ''),
    cost: checkAmount('cost', cost),
    price: checkAmount('price', price),
    expiryDate: checkDate(expiryDate, isDateIncomplete),
    serialNumber: checkText('serial number', serialNumber),
    location: checkText('location', location),
  };
  return {
    values: {
      quantity: Number(quantity),
      cost: readAmount(cost),
      price: readAmount(price),
      expiryDate: expiryDate || null,
      serialNumber: serialNumber || null,
      location: location || null,
    },
    errors: Object.fromEntries(Object.entries(found).filter(([, error]) => error)),
  };
}

function checkQuantity(text: string, hasSerialNumber: boolean) {
  if (text === '') {
    return 'Enter a quantity.';
  }
  if (negative.test(text)) {
    return "The quantity can't be negative.";
  }
  if (!/^\d+$/.test(text)) {
    return 'Write the quantity as a whole number, without separators.';
  }
  if (Number(text) > maxQuantity) {
    return `The quantity can be at most ${maxQuantity}.`;
  }
  return hasSerialNumber && Number(text) > 1 ? quantityWithSerialText : undefined;
}

function checkAmount(name: 'cost' | 'price', text: string) {
  if (text === '') {
    return `Enter a ${name}.`;
  }
  if (negative.test(text)) {
    return `The ${name} can't be negative.`;
  }
  // `1.250` could be a thousand or three decimals, so it is never guessed.
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) {
    return `Write the ${name} with only digits, and a comma or a point before at most 2 decimals.`;
  }
  return readAmount(text) > maxAmount ? `The ${name} can be at most ${maxAmount}.` : undefined;
}

function checkDate(date: string, isIncomplete: boolean) {
  // A year typed as `27` is `0027`. Years can also have more than 4 digits.
  const isValid = date === '' || (/^\d{4}-/.test(date) && date >= '1900');
  return isIncomplete || !isValid
    ? 'Enter a complete date from the year 1900 on, or leave it empty.'
    : undefined;
}

function checkText(name: string, text: string) {
  if (text.length > maxLength) {
    return `The ${name} can have at most ${maxLength} characters.`;
  }
  return notInOneLine.test(text)
    ? `The ${name} has line breaks or other characters that can't be used.`
    : undefined;
}

function readAmount(text: string) {
  return Number(text.replace(',', '.'));
}
