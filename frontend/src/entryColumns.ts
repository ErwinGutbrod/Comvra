import type { Entry, Measure } from './api.ts';
import { formatDate, formatMoney, formatQuantity } from './format.ts';

type Column = {
  title: string;
  headerClass?: string;
  cellClass?: string;
  // Empty when the entry has no value.
  text: (entry: Entry) => string;
};

const costTitles = { unit: 'Costo', weight: 'Costo por kilo' };

// All the entries of a product have the same measure.
export const entryColumns = (measure: Measure): Column[] => [
  {
    title: 'Cantidad',
    headerClass: 'number',
    cellClass: 'number',
    text: ({ quantity }) => formatQuantity(quantity, measure),
  },
  {
    title: costTitles[measure],
    headerClass: 'number',
    cellClass: 'number',
    text: ({ cost }) => formatMoney(cost),
  },
  {
    title: 'Vencimiento',
    cellClass: 'date',
    text: ({ expiryDate }) => (expiryDate ? formatDate(expiryDate) : ''),
  },
  {
    title: 'Número de serie',
    headerClass: 'text',
    text: ({ serialNumber }) => serialNumber ?? '',
  },
  { title: 'Ubicación', headerClass: 'text', text: ({ location }) => location ?? '' },
];

// Tells the buttons of one entry from those of another, for screen readers.
export function describeEntry(entry: Entry) {
  return entryColumns(entry.measure)
    .map(({ title, text }) => ({ title: title.toLowerCase(), value: text(entry) }))
    .filter(({ value }) => value)
    .map(({ title, value }) => `${title} ${value}`)
    .join(', ');
}
