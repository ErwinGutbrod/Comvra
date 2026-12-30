import { button, confirmDelete, expect, message, test } from './test.ts';

test('add, edit and delete a product', async ({ page }) => {
  const cells = page.getByRole('cell');

  await test.step('open the empty list', async () => {
    await page.goto('/');
    await expect(page).toHaveTitle('COMVRA');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('COMVRA');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-AR');
    // No other element has another language.
    await expect(page.locator('[lang]')).toHaveCount(1);
    await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
  });

  await test.step('add the product', async () => {
    await button(page, 'Agregar producto').click();
    await page.getByLabel('Código (obligatorio)').fill('DR-1');
    await page.getByLabel('Nombre (obligatorio)').fill('Drill');
    await page.getByLabel('Descripción (opcional)').fill('With two batteries');
    await page.getByLabel('Precio de venta (opcional)').fill('1250,50');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se agregó “Drill”.')).toBeVisible();
    await expect(cells).toHaveText(['DR-1', 'Drill', '$ 1.250,50', '0']);
  });

  await test.step('see the added product after reloading the page', async () => {
    await page.reload();
    await expect(cells).toHaveText(['DR-1', 'Drill', '$ 1.250,50', '0']);
    await button(page, 'Drill').click();
    await expect(message(page, 'With two batteries')).toBeVisible();
  });

  await test.step('edit the product', async () => {
    await button(page, 'Editar “Drill”').click();
    await expect(page.getByLabel('Código (obligatorio)')).toHaveValue('DR-1');
    await expect(page.getByLabel('Nombre (obligatorio)')).toHaveValue('Drill');
    await expect(page.getByLabel('Descripción (opcional)')).toHaveValue('With two batteries');
    await expect(page.getByLabel('Precio de venta (opcional)')).toHaveValue('1250,50');
    await page.getByLabel('Código (obligatorio)').fill('HD-2');
    await page.getByLabel('Nombre (obligatorio)').fill('Hammer drill');
    await page.getByLabel('Descripción (opcional)').fill('With a case');
    await page.getByLabel('Precio de venta (opcional)').fill('20');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se guardaron los cambios de “Hammer drill”.')).toBeVisible();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', '$ 20,00', '0']);
  });

  await test.step('see the edited product after reloading the page', async () => {
    await page.reload();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', '$ 20,00', '0']);
    await button(page, 'Hammer drill').click();
    await expect(message(page, 'With a case')).toBeVisible();
  });

  await test.step('remove the price', async () => {
    await button(page, 'Editar “Hammer drill”').click();
    await expect(page.getByLabel('Precio de venta (opcional)')).toHaveValue('20,00');
    await page.getByLabel('Precio de venta (opcional)').fill('');
    await button(page, 'Guardar').click();
    await expect(message(page, 'Se guardaron los cambios de “Hammer drill”.')).toBeVisible();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', 'Sin precio', '0']);
  });

  await test.step('see no price after reloading the page', async () => {
    await page.reload();
    await expect(cells).toHaveText(['HD-2', 'Hammer drill', 'Sin precio', '0']);
    await button(page, 'Hammer drill').click();
  });

  await test.step('delete the product', async () => {
    await button(page, 'Borrar “Hammer drill”').click();
    await confirmDelete(page, '¿Querés borrar “Hammer drill”?');
    await expect(message(page, 'Se borró “Hammer drill”.')).toBeVisible();
    await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
  });

  await test.step('see the empty list after reloading the page', async () => {
    await page.reload();
    await expect(message(page, 'Todavía no hay productos.')).toBeVisible();
  });
});
