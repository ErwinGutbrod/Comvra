import { test as base, type APIRequestContext, type Page } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { createLogger, createServer } from 'vite';
import { containerName } from './globalSetup.ts';

export { expect } from '@playwright/test';

class Api {
  // 0 is any free port. After the first start, it is always the same one.
  private port = 0;
  private process?: ChildProcess;

  get url() {
    return `http://127.0.0.1:${this.port}`;
  }

  async start() {
    // Not `dotnet run`, which on Windows would leave the API running when it is stopped.
    const api = spawn('dotnet', ['Convra.Api.dll', '--urls', this.url], {
      cwd: process.env.E2E_API_FOLDER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.process = api;
    this.port = await readPort(api);
  }

  async stop() {
    const api = this.process;
    if (api?.pid && api.exitCode === null && api.signalCode === null) {
      const exit = once(api, 'exit');
      api.kill('SIGKILL');
      await exit;
    }
  }
}

// Waits until the API writes its address in the log.
function readPort(api: ChildProcess) {
  return new Promise<number>((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => api.kill('SIGKILL'), 30_000);
    const read = (text: Buffer) => {
      log += text.toString();
      const address = /Now listening on: http:\/\/127\.0\.0\.1:(\d+)\s/.exec(log);
      if (address) {
        clearTimeout(timer);
        resolve(Number(address[1]));
      }
    };
    api.stdout!.on('data', read);
    api.stderr!.on('data', read);
    api.once('error', reject);
    // Not `exit`, which can arrive before the end of the log.
    api.once('close', () => {
      clearTimeout(timer);
      reject(new Error(`The API didn't start. Its log:\n${log}`));
    });
  });
}

async function startWebApp(apiUrl: string) {
  // The environment has priority over `.env.local`.
  process.env.API_URL = apiUrl;
  const root = path.join(import.meta.dirname, '..');
  const logger = createLogger('error');
  const { error } = logger;
  logger.error = (message, options) => {
    // Expected when a test stops the API.
    if (!message.includes('http proxy error')) {
      error(message, options);
    }
  };
  const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    cacheDir: path.join(root, 'test-results', 'vite'),
    customLogger: logger,
    // Editing a file doesn't reload the page in a test.
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  });
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => server.close() };
}

type WorkerFixtures = { api: Api; webAppUrl: string };

export const test = base.extend<{ emptyTables: void }, WorkerFixtures>({
  api: [
    async ({}, use) => {
      const api = new Api();
      try {
        await api.start();
        await use(api);
      } finally {
        await api.stop();
      }
    },
    { scope: 'worker' },
  ],
  webAppUrl: [
    async ({ api }, use) => {
      const webApp = await startWebApp(api.url);
      await use(webApp.url);
      await webApp.close();
    },
    { scope: 'worker' },
  ],
  baseURL: ({ webAppUrl }, use) => use(webAppUrl),
  emptyTables: [
    async ({}, use) => {
      const sql = 'TRUNCATE products, inventory_entries RESTART IDENTITY';
      execFileSync('docker', ['exec', containerName, 'psql', '-U', 'convra', '-c', sql]);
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
