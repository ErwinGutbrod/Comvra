// Always as in Argentina, whatever the language or the time zone of the browser.
const wholeNumber = new Intl.NumberFormat('es-AR');
const amount = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatWholeNumber(value: number) {
  return wholeNumber.format(value);
}

// With a space that doesn't break the line, so that "$" and the number stay together.
export function formatMoney(value: number) {
  return `$\u00A0${amount.format(value)}`;
}

// Takes YYYY-MM-DD. Without `Date`, so that no time zone can change the day.
export function formatDate(value: string) {
  return value.split('-').reverse().join('/');
}

// For a text field: only digits, a comma and 2 decimals, which the form accepts.
export function formatAmountToEdit(value: number) {
  return value.toFixed(2).replace('.', ',');
}

// Reads day, month and year, such as 31/12/2026, 5-1-2027 or 05012027. Returns YYYY-MM-DD, or
// undefined if it isn't a date from 1900 to 9999, the years that the API accepts.
export function parseDate(text: string) {
  const parts =
    /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(text) ?? /^(\d{2})()(\d{2})(\d{4})$/.exec(text);
  if (!parts) {
    return undefined;
  }
  const [, day, , month, year] = parts;
  const date = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  // `Date` turns 31 February into 3 March, so the date must come back the same.
  const read = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return year >= '1900' && read.toISOString().startsWith(date) ? date : undefined;
}
