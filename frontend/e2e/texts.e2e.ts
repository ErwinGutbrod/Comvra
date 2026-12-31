import type { APIRequestContext } from '@playwright/test';
import type { EntryValues, ProductValues } from '../src/api.ts';
import { checkEntry } from '../src/entryRules.ts';
import { formatDate } from '../src/format.ts';
import { checkProduct } from '../src/productRules.ts';
import { addDrill, button, confirmDelete, expect, message, test } from './test.ts';

// The web app and the API have the same rules in their own code. Each wrong value here goes to both,
// and both must answer the same text.

type Case<Values> = { [Field in keyof Values]: [Field, Values[Field] | null] }[keyof Values];

const product = { sku: 'YE-1', name: 'Yerba', description: null, measure: 'unit', price: null };
const wrongProducts: Case<ProductValues>[] = [
  ['sku', ''],
  ['sku', 'a'.repeat(51)],
  ['sku', 'a\nb'],
  ['name', ''],
  ['name', 'a'.repeat(201)],
  ['name', 'a\nb'],
  ['description', 'a'.repeat(1001)],
  ['description', 'a\u0001b'],
  ['price', -1],
  ['price', 10_000_000_000],
];

const entry = {
  measure: 'unit',
  quantity: 5,
  cost: 1,
  expiryDate: null,
  serialNumber: null,
  location: null,
};
const wrongEntries: Case<EntryValues>[] = [
  ['quantity', null],
  ['quantity', -1],
  // Too many for a serial number.
  ['quantity', 2],
  ['cost', null],
  ['cost', -1],
  ['cost', 10_000_000_000],
  ['expiryDate', '1899-12-31'],
  ['serialNumber', 'a'.repeat(101)],
  ['serialNumber', 'a\nb'],
  ['location', 'a'.repeat(101)],
  ['location', 'a\nb'],
];

async function errorsOf(request: APIRequestContext, address: string, data: object) {
  const response = await request.post(address, { data });
  expect(response.status()).toBe(400);
  return ((await response.json()) as { errors: unknown }).errors;
}

// As the user writes it in the form.
const typed = (value: string | number | null) => (value === null ? '' : String(value));

test('the API and the web app say the same about each wrong value', async ({ request }) => {
  const texts = new Set<string>();

  for (const [field, value] of wrongProducts) {
    const values: Record<keyof ProductValues, string | number | null> = {
      ...product,
      [field]: value,
    };
    const { errors } = checkProduct({
      sku: typed(values.sku),
      name: typed(values.name),
      description: typed(values.description),
      measure: typed(values.measure),
      price: typed(values.price),
    });
    const text = errors[field]!;
    expect(errors).toEqual({ [field]: expect.any(String) });
    expect(await errorsOf(request, '/api/products', values)).toEqual({ [field]: [text] });
    texts.add(text);
  }

  const id = await addDrill(request);
  for (const [field, value] of wrongEntries) {
    const serialNumber = field === 'quantity' && value === 2 ? 'SN-1' : null;
    // With a serial number, more than 1 would be another error.
    const quantity = field === 'serialNumber' ? 1 : entry.quantity;
    const values: Record<keyof EntryValues, string | number | null> = {
      ...entry,
      quantity,
      serialNumber,
      [field]: value,
    };
    const { errors } = checkEntry(
      {
        quantity: typed(values.quantity),
        cost: typed(values.cost),
        expiryDate: values.expiryDate ? formatDate(String(values.expiryDate)) : '',
        serialNumber: typed(values.serialNumber),
        location: typed(values.location),
      },
      'unit',
    );
    const text = errors[field]!;
    expect(errors).toEqual({ [field]: expect.any(String) });
    expect(await errorsOf(request, `/api/products/${id}/entries`, values)).toEqual({
      [field]: [text],
    });
    texts.add(text);
  }

  // The texts marked "Both" in the specification of CVRA-34, 78 apart, without the empty price,
  // which CVRA-35 removed.
  expect(texts.size).toBe(21);
});

test("the API and the web app say the same when a product can't be deleted", async ({
  page,
  request,
}) => {
  const id = await addDrill(request, { withEntry: true });
  const response = await request.delete(`/api/products/${id}`);
  expect(response.status()).toBe(409);
  const { errors } = (await response.json()) as { errors: { entries: [string] } };

  await page.goto('/');
  await button(page, 'Drill').click();
  await button(page, 'Borrar “Drill”').click();
  await confirmDelete(page, '¿Querés borrar “Drill”?');
  await expect(message(page, errors.entries[0])).toBeVisible();
});
