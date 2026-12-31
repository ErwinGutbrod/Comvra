import { expect, test } from './test.ts';

test('forwards /api to the API, without /api and with the rest unchanged', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: 'Healthy', checks: { database: 'Healthy' } });

  await test.step('remove /api only once', async () => {
    const response = await request.get('/api/api/health');
    expect(response.status()).toBe(404);
    expect(await response.json()).toMatchObject({ title: 'Not Found' });
  });

  await test.step('keep the parameters, and the status and body of an error', async () => {
    const page = await request.get('/api/products?page=2&pageSize=5');
    expect(await page.json()).toEqual({ items: [], totalCount: 0, page: 2 });
    const wrong = await request.get('/api/products?page=abc');
    expect(wrong.status()).toBe(400);
    expect(await wrong.json()).toMatchObject({ errors: { page: [expect.any(String)] } });
  });

  await test.step('leave a large body to the API', async () => {
    const data = { sku: 'A', name: 'B', description: 'x'.repeat(2_000_000), measure: 'unit' };
    const response = await request.post('/api/products', { data });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ errors: { description: [expect.any(String)] } });
  });
});

test('answers 404 for what is not a file of the app', async ({ request }) => {
  for (const address of ['/other', '/assets/', '/assets/old.js', '/api', '/.env']) {
    expect((await request.get(address)).status(), address).toBe(404);
  }
});

test('the browser always checks the page, but keeps its script', async ({ request }) => {
  const page = await request.get('/');
  expect(page.headers()['cache-control']).toBe('no-cache');
  const [script] = /\/assets\/[^"]+\.js/.exec(await page.text())!;
  expect((await request.get(script)).headers()['cache-control']).toContain('immutable');
});
