import type { EntryErrors, EntryValues } from './api.ts';
import { parseDate } from './format.ts';
import { checkAmount, negative, notInOneLine, readAmount, trimText } from './productRules.ts';

// What the user typed.
export type EntryTexts = Record<keyof EntryValues, string>;

// The API has the same limits and texts, in EntryRequest.cs. The rules about how a number is
// written are only in the web app.
const maxQuantity = 2147483647;
const maxLength = 100;

export const quantityWithSerialText = 'Si hay número de serie, la cantidad solo puede ser 0 o 1.';

const wrongDateText =
  'Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026.';

export function checkEntry(typed: EntryTexts): { values: EntryValues; errors: EntryErrors } {
  const quantity = trimText(typed.quantity);
  const cost = trimText(typed.cost);
  const dateText = trimText(typed.expiryDate);
  // Undefined when it isn't a date.
  const expiryDate = dateText === '' ? null : parseDate(dateText);
  const serialNumber = trimText(typed.serialNumber);
  const location = trimText(typed.location);

  const found: EntryErrors = {
    quantity: checkQuantity(quantity, serialNumber !== ''),
    cost: cost === '' ? 'Escribí un costo.' : checkAmount('costo', cost),
    expiryDate: expiryDate === undefined ? wrongDateText : undefined,
    serialNumber: checkText('El número de serie', serialNumber),
    location: checkText('La ubicación', location),
  };
  return {
    values: {
      quantity: Number(quantity),
      cost: readAmount(cost),
      expiryDate: expiryDate ?? null,
      serialNumber: serialNumber || null,
      location: location || null,
    },
    errors: Object.fromEntries(Object.entries(found).filter(([, error]) => error)),
  };
}

function checkQuantity(text: string, hasSerialNumber: boolean) {
  if (text === '') {
    return 'Escribí una cantidad.';
  }
  if (negative.test(text)) {
    return 'La cantidad no puede ser menor que 0.';
  }
  if (!/^\d+$/.test(text)) {
    return 'Escribí la cantidad con un número entero, sin puntos ni comas. Por ejemplo: 1250.';
  }
  if (Number(text) > maxQuantity) {
    return 'La cantidad no puede ser mayor que 2.147.483.647.';
  }
  return hasSerialNumber && Number(text) > 1 ? quantityWithSerialText : undefined;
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
