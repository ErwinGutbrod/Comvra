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

test('add, edit and delete an entry', async ({ page, request }) => {
  const cells = entriesOfDrill(page).getByRole('cell');
  const added = ['5', '$ 12,50', '05/01/2027', '-', 'Shelf A', 'EditarBorrar'];
  const edited = ['1', '$ 13,75', '-', 'SN-1', 'Shelf B', 'EditarBorrar'];

  let id = 0;

  await test.step('open a product without entries', async () => {
    id = await addDrill(request);
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(message(page, 'Este producto no tiene lotes.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill Sin precio 0')).toBeVisible();
  });

  await test.step('add the entry', async () => {
    await button(page, 'Agregar lote a “Drill”').click();
    await page.getByLabel('Cantidad (obligatoria)').fill('5');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('12,5');
    const expiryDate = page.getByLabel('Vencimiento (opcional)');
    // Not a date field of the browser, which would show it as month/day/year.
    await expect(expiryDate).toHaveJSProperty('type', 'text');
    await expiryDate.fill('05/01/2027');
    await page.getByLabel('Ubicación (opcional)').fill('Shelf A');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se agregó el lote a “Drill”.')).toBeVisible();
    await expect(cells).toHaveText(added);
    await expect(productRow(page, 'DR-1 Drill Sin precio 5')).toBeVisible();
  });

  await test.step('save the date as 5 January', async () => {
    const response = await request.get(`/api/products/${id}/entries`);
    expect(await response.json()).toMatchObject({ items: [{ expiryDate: '2027-01-05' }] });
  });

  await test.step('see the added entry after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(cells).toHaveText(added);
    await expect(productRow(page, 'DR-1 Drill Sin precio 5')).toBeVisible();
  });

  await test.step('edit the entry', async () => {
    await button(page, /^Editar lote:/).click();
    await expect(page.getByLabel('Cantidad (obligatoria)')).toHaveValue('5');
    await expect(page.getByLabel('Costo por unidad (obligatorio)')).toHaveValue('12,50');
    await expect(page.getByLabel('Vencimiento (opcional)')).toHaveValue('05/01/2027');
    await expect(page.getByLabel('Ubicación (opcional)')).toHaveValue('Shelf A');
    await page.getByLabel('Cantidad (obligatoria)').fill('1');
    await page.getByLabel('Costo por unidad (obligatorio)').fill('13.75');
    await page.getByLabel('Vencimiento (opcional)').fill('');
    await page.getByLabel('Número de serie (opcional)').fill('SN-1');
    await page.getByLabel('Ubicación (opcional)').fill('Shelf B');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se guardaron los cambios del lote de “Drill”.')).toBeVisible();
    await expect(cells).toHaveText(edited);
    await expect(productRow(page, 'DR-1 Drill Sin precio 1')).toBeVisible();
  });

  await test.step('see the edited entry after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(cells).toHaveText(edited);
    await expect(productRow(page, 'DR-1 Drill Sin precio 1')).toBeVisible();
  });

  await test.step('delete the entry', async () => {
    await button(page, /^Borrar lote:/).click();
    await confirmDelete(page, '¿Querés borrar este lote de “Drill”?');
    await expect(message(page, 'Se borró el lote de “Drill”.')).toBeVisible();
    await expect(message(page, 'Este producto no tiene lotes.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill Sin precio 0')).toBeVisible();
  });

  await test.step('see no entries after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(message(page, 'Este producto no tiene lotes.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill Sin precio 0')).toBeVisible();
  });
});

test('delete a product only after its entries', async ({ page, request }) => {
  await test.step('open a product with an entry', async () => {
    await addDrill(request, { withEntry: true });
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(productRow(page, 'DR-1 Drill Sin precio 1')).toBeVisible();
  });

  await test.step("say why the product can't be deleted", async () => {
    await button(page, 'Borrar “Drill”').click();
    await confirmDelete(page, '¿Querés borrar “Drill”?');
    const reason =
      'Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.';
    await expect(message(page, reason)).toBeVisible();
    await page.reload();
    await expect(productRow(page, 'DR-1 Drill Sin precio 1')).toBeVisible();
  });

  await test.step('delete the entry', async () => {
    await button(page, 'Drill').click();
    await button(page, /^Borrar lote:/).click();
    await confirmDelete(page, '¿Querés borrar este lote de “Drill”?');
    await expect(message(page, 'Se borró el lote de “Drill”.')).toBeVisible();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Borrar “Drill”').click();
    await confirmDelete(page, '¿Querés borrar “Drill”?');
    await expect(message(page, 'Se borró “Drill”.')).toBeVisible();
    await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
    await page.reload();
    await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
  });
});

test('change the price of a product with 3 entries once', async ({ page, request }) => {
  const id = await addDrill(request);
  const address = `/api/products/${id}/entries`;
  for (const [quantity, cost] of [
    [1, 10],
    [2, 20.5],
    [0, 0],
  ]) {
    await request.post(address, { failOnStatusCode: true, data: { quantity, cost } });
  }
  const before: unknown = await (await request.get(address)).json();
  expect(before).toMatchObject({ totalCount: 3 });

  await page.goto('/');
  await button(page, 'Drill').click();
  await button(page, 'Editar “Drill”').click();
  await page.getByLabel('Precio de venta (opcional)').fill('99,90');
  await button(page, 'Guardar').click();
  await expect(message(page, 'Se guardaron los cambios de “Drill”.')).toBeVisible();
  await expect(productRow(page, 'DR-1 Drill $ 99,90 3')).toBeVisible();

  const after: unknown = await (await request.get(address)).json();
  expect(after).toEqual(before);
  expect(JSON.stringify(after)).not.toContain('price');
});
