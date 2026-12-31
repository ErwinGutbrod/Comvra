import { addDrill, button, confirmDelete, expect, message, productRow, test } from './test.ts';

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

test('add a product by weight', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Agregar producto').click();
  await expect(
    page.getByRole('radiogroup', { name: '¿Cómo se vende?', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Por unidad', { exact: true })).toBeChecked();
  await page.getByLabel('Código (obligatorio)').fill('DR-1');
  await page.getByLabel('Nombre (obligatorio)').fill('Drill');
  await page.getByLabel('Por peso, en kilos', { exact: true }).check();
  await page.getByLabel('Precio de venta por kilo (opcional)').fill('12500');
  await button(page, 'Guardar').click();
  await expect(message(page, 'Se agregó “Drill”.')).toBeVisible();

  await page.reload();
  await expect(productRow(page, 'DR-1 Drill $ 12.500,00 por kilo 0,000 kg')).toBeVisible();
  await button(page, 'Drill').click();
  await button(page, 'Editar “Drill”').click();
  await expect(page.getByLabel('Por peso, en kilos', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Precio de venta por kilo (opcional)')).toHaveValue('12500,00');
});

test('change how a product is sold with only the keyboard', async ({ page, request }) => {
  const id = await addDrill(request);
  const data = { sku: 'DR-1', name: 'Drill', description: null, measure: 'unit', price: 3000 };
  await request.put(`/api/products/${id}`, { failOnStatusCode: true, data });
  const byUnit = page.getByRole('radio', { name: 'Por unidad', exact: true });
  const byWeight = page.getByRole('radio', { name: 'Por peso, en kilos', exact: true });
  const price = page.getByLabel(/^Precio de venta/);
  const hint = 'Solo se puede cambiar si el producto no tiene lotes.';
  const perKilo =
    'Lo que le cobrás al cliente por cada kilo. Si todavía no lo sabés, dejá el campo vacío.';
  const erased =
    'Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo.';

  await test.step('reach the chosen option', async () => {
    await page.goto('/');
    await button(page, 'Drill').focus();
    await page.keyboard.press('Enter');
    await button(page, 'Editar “Drill”').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Código (obligatorio)')).toBeFocused();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
    }
    await expect(byUnit).toBeFocused();
    await expect(byUnit).toHaveAccessibleDescription(hint);
  });

  await test.step('choose the other one, which erases the price and says it', async () => {
    await page.keyboard.press('ArrowDown');
    await expect(byWeight).toBeFocused();
    await expect(byWeight).toBeChecked();
    await expect(byWeight).toHaveAccessibleDescription(hint);
    await expect(price).toHaveValue('');
    await expect(message(page, erased)).toBeVisible();
    await expect(page.getByRole('status')).toHaveText(erased);
    await expect(price).toHaveAccessibleDescription(`${perKilo} ${erased}`);
  });

  await test.step('go back, which brings the saved price', async () => {
    await page.keyboard.press('ArrowUp');
    await expect(byUnit).toBeChecked();
    await expect(price).toHaveValue('3000,00');
    await expect(message(page, erased)).toBeHidden();
  });

  await test.step('save the other one with its new price', async () => {
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    await expect(price).toBeFocused();
    await page.keyboard.type('12500');
    await page.keyboard.press('Enter');
    await expect(message(page, 'Se guardaron los cambios de “Drill”.')).toBeVisible();
    await expect(productRow(page, 'DR-1 Drill $ 12.500,00 por kilo 0,000 kg')).toBeVisible();
  });

  await test.step('erase the price per kilo when it changes back', async () => {
    await button(page, 'Drill').click();
    await button(page, 'Editar “Drill”').click();
    await expect(price).toHaveValue('12500,00');
    await byWeight.focus();
    await page.keyboard.press('ArrowUp');
    const text =
      'Borramos el precio de este campo porque era por kilo. Escribí el precio por unidad.';
    await expect(message(page, text)).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(productRow(page, 'DR-1 Drill Sin precio 0')).toBeVisible();
  });
});
