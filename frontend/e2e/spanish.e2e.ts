/// <reference lib="dom" />

import type { APIRequestContext, Locator, Page } from '@playwright/test';
import type { Measure } from '../src/api.ts';
import { button, confirmDelete, expect, message, productRow, test } from './test.ts';

const options = { failOnStatusCode: true };
const highestAmount = 9_999_999_999.99;

async function addProduct(
  request: APIRequestContext,
  product: { sku: string; name: string; measure?: Measure; price: number | null },
  entries: object[] = [],
) {
  const { measure = 'unit' } = product;
  const data = { ...product, measure };
  const response = await request.post('/api/products', { ...options, data });
  const { id } = (await response.json()) as { id: number };
  for (const entry of entries) {
    await request.post(`/api/products/${id}/entries`, { ...options, data: { measure, ...entry } });
  }
  return id;
}

const addYerba = (
  request: APIRequestContext,
  entries: object[] = [],
  price: number | null = null,
) => addProduct(request, { sku: 'YE-1', name: 'Yerba', price }, entries);

/** The rows of the list, without its titles, the details of the open product and the lotes. */
const listRows = (page: Page) => page.locator('.products > tbody > tr:not(.details)');

const cellsOf = (page: Page, name: string) =>
  page.getByRole('region', { name: `Lotes de ${name}`, exact: true }).getByRole('cell');

const cellsOfYerba = (page: Page) => cellsOf(page, 'Yerba');

/** The error below a field. */
const errorOf = (field: Locator) => field.locator('xpath=following-sibling::p');

const widthOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

const linesOf = (element: Locator) =>
  element.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set([...range.getClientRects()].map(({ top }) => top)).size;
  });

/**
 * The numbers of the list that use two lines, and also "por kilo" and "kg". It reads the position of
 * each character: with "por kilo" on the second line, a cell has two lines and no number is split.
 */
const splitNumbers = (page: Page) =>
  listRows(page)
    .locator('> td.number')
    .evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const nodes = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        const characters: { text: string; top: number }[] = [];
        while (nodes.nextNode()) {
          const node = nodes.currentNode as Text;
          for (let i = 0; i < node.length; i++) {
            const range = document.createRange();
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            characters.push({ text: node.data[i]!, top: range.getBoundingClientRect().top });
          }
        }
        const text = characters.map((character) => character.text).join('');
        return [...text.matchAll(/(\$\u00A0)?[\d.,]+|por\u00A0kilo|kg/g)]
          .filter(({ 0: part, index }) => {
            const tops = characters.slice(index, index + part.length).map(({ top }) => top);
            return new Set(tops).size > 1;
          })
          .map(([part]) => part);
      }),
    );

/** Nothing is cut off, overlaps or scrolls, and the texts that must fit in one line do. */
async function expectListFits(page: Page, width: number) {
  expect(await widthOf(page)).toBe(width);
  // Those of Aceite are above the limits.
  const allowed = ['$\u00A09.999.999.999,99', '4.294.967.294'];
  expect((await splitNumbers(page)).filter((part) => !allowed.includes(part))).toEqual([]);
  const problems = await page.locator('.products > * > tr').evaluateAll((rows) =>
    rows.flatMap((row) => {
      const cells = [...row.children] as HTMLElement[];
      const boxes = cells.map((cell) => cell.getBoundingClientRect());
      const overlaps = boxes.some((a, i) =>
        boxes
          .slice(i + 1)
          .some(
            (b) =>
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
          ),
      );
      return [
        ...(overlaps ? [`The cells overlap: ${row.textContent}`] : []),
        ...cells
          .filter((cell) => cell.scrollWidth > cell.clientWidth)
          .map((cell) => `Wider than its place: ${cell.textContent}`),
        ...cells
          .filter(
            (cell) =>
              parseFloat(getComputedStyle(cell).fontSize) < (cell.tagName === 'TH' ? 14 : 16),
          )
          .map((cell) => `Smaller text: ${cell.textContent}`),
      ];
    }),
  );
  expect(problems).toEqual([]);

  const cell = (text: string) => listRows(page).locator('> td').getByText(text, { exact: true });
  const inOneLine = [
    ...(await page.locator('.products > thead th').all()),
    ...['Yerba', 'Galletitas'].map((name) => button(page, name)),
    ...['Sin precio', '$ 99.999.999,99', '99.999.999', '999,999 kg'].map(cell),
    // In a narrow window, "por kilo" and "kg" can go on the line below.
    ...(width > 640 ? ['$ 99.999.999,99 por kilo', '999.999,999 kg'].map(cell) : []),
  ];
  expect(inOneLine).toHaveLength(width > 640 ? 12 : 10);
  for (const element of inOneLine) {
    expect(await linesOf(element), await element.textContent().then(String)).toBe(1);
  }
}

type AxNode = {
  nodeId: string;
  parentId?: string;
  childIds?: string[];
  ignored: boolean;
  role?: { value?: unknown };
  name?: { value?: unknown };
};

/**
 * The role and the text of each cell of the list, by row, from the accessibility tree of Chromium.
 * `getByRole` calculates the roles from the HTML, so it could pass with a broken table.
 */
async function readTable(page: Page) {
  const session = await page.context().newCDPSession(page);
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: AxNode[] };
  await session.detach();
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const roleOf = (node: AxNode) => (node.ignored ? undefined : node.role?.value);
  const childrenOf = (node: AxNode) => (node.childIds ?? []).map((id) => byId.get(id)!);
  // Ignored nodes and row groups are between a table and its rows.
  const find = (node: AxNode, roles: string[]): AxNode[] =>
    childrenOf(node).flatMap((child) =>
      roles.includes(String(roleOf(child))) ? [child] : find(child, roles),
    );
  const textOf = (node: AxNode) =>
    find(node, ['StaticText'])
      .map(({ name }) => String(name?.value))
      .join('');
  const tables = nodes.filter((node) => roleOf(node) === 'table');
  expect(tables).toHaveLength(1);
  return find(tables[0]!, ['row']).map((row) =>
    childrenOf(row)
      .filter((child) => !child.ignored)
      .map((child) => [roleOf(child), textOf(child)]),
  );
}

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
        { ...other, quantity: 0, cost: 0, expiryDate: '2026-12-31' },
        { ...other, quantity: 1000, cost: 999.99, expiryDate: '2027-01-05' },
        { ...other, quantity: 2e9, cost: highestAmount, expiryDate: null },
        { ...other, quantity: 2e9, cost: 1, expiryDate: null },
      ]);
      const prices = [null, 0, 12.5, 1250, highestAmount];
      for (const [i, price] of prices.entries()) {
        await addProduct(request, { sku: `MA-${i}`, name: `Mate ${i}`, price });
      }
      const weights = [0, 0.35, 1.25, 1250, 999_999.999];
      await addProduct(
        request,
        { sku: 'QU-1', name: 'Queso', measure: 'weight', price: 12_500 },
        weights.map((quantity) => ({ ...other, quantity, cost: 9800, expiryDate: null })),
      );
      await page.goto('/');
      expect(await page.evaluate(() => navigator.language)).toBe(locale);
      await button(page, 'Yerba').click();
      await expect(cellsOfYerba(page)).toHaveCount(4 * 6);

      // Not `toHaveText`, for which U+00A0 is the same as a space.
      const rows = (await cellsOfYerba(page).allTextContents()).join('|').split('|EditarBorrar');
      expect(rows.map((row) => row.replace(/^\|/, '')).sort()).toEqual(
        [
          '',
          '0|$\u00A00,00|31/12/2026|-|Estante A',
          '1.000|$\u00A0999,99|05/01/2027|-|Estante A',
          '2.000.000.000|$\u00A09.999.999.999,99|-|-|Estante A',
          '2.000.000.000|$\u00A01,00|-|-|Estante A',
        ].sort(),
      );
      await expect(productRow(page, 'YE-1 Yerba Sin precio 4.000.001.000')).toBeVisible();
      expect(await listRows(page).locator('td:nth-child(3)').allTextContents()).toEqual([
        'Sin precio',
        '$\u00A00,00',
        '$\u00A012,50',
        '$\u00A01.250,00',
        '$\u00A09.999.999.999,99',
        '$\u00A012.500,00 por\u00A0kilo',
        'Sin precio',
      ]);

      await expect(
        productRow(page, 'QU-1 Queso $ 12.500,00 por kilo 1.001.251,599 kg'),
      ).toBeVisible();
      await button(page, 'Queso').click();
      await expect(cellsOf(page, 'Queso')).toHaveCount(5 * 6);
      const lotes = page.getByRole('region', { name: 'Lotes de Queso', exact: true });
      expect((await lotes.locator('td:first-child').allTextContents()).sort()).toEqual(
        ['0,000 kg', '0,350 kg', '1,250 kg', '1.250,000 kg', '999.999,999 kg'].sort(),
      );
      await expect(lotes.getByRole('columnheader', { name: 'Costo por kilo' })).toBeVisible();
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
        cost: highestAmount,
        expiryDate: '2027-01-05',
        serialNumber: null,
        location: 'Estante A',
      };
      const id = await addYerba(request, [entry]);
      await page.goto('/');
      const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
      expect(timeZone).toBe(timezoneId);
      await button(page, 'Yerba').click();
      await expect(cellsOfYerba(page).nth(2)).toHaveText('05/01/2027');

      await button(page, /^Editar lote:/).click();
      await expect(page.getByLabel('Vencimiento (opcional)')).toHaveValue('05/01/2027');
      await expect(page.getByLabel('Costo por unidad (obligatorio)')).toHaveValue('9999999999,99');
      await button(page, 'Guardar').click();
      await expect(message(page, 'Se guardaron los cambios del lote de “Yerba”.')).toBeVisible();
      await expect(cellsOfYerba(page).nth(2)).toHaveText('05/01/2027');
      const response = await request.get(`/api/products/${id}/entries`);
      expect(await response.json()).toMatchObject({ items: [entry] });
    });
  });
}

test('keeps the price after saving without changes', async ({ page, request }) => {
  const id = await addYerba(request);
  for (const [price, text, shown] of [
    [null, '', 'Sin precio'],
    [0, '0,00', '$ 0,00'],
    [highestAmount, '9999999999,99', '$ 9.999.999.999,99'],
  ] as const) {
    const data = { sku: 'YE-1', name: 'Yerba', description: null, measure: 'unit', price };
    await request.put(`/api/products/${id}`, { ...options, data });
    await page.goto('/');
    await button(page, 'Yerba').click();
    await button(page, 'Editar “Yerba”').click();
    await expect(page.getByLabel('Precio de venta (opcional)')).toHaveValue(text);
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se guardaron los cambios de “Yerba”.')).toBeVisible();
    await expect(productRow(page, `YE-1 Yerba ${shown} 0`)).toBeVisible();
    const response = await request.get(`/api/products/${id}`, options);
    expect(await response.json()).toMatchObject(data);
  }
});

test('says what is wrong in every field', async ({ page, request }) => {
  await addYerba(request);
  await page.goto('/');

  await test.step('in a product', async () => {
    await button(page, 'Agregar producto').click();
    await page.getByLabel('Descripción (opcional)').fill('a'.repeat(1001));
    await page.getByLabel('Precio de venta (opcional)').fill('$ 1250');
    await button(page, 'Guardar').click();
    await expect(errorOf(page.getByLabel('Código (obligatorio)'))).toHaveText('Escribí un código.');
    await expect(errorOf(page.getByLabel('Nombre (obligatorio)'))).toHaveText('Escribí un nombre.');
    await expect(errorOf(page.getByLabel('Descripción (opcional)'))).toHaveText(
      'La descripción puede tener hasta 1.000 caracteres.',
    );
    await expect(errorOf(page.getByLabel('Precio de venta (opcional)'))).toHaveText(
      'Escribí el precio sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50.',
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
  await addYerba(request, [{ quantity: 1, cost: 1, serialNumber: 'SN-1' }]);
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
  const lote = { quantity: 1, cost: 1 };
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
          items: [
            {
              id,
              sku: 'YE-1',
              name: 'Yerba',
              description: null,
              measure: 'unit',
              price: null,
              totalQuantity: 0,
            },
          ],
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
    const data = {
      sku: code,
      name: `Yerba ${code}`,
      description: null,
      measure: 'unit',
      price: null,
    };
    await request.post('/api/products', { ...options, data });
  }
  await page.goto('/');
  await expect(page.getByText('Página 1 de 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell')).toHaveCount(20 * 4);
  await button(page, 'Siguiente').click();
  await expect(page.getByText('Página 2 de 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('cell')).toHaveText(['YE-21', 'Yerba YE-21', 'Sin precio', '0']);
  await button(page, 'Anterior').click();
  await expect(page.getByText('Página 1 de 2', { exact: true })).toBeVisible();
});

for (const viewportWidth of [320, 641, 768, 769, 1280]) {
  test.describe(`in a window of ${viewportWidth} pixels`, () => {
    test.use({ viewport: { width: viewportWidth, height: 640 } });

    test(`fits in ${viewportWidth} pixels`, async ({ page, request }) => {
      const lote = { quantity: 2_147_483_647, cost: highestAmount };
      const long = 'a'.repeat(50);
      await addProduct(request, { sku: 'AC-1', name: 'Aceite', price: highestAmount }, [
        { ...lote, expiryDate: '2027-01-05', location: 'Estante A' },
        lote,
      ]);
      await addProduct(request, { sku: 'GA-1', name: 'Galletitas', price: null });
      await addProduct(request, { sku: long, name: long.repeat(4), price: 0 });
      await addYerba(request, [{ quantity: 99_999_999, cost: 1 }], 99_999_999.99);
      await addProduct(
        request,
        { sku: 'QU-1', name: 'Queso', measure: 'weight', price: 99_999_999.99 },
        [{ quantity: 999_999.999, cost: highestAmount }],
      );
      await addProduct(request, { sku: 'HA-1', name: 'Harina', measure: 'weight', price: 12_500 }, [
        { quantity: 999.999, cost: 1 },
      ]);

      await test.step('the list', async () => {
        await page.goto('/');
        await expect(listRows(page)).toHaveCount(6);
        await expectListFits(page, viewportWidth);
      });

      await test.step('the list, with each product open', async () => {
        await button(page, 'Galletitas').click();
        await expect(message(page, 'Este producto no tiene lotes.')).toBeVisible();
        await expectListFits(page, viewportWidth);
        await button(page, 'Aceite').click();
        const lotes = page.getByRole('region', { name: 'Lotes de Aceite', exact: true });
        await expect(lotes.getByRole('cell')).toHaveCount(2 * 6);
        await expectListFits(page, viewportWidth);
        await button(page, 'Queso').click();
        await expect(cellsOf(page, 'Queso')).toHaveCount(6);
        await expectListFits(page, viewportWidth);
      });

      await test.step('the form and the panel of a lote by weight', async () => {
        await button(page, 'Agregar lote a “Queso”').click();
        await page.getByLabel('Cantidad en kilos (obligatoria)').fill('1.250');
        await button(page, 'Guardar').click();
        await expect(errorOf(page.getByLabel('Cantidad en kilos (obligatoria)'))).toBeVisible();
        expect(await widthOf(page)).toBe(viewportWidth);
        await button(page, 'Cancelar').click();
        await button(page, /^Borrar lote:/).click();
        for (const [i, text] of ['999.999,999 kg', '$ 9.999.999.999,99'].entries()) {
          await expect(page.getByRole('definition').nth(i)).toHaveText(text);
          expect(await linesOf(page.getByRole('definition').nth(i))).toBe(1);
        }
        expect(await widthOf(page)).toBe(viewportWidth);
        await button(page, 'Cancelar').click();
        await button(page, 'Aceite').click();
      });

      await test.step('the form of a lote with errors', async () => {
        await button(page, 'Agregar lote a “Aceite”').click();
        await page.getByLabel('Costo por unidad (obligatorio)').fill('$ 1250');
        await page.getByLabel('Vencimiento (opcional)').fill('12/31/2026');
        await button(page, 'Guardar').click();
        await expect(errorOf(page.getByLabel('Vencimiento (opcional)'))).toBeVisible();
        expect(await widthOf(page)).toBe(viewportWidth);
        await button(page, 'Cancelar').click();
      });

      await test.step('the panel before deleting', async () => {
        await button(page, /^Borrar lote:.*vencimiento/).click();
        const cost = page.getByRole('definition').nth(1);
        await expect(cost).toHaveText('$ 9.999.999.999,99');
        expect(await linesOf(cost)).toBe(1);
        expect(await widthOf(page)).toBe(viewportWidth);
        await button(page, 'Cancelar').click();
      });

      await test.step('the form of a product with errors', async () => {
        await button(page, 'Agregar producto').click();
        await page.getByLabel('Precio de venta (opcional)').fill('1.250');
        await button(page, 'Guardar').click();
        await expect(errorOf(page.getByLabel('Precio de venta (opcional)'))).toBeVisible();
        expect(await widthOf(page)).toBe(viewportWidth);
      });
    });

    test(`is a table for screen readers in ${viewportWidth} pixels`, async ({ page, request }) => {
      await addProduct(request, { sku: 'GA-1', name: 'Galletitas', price: null });
      await addProduct(request, { sku: 'MA-1', name: 'Mate', price: 0 });
      await addProduct(request, { sku: 'QU-1', name: 'Queso', measure: 'weight', price: 12_500 }, [
        { quantity: 0.35, cost: 1 },
      ]);
      await addYerba(request, [{ quantity: 5, cost: 1 }], 1250);
      await page.goto('/');
      await expect(listRows(page)).toHaveCount(4);
      const row = (...texts: string[]) => texts.map((text) => ['cell', text]);
      expect(await readTable(page)).toEqual([
        ['Código', 'Nombre', 'Precio', 'Stock'].map((title) => ['columnheader', title]),
        row('GA-1', 'Galletitas', 'Sin precio', '0'),
        row('MA-1', 'Mate', '$\u00A00,00', '0'),
        row('QU-1', 'Queso', '$\u00A012.500,00 por\u00A0kilo', '0,350 kg'),
        row('YE-1', 'Yerba', '$\u00A01.250,00', '5'),
      ]);
    });
  });
}
