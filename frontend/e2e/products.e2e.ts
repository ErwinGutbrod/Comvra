import { button, confirmDelete, expect, message, test } from './test.ts';

test('add, edit and delete a product', async ({ page }) => {
  const cells = page.getByRole('cell');

  await test.step('open the empty list', async () => {
    await page.goto('/');
    await expect(page).toHaveTitle('COMVRA');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('COMVRA');
    await expect(message(page, 'There are no products yet.')).toBeVisible();
  });

  await test.step('add the product', async () => {
    await button(page, 'Add product').click();
    await page.getByLabel('SKU (required)').fill('DR-1');
    await page.getByLabel('Name (required)').fill('Drill');
    await page.getByLabel('Description (optional)').fill('With two batteries');
    await button(page, 'Save').click();
    await expect(message(page, '“Drill” was added.')).toBeVisible();
    await expect(cells).toHaveText(['DR-1', 'Drill', '0']);
  });

  await test.step('see the added product after reloading the page', async () => {
    await page.reload();
    await expect(cells).toHaveText(['DR-1', 'Drill', '0']);
    await button(page, 'Drill').click();
    await expect(message(page, 'With two batteries')).toBeVisible();
  });

  await test.step('edit the product', async () => {
    await button(page, 'Edit “Drill”').click();
    await expect(page.getByLabel('SKU (required)')).toHaveValue('DR-1');
    await expect(page.getByLabel('Name (required)')).toHaveValue('Drill');
    await expect(page.getByLabel('Description (optional)')).toHaveValue('With two batteries');
    await page.getByLabel('SKU (required)').fill('HD-2');
    await page.getByLabel('Name (required)').fill('Hammer drill');
    await page.getByLabel('Description (optional)').fill('With a case');
    await button(page, 'Save').click();
    await expect(message(page, '“Hammer drill” was saved.')).toBeVisible();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', '0']);
  });

  await test.step('see the edited product after reloading the page', async () => {
    await page.reload();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', '0']);
    await button(page, 'Hammer drill').click();
    await expect(message(page, 'With a case')).toBeVisible();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Delete “Hammer drill”').click();
    await confirmDelete(page, 'Delete “Hammer drill”?');
    await expect(message(page, '“Hammer drill” was deleted.')).toBeVisible();
    await expect(message(page, 'There are no products yet.')).toBeVisible();
  });

  await test.step('see the empty list after reloading the page', async () => {
    await page.reload();
    await expect(message(page, 'There are no products yet.')).toBeVisible();
  });
});
