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

const entriesError = 'The entries could not be loaded.';
const totalError = 'The total could not be loaded.';

test('the API stops, and starts again', async ({ page, request, api }) => {
  await test.step('open a product with an entry, and stop the API', async () => {
    await addDrill(request, { withEntry: true });
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(button(page, /^Delete entry:/)).toBeVisible();
    await api.stop();
  });

  await test.step('delete the entry', async () => {
    await button(page, /^Delete entry:/).click();
    await confirmDelete(page, 'Delete this entry of “Drill”?');
    const warning = 'The entry may or may not have been deleted. You can try again.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('load the total and the entries', async () => {
    await button(page, 'Cancel').click();
    await expect(message(page, totalError)).toBeVisible();
    await expect(message(page, entriesError)).toBeVisible();
    await expect(button(page, 'Try again')).toHaveCount(2);
  });

  await test.step('open "Edit"', async () => {
    await button(page, 'Edit “Drill”').click();
    await expect(message(page, 'The product could not be loaded.')).toBeVisible();
    await button(page, 'Cancel').click();
  });

  await test.step('add an entry with a serial number', async () => {
    await button(page, 'Add entry to “Drill”').click();
    await page.getByLabel('Quantity (required)').fill('1');
    await page.getByLabel('Cost per unit (required)').fill('5');
    await page.getByLabel('Price per unit (required)').fill('9.99');
    await page.getByLabel('Serial number (optional)').fill('SN-1');
    await button(page, 'Save').click();
    const warning =
      "The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice.";
    await expect(message(page, warning)).toBeVisible();
    await expect(page.getByLabel('Quantity (required)')).toHaveValue('1');
    await expect(page.getByLabel('Cost per unit (required)')).toHaveValue('5');
    await expect(page.getByLabel('Price per unit (required)')).toHaveValue('9.99');
    await expect(page.getByLabel('Serial number (optional)')).toHaveValue('SN-1');
    await button(page, 'Cancel').click();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Delete “Drill”').click();
    await confirmDelete(page, 'Delete “Drill”?');
    const warning = 'The product may or may not have been deleted. You can try again.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('load the products', async () => {
    await button(page, 'Cancel').click();
    await expect(message(page, 'The products could not be loaded.')).toBeVisible();
  });

  await test.step('add a product', async () => {
    await button(page, 'Add product').click();
    await page.getByLabel('SKU (required)').fill('SA-1');
    await page.getByLabel('Name (required)').fill('Saw');
    await page.getByLabel('Description (optional)').fill('For wood');
    await button(page, 'Save').click();
    const warning =
      "The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice.";
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('start the API, and load the products again', async () => {
    await api.start();
    await button(page, 'Try again').click();
    await expect(page.getByRole('cell')).toHaveText(['DR-1', 'Drill', '1']);
  });

  await test.step('save what was typed', async () => {
    await expect(page.getByLabel('SKU (required)')).toHaveValue('SA-1');
    await expect(page.getByLabel('Name (required)')).toHaveValue('Saw');
    await expect(page.getByLabel('Description (optional)')).toHaveValue('For wood');
    await button(page, 'Save').click();
    await expect(message(page, '“Saw” was added.')).toBeVisible();
    await expect(page.getByRole('cell')).toHaveText(['DR-1', 'Drill', '1', 'SA-1', 'Saw', '0']);
  });
});

test("the API doesn't answer in 5 seconds", async ({ page, request }) => {
  await test.step('open a product without entries', async () => {
    await addDrill(request);
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(message(page, 'This product has no entries.')).toBeVisible();
  });

  await test.step('add an entry without a serial number, and never get the answer', async () => {
    // The request reaches the API, but the page doesn't get the answer.
    await page.route(/\/entries$/, async (route) => {
      await route.fetch();
    });
    await button(page, 'Add entry to “Drill”').click();
    await page.getByLabel('Quantity (required)').fill('3');
    await page.getByLabel('Cost per unit (required)').fill('5');
    await page.getByLabel('Price per unit (required)').fill('9.99');
    await button(page, 'Save').click();
    const warning =
      'The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first.';
    await expect(message(page, warning)).toBeVisible();
  });

  await test.step('see the entry that was added, next to what was typed', async () => {
    const cells = entriesOfDrill(page).getByRole('cell');
    await expect(cells).toHaveText(['3', '5.00', '9.99', '-', '-', '-']);
    await expect(productRow(page, 'DR-1 Drill 3')).toBeVisible();
    await expect(page.getByLabel('Quantity (required)')).toHaveValue('3');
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
    await expect(message(page, 'This product no longer exists.')).toBeHidden();
  });

  await test.step('load the entries again from the right address', async () => {
    await page.unrouteAll();
    await button(page, 'Try again').click();
    await expect(button(page, /^Delete entry:/)).toBeVisible();
  });

  await test.step('open a product that was deleted', async () => {
    await button(page, 'Drill').click();
    const entries = `/api/products/${id}/entries`;
    const { items } = (await (await request.get(entries)).json()) as { items: { id: number }[] };
    await request.delete(`${entries}/${items[0]!.id}`, { failOnStatusCode: true });
    await request.delete(`/api/products/${id}`, { failOnStatusCode: true });
    await button(page, 'Drill').click();
    await expect(message(page, 'This product no longer exists.')).toBeVisible();
    await expect(button(page, 'Try again')).toBeHidden();
  });
});
