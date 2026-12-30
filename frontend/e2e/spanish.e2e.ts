/// <reference lib="dom" />

import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { button, confirmDelete, expect, message, productRow, test } from './test.ts';

const options = { failOnStatusCode: true };
const highestAmount = 9_999_999_999.99;

async function addYerba(request: APIRequestContext, entries: object[] = []) {
  const data = { sku: 'YE-1', name: 'Yerba', description: null };
  const response = await request.post('/api/products', { ...options, data });
  const { id } = (await response.json()) as { id: number };
  for (const entry of entries) {
    await request.post(`/api/products/${id}/entries`, { ...options, data: entry });
  }
  return id;
}

const cellsOfYerba = (page: Page) =>
  page.getByRole('region', { name: 'Lotes de Yerba', exact: true }).getByRole('cell');

/** The error below a field. */
const errorOf = (field: Locator) => field.locator('xpath=following-sibling::p');

/** Loses the answer of the next request to this address, which still reaches the API. */
const loseAnswer = (page: Page, address: RegExp) =>
  page.route(
    address,
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );

test('runs in English, outside UTC and Argentina', async ({ page }) => {
  await page.goto('/');
  await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
  const browser = await page.evaluate(() => ({
    language: navigator.language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }));
  expect(browser).toEqual({ language: 'en-US', timeZone: 'America/Los_Angeles' });
});

for (const [language, locale] of [
  ['English', 'en-US'],
  ['German', 'de-DE'],
  ['Spanish', 'es-AR'],
]) {
  test.describe(`in ${language}`, () => {
    test.use({ locale });

    test(`shows the same formats in ${language}`, async ({ page, request }) => {
      const other = { serialNumber: null, location: 'Estante A' };
      await addYerba(request, [
        { ...other, quantity: 0, cost: 0, price: 12.5, expiryDate: '2026-12-31' },
        { ...other, quantity: 1000, cost: 999.99, price: 1250, expiryDate: '2027-01-05' },
        { ...other, quantity: 2e9, cost: highestAmount, price: highestAmount, expiryDate: null },
        { ...other, quantity: 2e9, cost: 1, price: 1, expiryDate: null },
      ]);
      await page.goto('/');
      expect(await page.evaluate(() => navigator.language)).toBe(locale);
      await button(page, 'Yerba').click();
      await expect(cellsOfYerba(page)).toHaveCount(4 * 7);

      // Not `toHaveText`, for which U+00A0 is the same as a space.
      const rows = (await cellsOfYerba(page).allTextContents()).join('|').split('|EditarBorrar');
      expect(rows.map((row) => row.replace(/^\|/, '')).sort()).toEqual(
        [
          '',
          '0|$\u00A00,00|$\u00A012,50|31/12/2026|-|Estante A',
          '1.000|$\u00A0999,99|$\u00A01.250,00|05/01/2027|-|Estante A',
          '2.000.000.000|$\u00A09.999.999.999,99|$\u00A09.999.999.999,99|-|-|Estante A',
          '2.000.000.000|$\u00A01,00|$\u00A01,00|-|-|Estante A',
        ].sort(),
      );
      await expect(productRow(page, 'YE-1 Yerba 4.000.001.000')).toBeVisible();
    });
  });
}

for (const timezoneId of ['America/Los_Angeles', 'Asia/Tokyo']) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId });

    test(`keeps the expiry date after saving without changes in ${timezoneId}`, async ({
      page,
      request,
    }) => {
      const entry = {
        quantity: 1250,
        cost: 12.5,
        price: highestAmount,
        expiryDate: '2027-01-05',
        serialNumber: null,
        location: 'Estante A',
      };
      const id = await addYerba(request, [entry]);
      await page.goto('/');
      const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
      expect(timeZone).toBe(timezoneId);
      await button(page, 'Yerba').click();
      await expect(cellsOfYerba(page).nth(3)).toHaveText('05/01/2027');

      await button(page, /^Editar lote:/).click();
      await expect(page.getByLabel('Vencimiento (opcional)')).toHaveValue('05/01/2027');
      await expect(page.getByLabel('Precio por unidad (obligatorio)')).toHaveValue('9999999999,99');
      await button(page, 'Guardar').click();
      await expect(message(page, 'Se guardaron los cambios del lote de “Yerba”.')).toBeVisible();
      await expect(cellsOfYerba(page).nth(3)).toHaveText('05/01/2027');
      const response = await request.get(`/api/products/${id}/entries`);
      expect(await response.json()).toMatchObject({ items: [entry] });
    });
  });
}

test('says what is wrong in every field', async ({ page, request }) => {
  await addYerba(request);
  await page.goto('/');

  await test.step('in a product', async () => {
    await button(page, 'Agregar producto').click();
    await page.getByLabel('Descripción (opcional)').fill('a'.repeat(1001));
    await button(page, 'Guardar').click();
    await expect(errorOf(page.getByLabel('Código (obligatorio)'))).toHaveText('Escribí un código.');
    await expect(errorOf(page.getByLabel('Nombre (obligatorio)'))).toHaveText('Escribí un nombre.');
    await expect(errorOf(page.getByLabel('Descripción (opcional)'))).toHaveText(
      'La descripción puede tener hasta 1.000 caracteres.',
    );
    await button(page, 'Cancelar').click();
  });

  await test.step('in a lote', async () => {
    await button(page, 'Yerba').click();
    await button(page, 'Agregar lote a “Yerba”').click();
    await expect(message(page, 'Día, mes y año. Por ejemplo: 31/12/2026')).toBeVisible();
    const wrong = [
      [
        'Cantidad (obligatoria)',
        '1.250',
        'Escribí la cantidad con un número entero, sin puntos ni comas. Por ejemplo: 1250.',
      ],
      [
        'Costo por unidad (obligatorio)',
        '$ 1250',
        'Escribí el costo sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.',
      ],
      ['Precio por unidad (obligatorio)', '', 'Escribí un precio.'],
      [
        'Vencimiento (opcional)',
        '12/31/2026',
        'Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026.',
      ],
      [
        'Número de serie (opcional)',
        'a'.repeat(101),
        'El número de serie puede tener hasta 100 caracteres.',
      ],
      ['Ubicación (opcional)', 'a'.repeat(101), 'La ubicación puede tener hasta 100 caracteres.'],
    ] as const;
    for (const [label, text] of wrong) {
      await page.getByLabel(label).fill(text);
    }
    await button(page, 'Guardar').click();
    for (const [label, , error] of wrong) {
      await expect(errorOf(page.getByLabel(label))).toHaveText(error);
    }
  });
});

test('says that a code or a serial number is repeated', async ({ page, request }) => {
  const repeatedCode = 'Ya hay un producto con este código.';
  const repeatedNumber = 'Este producto ya tiene un lote con este número de serie.';
  const earlierAttempt = 'Puede que se haya guardado en tu intento anterior.';
  await addYerba(request, [{ quantity: 1, cost: 1, price: 1, serialNumber: 'SN-1' }]);
  await page.goto('/');

  await test.step('a code', async () => {
    await button(page, 'Agregar producto').click();
    const code = page.getByLabel('Código (obligatorio)');
    await code.fill('ye-1');
    await page.getByLabel('Nombre (obligatorio)').fill('Mate');
    await button(page, 'Guardar').click();
    await expect(errorOf(code)).toHaveText(repeatedCode);

    await code.fill('MA-1');
    await loseAnswer(page, /\/api\/products$/);
    await button(page, 'Guardar').click();
    await expect(message(page, /^No sabemos si el producto se guardó\./)).toBeVisible();
    await button(page, 'Guardar').click();
    await expect(errorOf(code)).toHaveText(`${repeatedCode} ${earlierAttempt}`);
    await button(page, 'Cancelar').click();
  });

  await test.step('a serial number', async () => {
    await button(page, 'Yerba').click();
    await button(page, 'Agregar lote a “Yerba”').click();
    await page.getByLabel('Cantidad (obligatoria)').fill('1');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('1');
    await page.getByLabel('Precio por unidad (obligatorio)').fill('1');
    const serialNumber = page.getByLabel('Número de serie (opcional)');
    await serialNumber.fill('sn-1');
    await button(page, 'Guardar').click();
    await expect(errorOf(serialNumber)).toHaveText(repeatedNumber);

    await serialNumber.fill('SN-2');
    await loseAnswer(page, /\/entries$/);
    await button(page, 'Guardar').click();
    await expect(message(page, /^No sabemos si el lote se agregó\./)).toBeVisible();
    await button(page, 'Guardar').click();
    await expect(errorOf(serialNumber)).toHaveText(`${repeatedNumber} ${earlierAttempt}`);
  });
});

test('says that a product or a lote no longer exists', async ({ page, request }) => {
  const lote = { quantity: 1, cost: 1, price: 1 };
  const id = await addYerba(request, [
    { ...lote, location: 'Estante A' },
    { ...lote, location: 'Estante B' },
    { ...lote, location: 'Estante C' },
  ]);
  const address = `/api/products/${id}`;
  const response = await request.get(`${address}/entries`, options);
  const { items } = (await response.json()) as { items: { id: number; location: string }[] };
  const deleteLote = (location: string) => {
    const { id: loteId } = items.find((item) => item.location === location)!;
    return request.delete(`${address}/entries/${loteId}`, options);
  };
  await page.goto('/');
  await button(page, 'Yerba').click();

  await test.step('a lote', async () => {
    await expect(button(page, /^Editar lote:.*Estante A$/)).toBeVisible();
    await deleteLote('Estante A');
    await button(page, /^Editar lote:.*Estante A$/).click();
    await expect(message(page, 'Este lote ya no existe.')).toBeVisible();
    await button(page, 'Cancelar').click();

    await button(page, /^Editar lote:.*Estante B$/).click();
    await expect(page.getByLabel('Ubicación (opcional)')).toHaveValue('Estante B');
    await deleteLote('Estante B');
    await button(page, 'Guardar').click();
    const notSaved = 'Este lote ya no existe, así que no se pueden guardar los cambios.';
    await expect(message(page, notSaved)).toBeVisible();
    await button(page, 'Cancelar').click();

    await button(page, /^Borrar lote:.*Estante C$/).click();
    await deleteLote('Estante C');
    await confirmDelete(page, '¿Querés borrar este lote de “Yerba”?');
    await expect(message(page, 'Este lote de “Yerba” ya no existe.')).toBeVisible();
  });

  await test.step('a product', async () => {
    await button(page, 'Editar “Yerba”').click();
    await expect(page.getByLabel('Nombre (obligatorio)')).toHaveValue('Yerba');
    await request.delete(address, options);
    await button(page, 'Guardar').click();
    const notSaved = 'Este producto ya no existe, así que no se pueden guardar los cambios.';
    await expect(message(page, notSaved)).toBeVisible();
    // As a list that was loaded before.
    await page.route(/\/api\/products\?/, (route) =>
      route.fulfill({
        json: {
          items: [{ id, sku: 'YE-1', name: 'Yerba', description: null, totalQuantity: 0 }],
          totalCount: 1,
          page: 1,
        },
      }),
    );
    await button(page, 'Cancelar').click();

    await button(page, 'Yerba').click();
    await button(page, 'Agregar lote a “Yerba”').click();
    await page.getByLabel('Cantidad (obligatoria)').fill('1');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('1');
    await page.getByLabel('Precio por unidad (obligatorio)').fill('1');
    await button(page, 'Guardar').click();
    const loteNotSaved = 'Este producto ya no existe, así que no se puede guardar el lote.';
    await expect(message(page, loteNotSaved)).toBeVisible();
    await button(page, 'Cancelar').click();

    await button(page, 'Borrar “Yerba”').click();
    await confirmDelete(page, '¿Querés borrar “Yerba”?');
    await expect(message(page, '“Yerba” ya no existe.')).toBeVisible();
  });
});

test('shows 21 products in 2 pages', async ({ page, request }) => {
  for (let i = 1; i <= 21; i++) {
    const code = `YE-${String(i).padStart(2, '0')}`;
    const data = { sku: code, name: `Yerba ${code}`, description: null };
    await request.post('/api/products', { ...options, data });
  }
  await page.goto('/');
  await expect(page.getByText('Página 1 de 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell')).toHaveCount(20 * 3);
  await button(page, 'Siguiente').click();
  await expect(page.getByText('Página 2 de 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell')).toHaveText(['YE-21', 'Yerba YE-21', '0']);
  await button(page, 'Anterior').click();
  await expect(page.getByText('Página 1 de 2', { exact: true })).toBeVisible();
});

test.describe('in a narrow window', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits in 320 pixels', async ({ page, request }) => {
    const width = () => page.evaluate(() => document.documentElement.scrollWidth);
    const linesOf = (element: Locator) =>
      element.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return new Set([...range.getClientRects()].map(({ top }) => top)).size;
      });
    const amounts = { cost: highestAmount, price: highestAmount };
    await addYerba(request, [
      { quantity: 2_147_483_647, ...amounts, expiryDate: '2027-01-05', location: 'Estante A' },
      { quantity: 2_147_483_647, ...amounts },
    ]);

    await test.step('the list', async () => {
      await page.goto('/');
      await button(page, 'Yerba').click();
      await expect(cellsOfYerba(page)).toHaveCount(2 * 7);
      expect(await width()).toBe(320);
      expect(await linesOf(page.getByRole('columnheader', { name: 'Código' }))).toBe(1);
      expect(await linesOf(button(page, 'Yerba'))).toBe(1);
      // A stock this large can use two lines, but stays inside its cell.
      const stock = page.getByRole('cell', { name: '4.294.967.294', exact: true });
      expect(await stock.evaluate((cell) => cell.scrollWidth <= cell.clientWidth)).toBe(true);
    });

    await test.step('the form with errors', async () => {
      await button(page, 'Agregar lote a “Yerba”').click();
      await page.getByLabel('Costo por unidad (obligatorio)').fill('$ 1250');
      await page.getByLabel('Vencimiento (opcional)').fill('12/31/2026');
      await button(page, 'Guardar').click();
      await expect(errorOf(page.getByLabel('Vencimiento (opcional)'))).toBeVisible();
      expect(await width()).toBe(320);
      await button(page, 'Cancelar').click();
    });

    await test.step('the panel before deleting', async () => {
      await button(page, /^Borrar lote:.*vencimiento/).click();
      const cost = page.getByRole('definition').nth(1);
      await expect(cost).toHaveText('$ 9.999.999.999,99');
      expect(await linesOf(cost)).toBe(1);
      expect(await width()).toBe(320);
    });
  });
});
