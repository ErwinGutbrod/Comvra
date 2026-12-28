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
  const added = ['5', '12.50', '1,250.00', '12/31/2030', '-', 'Shelf A', 'EditDelete'];
  const edited = ['1', '13.75', '20.00', '-', 'SN-1', 'Shelf B', 'EditDelete'];

  await test.step('open a product without entries', async () => {
    await addDrill(request);
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(message(page, 'This product has no entries.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill 0')).toBeVisible();
  });

  await test.step('add the entry', async () => {
    await button(page, 'Add entry to “Drill”').click();
    await page.getByLabel('Quantity (required)').fill('5');
    await page.getByLabel('Cost per unit (required)').fill('12.5');
    await page.getByLabel('Price per unit (required)').fill('1250');
    await page.getByLabel('Expiry date (optional)').fill('2030-12-31');
    await page.getByLabel('Location (optional)').fill('Shelf A');
    await button(page, 'Save').click();
    await expect(message(page, 'The entry was added to “Drill”.')).toBeVisible();
    await expect(cells).toHaveText(added);
    await expect(productRow(page, 'DR-1 Drill 5')).toBeVisible();
  });

  await test.step('see the added entry after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(cells).toHaveText(added);
    await expect(productRow(page, 'DR-1 Drill 5')).toBeVisible();
  });

  await test.step('edit the entry', async () => {
    await button(page, /^Edit entry:/).click();
    await expect(page.getByLabel('Quantity (required)')).toHaveValue('5');
    await expect(page.getByLabel('Cost per unit (required)')).toHaveValue('12.50');
    await expect(page.getByLabel('Price per unit (required)')).toHaveValue('1250.00');
    await expect(page.getByLabel('Expiry date (optional)')).toHaveValue('2030-12-31');
    await expect(page.getByLabel('Location (optional)')).toHaveValue('Shelf A');
    await page.getByLabel('Quantity (required)').fill('1');
    await page.getByLabel('Cost per unit (required)').fill('13.75');
    await page.getByLabel('Price per unit (required)').fill('20');
    await page.getByLabel('Expiry date (optional)').fill('');
    await page.getByLabel('Serial number (optional)').fill('SN-1');
    await page.getByLabel('Location (optional)').fill('Shelf B');
    await button(page, 'Save').click();
    await expect(message(page, 'The entry of “Drill” was saved.')).toBeVisible();
    await expect(cells).toHaveText(edited);
    await expect(productRow(page, 'DR-1 Drill 1')).toBeVisible();
  });

  await test.step('see the edited entry after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(cells).toHaveText(edited);
    await expect(productRow(page, 'DR-1 Drill 1')).toBeVisible();
  });

  await test.step('delete the entry', async () => {
    await button(page, /^Delete entry:/).click();
    await confirmDelete(page, 'Delete this entry of “Drill”?');
    await expect(message(page, 'The entry of “Drill” was deleted.')).toBeVisible();
    await expect(message(page, 'This product has no entries.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill 0')).toBeVisible();
  });

  await test.step('see no entries after reloading the page', async () => {
    await page.reload();
    await button(page, 'Drill').click();
    await expect(message(page, 'This product has no entries.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill 0')).toBeVisible();
  });
});

test('delete a product only after its entries', async ({ page, request }) => {
  await test.step('open a product with an entry', async () => {
    await addDrill(request, { withEntry: true });
    await page.goto('/');
    await button(page, 'Drill').click();
    await expect(productRow(page, 'DR-1 Drill 1')).toBeVisible();
  });

  await test.step("say why the product can't be deleted", async () => {
    await button(page, 'Delete “Drill”').click();
    await confirmDelete(page, 'Delete “Drill”?');
    const reason =
      "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count.";
    await expect(message(page, reason)).toBeVisible();
    await page.reload();
    await expect(productRow(page, 'DR-1 Drill 1')).toBeVisible();
  });

  await test.step('delete the entry', async () => {
    await button(page, 'Drill').click();
    await button(page, /^Delete entry:/).click();
    await confirmDelete(page, 'Delete this entry of “Drill”?');
    await expect(message(page, 'The entry of “Drill” was deleted.')).toBeVisible();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Delete “Drill”').click();
    await confirmDelete(page, 'Delete “Drill”?');
    await expect(message(page, '“Drill” was deleted.')).toBeVisible();
    await expect(message(page, 'There are no products yet.')).toBeVisible();
    await page.reload();
    await expect(message(page, 'There are no products yet.')).toBeVisible();
  });
});
