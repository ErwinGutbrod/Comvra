# Frontend

The COMVRA web app: React, Vite and TypeScript, with its tests. API code belongs in `backend/`.

## Requirements

Node 22.22.2 or later in 22, 24.15 or later in 24, or 26 or later. For a new installation, use Node 26.

## Commands

Run them from the `frontend/` folder.

| Task                                                          | Command            |
| ------------------------------------------------------------- | ------------------ |
| Install, once after cloning and when dependencies change      | `npm ci`           |
| Start                                                         | `npm start`        |
| Build into `dist/`                                            | `npm run build`    |
| Test                                                          | `npm test`         |
| Test with coverage; the full report is `coverage/index.html`  | `npm run coverage` |
| Test the whole app, see [End-to-end tests](#end-to-end-tests) | `npm run e2e`      |
| Check lint and format                                         | `npm run check`    |
| Fix lint and format                                           | `npm run fix`      |

The app opens at `http://localhost:5173`. The start command doesn't open a browser. If the port is in use, it stops with an error.

If PowerShell blocks `npm` or `npx`, use `npm.cmd` or `npx.cmd` instead, for example `npm.cmd start`.

On Windows, stop the web app before `npm ci`. If it is running, `npm ci` can fail with `EPERM`, because Windows locks files in use.

## End-to-end tests

These tests use COMVRA as a person does, in a real browser. They build the images of the web app, the API and the migrations, and start the full app from them, with its own empty database. They are in `e2e/`, as `name.e2e.ts`.

They need Node, and Docker running. Then run these commands from the `frontend/` folder, in PowerShell or Linux:

| Task                                        | Command                                          |
| ------------------------------------------- | ------------------------------------------------ |
| Run all the tests                           | `npm run e2e`                                    |
| Run one file, for example `products.e2e.ts` | `npm run e2e products`                           |
| Open the report of the last run             | `npx playwright show-report test-results/report` |

The first run is slower, because it downloads the browser and the base images. A run after a change in the code builds the images again. The tests use free ports, and at the end they remove their containers, data and images. Docker keeps the base images and its build cache, which make the next run faster. The tests don't use your development data, `.env` or `.env.local`. The full app and the development app can keep running, also from Visual Studio. Two runs at once on the same computer aren't supported.

**Forgotten English:** every test with a page also fails if the page shows, or gives to a screen reader, a word of the list `forbiddenWords` in `e2e/test.ts`, such as "name" or "save". Don't use those words in the data of a test.

**When a test fails**, the output names the test and the step. The report also has a picture of the screen, and a trace, which is a recording of each step. For a failure on GitHub:

1. Open the page of the run, and download `e2e-report` from "Artifacts". It is kept for 7 days.
2. Extract it into a new folder.
3. Run `npx playwright show-report` with the path of that folder.

**If a run is cut off**, for example by closing the window, its containers, data and images can stay. The next run removes them and works. To remove them by hand:

```
docker compose --project-name comvra-e2e --profile app down --volumes --remove-orphans --rmi local
```

## Inventory list

The page shows the products with their price and their total quantity, "Stock" on the screen, 20 per page. A product without a price says "Sin precio"; `$ 0,00` is a real price. For a product sold by weight, the price says "por kilo" and the stock is in kilos, always with 3 decimals, such as `$ 12.500,00 por kilo` and `0,350 kg`. Up to 768 pixels wide, each product uses two lines: code and name, then price and stock. Select a product's name to see its description, its "Editar" and "Borrar" buttons, "Agregar lote" and its entries below it, and select it again to close them. Each entry has its own "Editar" and "Borrar" buttons. The page is in Argentine Spanish. Amounts, numbers and dates always use the Argentine format, such as `$ 1.250,00` and `31/12/2026`, whatever the language and the time zone of the browser. The page doesn't update by itself when someone else changes something; reload it to see new data.

| Situation               | Products                             | Entries                          |
| ----------------------- | ------------------------------------ | -------------------------------- |
| Waiting                 | Cargando productos…                  | Cargando lotes…                  |
| Nothing to show         | Todavía no hay productos.            | Este producto no tiene lotes.    |
| Error                   | No se pudieron cargar los productos. | No se pudieron cargar los lotes. |
| The product was deleted | -                                    | Este producto ya no existe.      |

After a change in the entries of a product, only that product is loaded again, with its total. If that fails, the total says "No se pudo cargar el stock.", with its own "Probar de nuevo". If someone else deleted the product, it says "Este producto ya no existe."

An error means that the API failed, or gave no valid answer within 5 seconds. To solve it in the full app, see "Run the full app" in the [README of the repository](../README.md#run-the-full-app). In the development app:

1. Start the database and the API, and apply the migrations; see [backend/README.md](../backend/README.md).
2. Open `http://localhost:5173/api/health`. "Healthy" means that the API reaches the database, but not that the migrations are applied.
3. Look at the API log, which has the reason.
4. Press "Probar de nuevo".

For example data, see "Tables" in [backend/README.md](../backend/README.md).

## Add a product

Press "Agregar producto", above the list, fill in the form and press "Guardar". The form closes, a message confirms the product, and the list goes to its page and highlights it. "Cancelar" closes the form without asking, and what you typed is lost.

| Field           | Required | Maximum or options                                    |
| --------------- | -------- | ----------------------------------------------------- |
| Código          | Yes      | 50 characters                                         |
| Nombre          | Yes      | 200 characters                                        |
| Descripción     | No       | 1,000 characters                                      |
| ¿Cómo se vende? | Yes      | "Por unidad", already chosen, or "Por peso, en kilos" |
| Precio de venta | No       | 9999999999.99, with at most 2 decimals                |

Spaces at the start and end are removed and don't count. Most emoji count as 2 characters. Only the description can have tabs and line breaks. Two products can't have the same code, and `ABC-1` is the same as `abc-1`.

The price is what the customer pays for each unit, or for each kilo if the product is sold by weight, and applies to all the stock of the product. It can't be negative. An empty field means that the product has no price, which is not the same as 0. See [how to write an amount](#how-to-write-an-amount).

An error in a field is shown below it. The other messages are:

| Message                                                                                                                        | Meaning and what to do                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se agregó “Drill”.                                                                                                             | The product was saved. If the list can't be loaded, only the list failed: press "Probar de nuevo".                                                                          |
| No sabemos si el producto se guardó. Podés guardar de nuevo: como el código no se puede repetir, no se va a agregar dos veces. | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and save again, or press "Cancelar" to load the list again. |
| Ya hay un producto con este código. Puede que se haya guardado en tu intento anterior.                                         | It follows the previous message. Press "Cancelar" and look for the product in the list.                                                                                     |
| El producto no se guardó. Revisá los datos y probá de nuevo.                                                                   | The API rejected the product without naming a field. If the values are right, look at the API's answer in the browser's developer tools.                                    |

## Edit a product

Select the product's name and press "Editar", below its description. The form opens above the list with the values that are saved now, which can be newer than the ones in the list. The fields, their rules and "Guardar" and "Cancelar" work as in [Add a product](#add-a-product). Empty the price to remove it. The total quantity can't be changed here. While a form is open, every button that opens another one is hidden.

How the product is sold can change only while it has no entries, and entries with quantity 0 also count. A price per unit isn't a price per kilo, so choosing the other option empties the price, and a text below it says so. Choosing the saved option again brings the saved price back.

The last save wins, without a warning: if someone else changes the product while your form is open, your save replaces their code, name, description, price and how it is sold.

| Message                                                                                                                                                                   | Meaning and what to do                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| No se pudo cargar el producto.                                                                                                                                            | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Probar de nuevo". |
| Este producto ya no existe.                                                                                                                                               | It was deleted. Press "Cancelar" to load the list again.                                                                                     |
| Se guardaron los cambios de “Drill”.                                                                                                                                      | The changes were saved. If the list can't be loaded, only the list failed: press "Probar de nuevo".                                          |
| No sabemos si los cambios se guardaron. Podés guardarlos de nuevo.                                                                                                        | The API failed, or gave no valid answer within 5 seconds. Check the API and save again, or press "Cancelar" to load the list again.          |
| Este producto ya no existe, así que no se pueden guardar los cambios.                                                                                                     | It was deleted while the form was open. Copy what you need, and press "Cancelar" to load the list again.                                     |
| Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo. / Borramos el precio de este campo porque era por kilo. Escribí el precio por unidad. | You chose the other option of "¿Cómo se vende?". Write the new price, or leave the field empty. Nothing is saved until you press "Guardar".  |
| No se puede cambiar cómo se vende porque este producto tiene lotes. Los lotes con cantidad 0 también cuentan. Borrá los lotes o agregá otro producto.                     | Nothing was saved. Choose the other option again to save the rest, or press "Cancelar" to load the list again, and delete the entries first. |
| Los cambios no se guardaron. Revisá los datos y probá de nuevo.                                                                                                           | The API rejected the changes without naming a field. If the values are right, look at the API's answer in the browser's developer tools.     |

## Delete a product

1. Select the product's name and press "Borrar", next to "Editar". A panel opens above the list and asks you to confirm.
2. Press "Borrar" in the panel. The panel closes, a message confirms it, and the list loads again without the product. "Cancelar" closes the panel and deletes nothing.

This can't be undone. Only a product without inventory entries can be deleted, and entries with quantity 0 also count. While the panel is open, every button that opens a form is hidden.

| Message                                                                                        | Meaning and what to do                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se borró “Drill”.                                                                              | If the list can't be loaded, only the list failed: press "Probar de nuevo".                                                                                                           |
| “Drill” ya no existe.                                                                          | It was already deleted, by someone else or by your earlier attempt. There is nothing to do.                                                                                           |
| Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan. | Nothing was deleted. Press "Cancelar" to load the list again.                                                                                                                         |
| No sabemos si el producto se borró. Podés probar de nuevo.                                     | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Borrar" again, or press "Cancelar" to load the list again. |
| El producto no se borró.                                                                       | The API rejected the request. Look at its answer in the browser's developer tools.                                                                                                    |

## How to write an amount

In the price of a product and in the cost of an entry, a comma and a point both mean decimals: `12,50` and `12.50` are the same. There can be 2 decimals at most. Neither "$" nor thousands separators are accepted, so write `1250`, not `$ 1250`, `1.250` or `1,250`. An amount copied from the list has "$", and can have separators.

## How to write a weight

The quantity of an entry by weight is in kilos, with 3 decimals at most. A comma always means decimals: `0,350` and `0,35` are 350 grams, and `1,250` is a kilo and 250 grams. Grams aren't accepted: `350` is 350 kilos.

| Typed                                            | Result                                                        |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `12`, `12,5`, `1,250`, `1250`                    | Accepted                                                      |
| `12.5`, `1.25`                                   | Accepted: a point with 1 or 2 decimals is the same as a comma |
| `0.350`                                          | Accepted: after a single 0, a point can also have 3 decimals  |
| `1.250`, `12.500`                                | Rejected: it could be 1,250 or 1250 kilos                     |
| `1.250,5`, `1,2505`, `0,350 kg`, `350 g`, `,350` | Rejected                                                      |

## Manage the entries of a product

An entry, "lote" on the screen, is a batch, a variant or a unit of a product, with its own quantity and cost. The price, and whether it is sold by unit or by weight, belong to the product. Select the product's name to see its entries.

- **Add:** press "Agregar lote", fill in the form above the list and press "Guardar".
- **Edit:** press "Editar" in the row of the entry. The form opens with the values that are saved now. The last save wins, without a warning.
- **Delete:** press "Borrar" in the row of the entry, check its values, and press "Borrar" in the panel. This can't be undone.

Then the product stays open, a message next to "Agregar lote" confirms the change, and the total is loaded again. An entry that was added or changed is highlighted, on the page where it is now. If the product was closed meanwhile, the message is above the list. "Cancelar" closes the form without asking, and what you typed is lost.

| Field                                   | Required | Rule                                                                                                                          |
| --------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Cantidad, by unit                       | Yes      | Whole number from 0 to 2147483647. With a serial number, only 0 or 1                                                          |
| Cantidad en kilos, by weight            | Yes      | From 0 to 999999.999, with at most 3 decimals, also with a serial number. See [how to write a weight](#how-to-write-a-weight) |
| Costo por unidad, or por kilo by weight | Yes      | From 0 to 9999999999.99, with at most 2 decimals                                                                              |
| Vencimiento                             | No       | Day, month and year, from 1900 to 9999. It can be in the past                                                                 |
| Número de serie                         | No       | 100 characters. It can't be repeated in the product, and `SN-1` is the same as `sn-1`                                         |
| Ubicación                               | No       | 100 characters                                                                                                                |

The expiry date is a text field, and always day, month and year. `31/12/2026`, `5/1/2027`, `05-01-2027`, `05.01.2027` and `05012027` are accepted. A year with 2 digits, another order such as `2027-01-05`, and a date that doesn't exist are rejected.

An entry with quantity 0 stays in the list, keeps its serial number, and prevents the deletion of its product.

An error in a field is shown below it. The other messages are:

| Message                                                                                                                                           | Meaning and what to do                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Se agregó el lote a “Drill”. / Se guardaron los cambios del lote de “Drill”. / Se borró el lote de “Drill”.                                       | The change was saved. If the total or the entries can't be loaded, only that failed: press "Probar de nuevo".                                                                                                                                                         |
| No se pudo cargar el lote.                                                                                                                        | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Probar de nuevo".                                                                                                                          |
| Este lote ya no existe. / Este producto ya no existe.                                                                                             | It was deleted before the form opened. Press "Cancelar" to load the entries and the total again.                                                                                                                                                                      |
| Este lote de “Drill” ya no existe. / “Drill” ya no existe.                                                                                        | It was already deleted, by someone else or by your earlier attempt. There is nothing to do.                                                                                                                                                                           |
| Este lote ya no existe, así que no se pueden guardar los cambios. / Este producto ya no existe, así que no se puede guardar el lote.              | It was deleted while the form was open. Copy what you need, and press "Cancelar".                                                                                                                                                                                     |
| No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto.                            | There was no clear answer from the API, and the entry has no serial number. If the product is open, its entries and total are loaded again: look for the entry there. If it is there, press "Cancelar". If the API was slow, reload the page to see the final result. |
| No sabemos si el lote se agregó. Podés guardar de nuevo: con el mismo número de serie, no se va a agregar dos veces.                              | There was no clear answer from the API. Check the API and save again.                                                                                                                                                                                                 |
| Este producto ya tiene un lote con este número de serie. Puede que se haya guardado en tu intento anterior.                                       | It follows the previous message. Press "Cancelar" and look for the entry.                                                                                                                                                                                             |
| No sabemos si los cambios se guardaron. Podés guardarlos de nuevo. / No sabemos si el lote se borró. Podés probar de nuevo.                       | There was no clear answer from the API. Check the API and try again, or press "Cancelar" to load the entries and the total again.                                                                                                                                     |
| El lote no se guardó porque cambió cómo se vende este producto. Cancelá y probá de nuevo.                                                         | Someone changed how the product is sold while the form was open. Nothing was saved. Press "Cancelar" to load the product again, and open a new form.                                                                                                                  |
| El lote no se guardó. Revisá los datos y probá de nuevo. / Los cambios no se guardaron. Revisá los datos y probá de nuevo. / El lote no se borró. | The API rejected the request without naming a field. Look at its answer in the browser's developer tools.                                                                                                                                                             |

## Settings

| Variable  | Default                 | Rules                                                                                                                                                                                                                                                                                                        |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `API_URL` | `http://localhost:5080` | Read when the app starts. The environment has priority over `frontend/.env.local`, which has priority over the default. A value that is empty, or isn't a valid `http://` or `https://` address, stops the start command with an error that names `API_URL`. An empty value never falls back to the default. |

To change it, run `cp .env.example .env.local`, which works in PowerShell and Linux, edit the copy and restart the app.

The browser calls `/api/...` on the app's own address, and the development server removes `/api` and forwards the rest to `API_URL`. In the image, nginx has the same rule.

The image also has a setting named `API_URL`, with other rules. The root `compose.yaml` sets it for the full app, and `deploy/base/web.yaml` for the local cluster, so you only need it to run the image in another way:

| Variable  | Default        | Rules                                                                                                                                                                                                                                                                                    |
| --------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL` | None, required | Read when the container starts, so another address doesn't need another build. It is `http://` and a host, with an optional port, and without a path or a final slash, for example `http://api:8080`. A value that is missing or wrong stops the container, and its log names `API_URL`. |

Never put secrets in variables that start with `VITE_`: Vite copies them into the public JavaScript.
