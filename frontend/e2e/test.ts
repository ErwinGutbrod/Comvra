import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import type { Measure } from '../src/api.ts';
import { compose } from './globalSetup.ts';
import { sendTexts } from './sendTexts.ts';

export { expect };

const api = {
  stop() {
    compose('rm', '--stop', '--force', 'api');
  },
  /** Creates the container again, with another address, as after an update. */
  start() {
    // Takes the old address, so that the new container gets another one.
    compose('run', '--detach', '--no-deps', '--entrypoint=sleep', 'api', '300');
    compose('up', '--detach', '--no-deps', '--wait', 'api');
  },
};

// Words of the old texts in English, and two that the app doesn't use in Spanish. Without "no", "a"
// and "total", which are also Spanish. The data of the tests must not have any of them.
const forbiddenWords = [
  ...[
    'the',
    'this',
    'product',
    'products',
    'entry',
    'entries',
    'quantity',
    'cost',
    'price',
    'name',
  ],
  ...['required', 'optional', 'add', 'edit', 'delete', 'save', 'saving', 'deleting', 'loading'],
  ...['cancel', 'try', 'again', 'page', 'of', 'previous', 'next', 'actions', 'date', 'location'],
  ...['not', 'was', 'were', 'sku', 'serial', 'number', 'exists', 'longer', 'earlier', 'attempt'],
  ...['inventario', 'ítem'],
];
// Whole words. Not with `\b`, which finds "not" in "notó".
const forbidden = new RegExp(
  `(?<![\\p{L}\\p{N}])(${forbiddenWords.join('|')})(?![\\p{L}\\p{N}])`,
  'iu',
);

export const test = base.extend<{ api: typeof api; emptyTables: void }>({
  api: ({}, use) => use(api),
  // Fails if the page had a forbidden word at any moment, also only for screen readers.
  page: async ({ page }, use) => {
    const texts = new Set<string>();
    await page.exposeFunction('sendText', (text: string) => {
      texts.add(text);
    });
    await page.addInitScript(sendTexts);
    await use(page);
    // The texts arrive in order, so all of them are here before this answer.
    await page.evaluate(() => {});
    expect([...texts], 'the texts of the page were read').toContain('COMVRA');
    expect(
      [...texts].filter((text) => forbidden.test(text)),
      'texts with a forbidden word',
    ).toEqual([]);
  },
  baseURL: ({}, use) => use(process.env.E2E_WEB_URL),
  emptyTables: [
    async ({}, use) => {
      const sql = 'TRUNCATE products, inventory_entries RESTART IDENTITY';
      compose('exec', '-T', 'database', 'psql', '-U', 'comvra', '-c', sql);
      await use();
    },
    { auto: true },
  ],
});

/** Adds the product “Drill” without the screen, with one entry of quantity 1 if asked. */
export async function addDrill(
  request: APIRequestContext,
  { withEntry = false, measure = 'unit' }: { withEntry?: boolean; measure?: Measure } = {},
) {
  const options = { failOnStatusCode: true };
  const product = { sku: 'DR-1', name: 'Drill', description: null, measure, price: null };
  const response = await request.post('/api/products', { ...options, data: product });
  const { id } = (await response.json()) as { id: number };
  if (withEntry) {
    const entry = { measure, quantity: 1, cost: 12.5 };
    await request.post(`/api/products/${id}/entries`, { ...options, data: entry });
  }
  return id;
}

// What several flows use to find elements.

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });

/** A visible text, and not its copy for screen readers. */
export const message = (page: Page, text: string | RegExp) =>
  page.getByRole('paragraph').and(page.getByText(text, { exact: true }));

/** The row of a product with all its values, such as "DR-1 Drill Sin precio 5". */
export const productRow = (page: Page, values: string) =>
  page.getByRole('row', { name: values, exact: true });

export const entriesOfDrill = (page: Page) =>
  page.getByRole('region', { name: 'Lotes de Drill', exact: true });

/** Confirms in the panel with this title. */
export const confirmDelete = (page: Page, title: string) =>
  page
    .getByRole('group', { name: title, exact: true })
    .getByRole('button', { name: 'Borrar', exact: true })
    .click();
