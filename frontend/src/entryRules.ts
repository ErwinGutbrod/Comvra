import type { entryFields, EntryErrors, EntryValues, Measure } from './api.ts';
import { parseDate } from './format.ts';
import { checkAmount, negative, notInOneLine, readAmount, trimText } from './productRules.ts';

// What the user typed.
export type EntryTexts = Record<(typeof entryFields)[number], string>;

// The API has the same limits and texts, in EntryRequest.cs. The rules about how a number is
// written are only in the web app.
const maxQuantity = 2147483647;
const maxWeight = 999999.999;
const maxLength = 100;

export const quantityWithSerialText = 'Si hay número de serie, la cantidad solo puede ser 0 o 1.';

const wrongDateText =
  'Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026.';

export function checkEntry(
  typed: EntryTexts,
  measure: Measure,
): { values: EntryValues; errors: EntryErrors } {
  const quantity = trimText(typed.quantity);
  const cost = trimText(typed.cost);
  const dateText = trimText(typed.expiryDate);
  // Undefined when it isn't a date.
  const expiryDate = dateText === '' ? null : parseDate(dateText);
  const serialNumber = trimText(typed.serialNumber);
  const location = trimText(typed.location);

  const found: EntryErrors = {
    quantity: checkQuantity(quantity, measure, serialNumber !== ''),
    cost: cost === '' ? 'Escribí un costo.' : checkAmount('costo', cost),
    expiryDate: expiryDate === undefined ? wrongDateText : undefined,
    serialNumber: checkText('El número de serie', serialNumber),
    location: checkText('La ubicación', location),
  };
  return {
    values: {
      measure,
      quantity: readAmount(quantity),
      cost: readAmount(cost),
      expiryDate: expiryDate ?? null,
      serialNumber: serialNumber || null,
      location: location || null,
    },
    errors: Object.fromEntries(Object.entries(found).filter(([, error]) => error)),
  };
}

function checkQuantity(text: string, measure: Measure, hasSerialNumber: boolean) {
  if (text === '') {
    return 'Escribí una cantidad.';
  }
  if (negative.test(text)) {
    return 'La cantidad no puede ser menor que 0.';
  }
  if (measure === 'weight') {
    return checkWeight(text);
  }
  if (!/^\d+$/.test(text)) {
    return 'Escribí la cantidad con un número entero, sin puntos ni comas. Por ejemplo: 1250.';
  }
  if (Number(text) > maxQuantity) {
    return 'La cantidad no puede ser mayor que 2.147.483.647.';
  }
  return hasSerialNumber && Number(text) > 1 ? quantityWithSerialText : undefined;
}

function checkWeight(text: string) {
  // `1.250` could be 1,250 or 1250 kilos, so it is never guessed. `0.350` can't be a thousand.
  if (!/^(\d+(,\d{1,3})?|\d+\.\d{1,2}|0\.\d{3})$/.test(text)) {
    return 'Escribí los kilos con coma, sin puntos de miles y con 3 decimales como máximo. Por ejemplo: 1,250 es un kilo y 250 gramos.';
  }
  // Any serial number: it can identify one piece, such as a ham.
  return readAmount(text) > maxWeight
    ? 'La cantidad no puede ser mayor que 999.999,999 kilos.'
    : undefined;
}

// `subject` has its article, such as "La ubicación".
function checkText(subject: string, text: string) {
  if (text.length > maxLength) {
    return `${subject} puede tener hasta 100 caracteres.`;
  }
  return notInOneLine.test(text)
    ? `${subject} tiene más de un renglón o símbolos que no se pueden usar.`
    : undefined;
}
