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

**When a test fails**, the output names the test and the step. The report also has a picture of the screen, and a trace, which is a recording of each step. For a failure on GitHub:

1. Open the page of the run, and download `e2e-report` from "Artifacts". It is kept for 7 days.
2. Extract it into a new folder.
3. Run `npx playwright show-report` with the path of that folder.

**If a run is cut off**, for example by closing the window, its containers, data and images can stay. The next run removes them and works. To remove them by hand:

```
docker compose --project-name comvra-e2e --profile app down --volumes --remove-orphans --rmi local
```

## Inventory list

The page shows the products with their total quantity, 20 per page. Select a product's name to see its description, its "Edit" and "Delete" buttons, "Add entry" and its entries below it, and select it again to close them. Each entry has its own "Edit" and "Delete" buttons. Numbers and dates use the format of the browser's language. The page doesn't update by itself when someone else changes something; reload it to see new data.

| Situation               | Products                          | Entries                          |
| ----------------------- | --------------------------------- | -------------------------------- |
| Waiting                 | Loading products…                 | Loading entries…                 |
| Nothing to show         | There are no products yet.        | This product has no entries.     |
| Error                   | The products could not be loaded. | The entries could not be loaded. |
| The product was deleted | -                                 | This product no longer exists.   |

After a change in the entries of a product, only its total is loaded again. If that fails, the total says "The total could not be loaded.", with its own "Try again". If someone else deleted the product, it says "This product no longer exists."

An error means that the API failed, or gave no valid answer within 5 seconds. To solve it in the full app, see "Run the full app" in the [README of the repository](../README.md#run-the-full-app). In the development app:

1. Start the database and the API, and apply the migrations; see [backend/README.md](../backend/README.md).
2. Open `http://localhost:5173/api/health`. "Healthy" means that the API reaches the database, but not that the migrations are applied.
3. Look at the API log, which has the reason.
4. Press "Try again".

For example data, see "Tables" in [backend/README.md](../backend/README.md).

## Add a product

Press "Add product", above the list, fill in the form and press "Save". The form closes, a message confirms the product, and the list goes to its page and highlights it. "Cancel" closes the form without asking, and what you typed is lost.

| Field       | Required | Maximum          |
| ----------- | -------- | ---------------- |
| SKU         | Yes      | 50 characters    |
| Name        | Yes      | 200 characters   |
| Description | No       | 1,000 characters |

Spaces at the start and end are removed and don't count. Most emoji count as 2 characters. Only the description can have tabs and line breaks. Two products can't have the same SKU, and `ABC-1` is the same as `abc-1`.

An error in a field is shown below it. The other messages are:

| Message                                                                                                              | Meaning and what to do                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “Drill” was added.                                                                                                   | The product was saved. If the list can't be loaded, only the list failed: press "Try again".                                                                              |
| The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice. | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and save again, or press "Cancel" to load the list again. |
| A product with this SKU already exists. Your earlier attempt may have saved it.                                      | It follows the previous message. Press "Cancel" and look for the product in the list.                                                                                     |
| The product was not saved. Check the values and try again.                                                           | The API rejected the product without naming a field. If the values are right, look at the API's answer in the browser's developer tools.                                  |

## Edit a product

Select the product's name and press "Edit", below its description. The form opens above the list with the values that are saved now, which can be newer than the ones in the list. The fields, their rules and "Save" and "Cancel" work as in [Add a product](#add-a-product). The total quantity can't be changed here. While a form is open, every button that opens another one is hidden.

The last save wins, without a warning: if someone else changes the product while your form is open, your save replaces their SKU, name and description.

| Message                                                              | Meaning and what to do                                                                                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| The product could not be loaded.                                     | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Try again".   |
| This product no longer exists.                                       | It was deleted. Press "Cancel" to load the list again.                                                                                   |
| “Drill” was saved.                                                   | The changes were saved. If the list can't be loaded, only the list failed: press "Try again".                                            |
| The changes may or may not have been saved. You can save them again. | The API failed, or gave no valid answer within 5 seconds. Check the API and save again, or press "Cancel" to load the list again.        |
| This product no longer exists, so the changes can't be saved.        | It was deleted while the form was open. Copy what you need, and press "Cancel" to load the list again.                                   |
| The changes were not saved. Check the values and try again.          | The API rejected the changes without naming a field. If the values are right, look at the API's answer in the browser's developer tools. |

## Delete a product

1. Select the product's name and press "Delete", next to "Edit". A panel opens above the list and asks you to confirm.
2. Press "Delete" in the panel. The panel closes, a message confirms it, and the list loads again without the product. "Cancel" closes the panel and deletes nothing.

This can't be undone. Only a product without inventory entries can be deleted, and entries with quantity 0 also count. While the panel is open, every button that opens a form is hidden.

| Message                                                                                             | Meaning and what to do                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| “Drill” was deleted.                                                                                | If the list can't be loaded, only the list failed: press "Try again".                                                                                                               |
| “Drill” no longer exists.                                                                           | It was already deleted, by someone else or by your earlier attempt. There is nothing to do.                                                                                         |
| This product can't be deleted because it has inventory entries. Entries with quantity 0 also count. | Nothing was deleted. Press "Cancel" to load the list again.                                                                                                                         |
| The product may or may not have been deleted. You can try again.                                    | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Delete" again, or press "Cancel" to load the list again. |
| The product was not deleted.                                                                        | The API rejected the request. Look at its answer in the browser's developer tools.                                                                                                  |

## Manage the entries of a product

An entry is a batch, a variant or a unit of a product, with its own quantity, cost and price. Select the product's name to see its entries.

- **Add:** press "Add entry", fill in the form above the list and press "Save".
- **Edit:** press "Edit" in the row of the entry. The form opens with the values that are saved now. The last save wins, without a warning.
- **Delete:** press "Delete" in the row of the entry, check its values, and press "Delete" in the panel. This can't be undone.

Then the product stays open, a message next to "Add entry" confirms the change, and the total is loaded again. An entry that was added or changed is highlighted, on the page where it is now. If the product was closed meanwhile, the message is above the list. "Cancel" closes the form without asking, and what you typed is lost.

| Field          | Required | Rule                                                                                  |
| -------------- | -------- | ------------------------------------------------------------------------------------- |
| Quantity       | Yes      | Whole number from 0 to 2147483647. With a serial number, only 0 or 1                  |
| Cost per unit  | Yes      | From 0 to 9999999999.99, with at most 2 decimals                                      |
| Price per unit | Yes      | As the cost                                                                           |
| Expiry date    | No       | A complete date from the year 1900 to 9999. It can be in the past                     |
| Serial number  | No       | 100 characters. It can't be repeated in the product, and `SN-1` is the same as `sn-1` |
| Location       | No       | 100 characters                                                                        |

In the cost and the price, a comma and a point both mean decimals, whatever the language of the browser: `12,50` and `12.50` are the same. Thousands separators are never accepted, so write `1250`, not `1.250` or `1,250`. An amount copied from the list can have them.

An entry with quantity 0 stays in the list, keeps its serial number, and prevents the deletion of its product.

An error in a field is shown below it. The other messages are:

| Message                                                                                                                                             | Meaning and what to do                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The entry was added to “Drill”. / The entry of “Drill” was saved. / The entry of “Drill” was deleted.                                               | The change was saved. If the total or the entries can't be loaded, only that failed: press "Try again".                                                                                                                                                             |
| The entry could not be loaded.                                                                                                                      | The API failed, or gave no valid answer within 5 seconds. Check the API as in [Inventory list](#inventory-list) and press "Try again".                                                                                                                              |
| This entry no longer exists. / This product no longer exists.                                                                                       | It was deleted before the form opened. Press "Cancel" to load the entries and the total again.                                                                                                                                                                      |
| This entry of “Drill” no longer exists. / “Drill” no longer exists.                                                                                 | It was already deleted, by someone else or by your earlier attempt. There is nothing to do.                                                                                                                                                                         |
| This entry no longer exists, so the values can't be saved. / This product no longer exists, so the values can't be saved.                           | It was deleted while the form was open. Copy what you need, and press "Cancel".                                                                                                                                                                                     |
| The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first.                                    | There was no clear answer from the API, and the entry has no serial number. If the product is open, its entries and total are loaded again: look for the entry there. If it is there, press "Cancel". If the API was slow, reload the page to see the final result. |
| The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice.                                 | There was no clear answer from the API. Check the API and save again.                                                                                                                                                                                               |
| This product already has an entry with this serial number. Your earlier attempt may have saved it.                                                  | It follows the previous message. Press "Cancel" and look for the entry.                                                                                                                                                                                             |
| The changes may or may not have been saved. You can save them again. / The entry may or may not have been deleted. You can try again.               | There was no clear answer from the API. Check the API and try again, or press "Cancel" to load the entries and the total again.                                                                                                                                     |
| The entry was not saved. Check the values and try again. / The changes were not saved. Check the values and try again. / The entry was not deleted. | The API rejected the request without naming a field. Look at its answer in the browser's developer tools.                                                                                                                                                           |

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
