import {
  addDrill,
  button,
  confirmDelete,
  entriesOfDrill,
  expect,
  message,
  productRow,
  test,
} from './test.ts';

const entriesError = 'No se pudieron cargar los lotes.';
const totalError = 'No se pudo cargar el stock.';

test('the API stops, and starts again', async ({ page, request, api }) => {
  await test.step('open a product with an entry, and stop the API', async () => {
    await addDrill(request, { withEntry: true });
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(button(page, /^Borrar lote:/)).toBeVisible();
    api.stop();
  });

  await test.step('delete the entry', async () => {
    await button(page, /^Borrar lote:/).click();
    await confirmDelete(page, '¿Querés borrar este lote de “Drill”?');
    const warning = 'No sabemos si el lote se borró. Podés probar de nuevo.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('load the total and the entries', async () => {
    await button(page, 'Cancelar').click();
    await expect(message(page, totalError)).toBeVisible();
    await expect(message(page, entriesError)).toBeVisible();
    await expect(button(page, 'Probar de nuevo')).toHaveCount(2);
  });

  await test.step('open "Editar"', async () => {
    await button(page, 'Editar “Drill”').click();
    await expect(message(page, 'No se pudo cargar el producto.')).toBeVisible();
    await button(page, 'Cancelar').click();
  });

  await test.step('add an entry with a serial number', async () => {
    await button(page, 'Agregar lote a “Drill”').click();
    await page.getByLabel('Cantidad (obligatoria)').fill('1');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('5');
    await page.getByLabel('Número de serie (opcional)').fill('SN-1');
    await button(page, 'Guardar').click();
    const warning =
      'No sabemos si el lote se agregó. Podés guardar de nuevo: con el mismo número de serie, no se va a agregar dos veces.';
    await expect(message(page, warning)).toBeVisible();
    await expect(page.getByLabel('Cantidad (obligatoria)')).toHaveValue('1');
    await expect(page.getByLabel('Costo por unidad (obligatorio)')).toHaveValue('5');
    await expect(page.getByLabel('Número de serie (opcional)')).toHaveValue('SN-1');
    await button(page, 'Cancelar').click();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Borrar “Drill”').click();
    await confirmDelete(page, '¿Querés borrar “Drill”?');
    const warning = 'No sabemos si el producto se borró. Podés probar de nuevo.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('load the products', async () => {
    await button(page, 'Cancelar').click();
    await expect(message(page, 'No se pudieron cargar los productos.')).toBeVisible();
  });

  await test.step('add a product', async () => {
    await button(page, 'Agregar producto').click();
    await page.getByLabel('Código (obligatorio)').fill('SA-1');
    await page.getByLabel('Nombre (obligatorio)').fill('Saw');
    await page.getByLabel('Descripción (opcional)').fill('For wood');
    await page.getByLabel('Precio de venta (opcional)').fill('9.99');
    await button(page, 'Guardar').click();
    const warning =
      'No sabemos si el producto se guardó. Podés guardar de nuevo: como el código no se puede repetir, no se va a agregar dos veces.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('start the API, and load the products again', async () => {
    api.start();
    await button(page, 'Probar de nuevo').click();
    await expect(page.getByRole('cell')).toHaveText(['DR-1', 'Drill', 'Sin precio', '1']);
  });

  await test.step('save what was typed', async () => {
    await expect(page.getByLabel('Código (obligatorio)')).toHaveValue('SA-1');
    await expect(page.getByLabel('Nombre (obligatorio)')).toHaveValue('Saw');
    await expect(page.getByLabel('Descripción (opcional)')).toHaveValue('For wood');
    await expect(page.getByLabel('Precio de venta (opcional)')).toHaveValue('9.99');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se agregó “Saw”.')).toBeVisible();
    await expect(page.getByRole('cell')).toHaveText([
      'DR-1',
      'Drill',
      'Sin precio',
      '1',
      'SA-1',
      'Saw',
      '$ 9,99',
      '0',
    ]);
  });
});

test("the API doesn't answer in 5 seconds", async ({ page, request }) => {
  await test.step('open a product without entries', async () => {
    await addDrill(request);
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(message(page, 'Este producto no tiene lotes.')).toBeVisible();
  });

  await test.step('add an entry without a serial number, and never get the answer', async () => {
    // The request reaches the API, but the page doesn't get the answer.
    await page.route(/\/entries$/, async (route) => {
      await route.fetch();
    });
    await button(page, 'Agregar lote a “Drill”').click();
    await page.getByLabel('Cantidad (obligatoria)').fill('3');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('5');
    await button(page, 'Guardar').click();
    const warning =
      'No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('see the entry that was added, next to what was typed', async () => {
    const cells = entriesOfDrill(page).getByRole('cell');
    await expect(cells).toHaveText(['3', '$ 5,00', '-', '-', '-']);
    await expect(productRow(page, 'DR-1 Drill Sin precio 3')).toBeVisible();
    await expect(page.getByLabel('Cantidad (obligatoria)')).toHaveValue('3');
  });
});

test('a 404 says that a product was deleted only when it is true', async ({ page, request }) => {
  const id = await test.step('load the products', async () => {
    const drillId = await addDrill(request, { withEntry: true });
    await page.goto('/');
    await expect(button(page, 'Drill')).toBeVisible();
    return drillId;
  });

  await test.step('load the entries from a wrong address', async () => {
    await page.route(/\/entries\?/, (route) =>
      route.continue({ url: new URL('/api/wrong', route.request().url()).href }),
    );
    const response = page.waitForResponse(/\/entries\?|\/api\/wrong/);
    await button(page, 'Drill').click();
    expect(await (await response).json()).toMatchObject({ status: 404, title: 'Not Found' });
    await expect(message(page, entriesError)).toBeVisible();
    await expect(message(page, 'Este producto ya no existe.')).toBeHidden();
  });

  await test.step('load the entries again from the right address', async () => {
    await page.unrouteAll();
    await button(page, 'Probar de nuevo').click();
    await expect(button(page, /^Borrar lote:/)).toBeVisible();
  });

  await test.step('open a product that was deleted', async () => {
    await button(page, 'Drill').click();
    const entries = `/api/products/${id}/entries`;
    const { items } = (await (await request.get(entries)).json()) as { items: { id: number }[] };
    await request.delete(`${entries}/${items[0]!.id}`, { failOnStatusCode: true });
    await request.delete(`/api/products/${id}`, { failOnStatusCode: true });
    await button(page, 'Drill').click();
    await expect(message(page, 'Este producto ya no existe.')).toBeVisible();
    await expect(button(page, 'Probar de nuevo')).toBeHidden();
  });
});
