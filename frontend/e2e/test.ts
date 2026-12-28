import { test as base, type APIRequestContext, type Page } from '@playwright/test';
import { compose } from './globalSetup.ts';

export { expect } from '@playwright/test';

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

export const test = base.extend<{ api: typeof api; emptyTables: void }>({
  api: ({}, use) => use(api),
  baseURL: ({}, use) => use(process.env.E2E_WEB_URL),
  emptyTables: [
    async ({}, use) => {
      const sql = 'TRUNCATE products, inventory_entries RESTART IDENTITY';
      compose('exec', '-T', 'database', 'psql', '-U', 'convra', '-c', sql);
      await use();
    },
    { auto: true },
  ],
});

/** Adds the product “Drill” without the screen, with one entry of quantity 1 if asked. */
export async function addDrill(request: APIRequestContext, { withEntry = false } = {}) {
  const options = { failOnStatusCode: true };
  const product = { sku: 'DR-1', name: 'Drill', description: null };
  const response = await request.post('/api/products', { ...options, data: product });
  const { id } = (await response.json()) as { id: number };
  if (withEntry) {
    const entry = { quantity: 1, cost: 12.5, price: 20 };
    await request.post(`/api/products/${id}/entries`, { ...options, data: entry });
  }
  return id;
}

// What several flows use to find elements.

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: true });

/** A visible text, and not its copy for screen readers. */
export const message = (page: Page, text: string) =>
  page.getByRole('paragraph').and(page.getByText(text, { exact: true }));

/** The row of a product with all its values, such as "DR-1 Drill 5". */
export const productRow = (page: Page, values: string) =>
  page.getByRole('row', { name: values, exact: true });

export const entriesOfDrill = (page: Page) =>
  page.getByRole('region', { name: 'Entries of Drill', exact: true });

/** Confirms in the panel with this title. */
export const confirmDelete = (page: Page, title: string) =>
  page
    .getByRole('group', { name: title, exact: true })
    .getByRole('button', { name: 'Delete', exact: true })
    .click();
