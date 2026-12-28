import type { Entry } from './api.ts';
import { formatDate, formatMoney, formatWholeNumber } from './format.ts';

type Column = {
  title: string;
  headerClass?: string;
  cellClass?: string;
  // Empty when the entry has no value.
  text: (entry: Entry) => string;
};

export const entryColumns: Column[] = [
  {
    title: 'Quantity',
    headerClass: 'number',
    cellClass: 'number',
    text: ({ quantity }) => formatWholeNumber(quantity),
  },
  {
    title: 'Cost',
    headerClass: 'number',
    cellClass: 'number',
    text: ({ cost }) => formatMoney(cost),
  },
  {
    title: 'Price',
    headerClass: 'number',
    cellClass: 'number',
    text: ({ price }) => formatMoney(price),
  },
  {
    title: 'Expiry date',
    cellClass: 'date',
    text: ({ expiryDate }) => (expiryDate ? formatDate(expiryDate) : ''),
  },
  {
    title: 'Serial number',
    headerClass: 'text',
    text: ({ serialNumber }) => serialNumber ?? '',
  },
  { title: 'Location', headerClass: 'text', text: ({ location }) => location ?? '' },
];

// Tells the buttons of one entry from those of another, for screen readers.
export function describeEntry(entry: Entry) {
  return entryColumns
    .map(({ title, text }) => ({ title: title.toLowerCase(), value: text(entry) }))
    .filter(({ value }) => value)
    .map(({ title, value }) => `${title} ${value}`)
    .join(', ');
}
