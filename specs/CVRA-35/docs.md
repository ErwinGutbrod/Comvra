# CVRA-35: documentation

Draft for publishing to Confluence after the merge. The final wording of the texts is in the [spec](spec.md#texts), and that of text 13 in the [plan](plan.md#what-you-approve).

## Behavior

**Each product has one selling price, for all its stock.** Before, each lote (stock entry) had its own, so raising the price of a product with 5 lotes meant editing 5 lotes.

- The form of a product has a new last field, "Precio de venta (opcional)". The list has a new column, "Precio", between "Nombre" and "Stock".
- A product without a price says "Sin precio". **0 is a real price:** it shows as `$ 0,00`, and is saved only if someone writes it.
- A lote no longer has a price, in its form, its table, the names of its buttons or the panel before deleting it. Its cost stays.
- Up to 768 pixels wide, each product uses two lines: code and name, then price and stock.
- The price follows the typing rules of the cost: from 0 to 9999999999,99, with at most 2 decimals. Empty means no price.

**Existing products get a price when the tables are updated.** It is the one of the last lote added, first among those with stock, and never 0. Without one, the product says "Sin precio".

**This update deletes the separate prices of the lotes for good.** The start command of the full app also does it. Only a copy of the database made before keeps them. The commands are in [Keep the prices of the entries](../../backend/README.md#keep-the-prices-of-the-entries).

## Technical details

| Path | What changed |
|---|---|
| `backend/src/Comvra.Api/Data/Migrations/` | New migration, `MovePriceToProducts` |
| `Data/Product.cs`, `InventoryEntry.cs`, `ComvraDbContext.cs`, in the same project | The price, and its rule `ck_products_price`, move to the product |
| `ProductRequest.cs`, `EntryRequest.cs`, in the same project | The price moves to `ProductRequest`. `SentPrice` is new. `Amount` stays in `EntryRequest.cs`, and both use it |
| `InventoryEndpoints.cs`, `EntryEndpoints.cs`, in the same project | The price in the answers and the saves |
| `frontend/src/api.ts` | `price` in `Product`. `productFields` is new: an error of the API for a field that isn't there is lost |
| `frontend/src/productRules.ts`, `entryRules.ts` | `checkAmount` and `readAmount` are now in `productRules.ts`, for the price and the cost |
| `frontend/src/ProductForm.tsx`, `EntryForm.tsx`, `entryColumns.ts` | The field moves to the product |
| `frontend/src/Products.tsx`, `styles.css` | The column, the two lines, and the roles of the table |
| `PriceMigrationTests.cs`, in the integration tests | New. The migration on existing data, forward and back |
| `frontend/e2e/` | Changing the price once for 3 lotes, the list at 4 widths, and its table for screen readers |

There are no new packages, and no change in the settings, the images or the checks on GitHub.

### The API

A product in an answer: `{"id":1,"sku":"YE-1","name":"Yerba","description":null,"price":1250.50,"totalQuantity":5}`.

| `price` in `POST /products` or `PUT /products/{productId}` | Answer |
|---|---|
| A number from 0 to 9999999999.99, with at most 2 decimals | Saved |
| `null` | Saved without a price |
| Missing | 400 with the key `price`. Otherwise, a page left open since before the update would erase the price |
| Negative, too high, or with more decimals | 400 with the key `price` |
| Another type, such as `"5"` | 400 without `errors` |

An entry has no `price`. If one is sent, it is ignored. `PUT` replaces four values in a product, and five in an entry.

### The migration

- `products.price` is `numeric(12,2)` and can be null. `inventory_entries.price` and `ck_inventory_entries_price` no longer exist.
- **Its order was changed by hand.** The one that EF Core writes deletes the prices before copying them.
- It first locks the entries, so no change of a price is lost, and runs in one transaction: if it fails, nothing changes.
- **Update in this order, close together: migration, API, web app.**

| Mix | What happens |
|---|---|
| New tables, old API | The products work. The entries fail |
| Old tables, new API | The list of products fails |
| New API, old web app | The list works. The entries don't load, and saving a product is rejected |
| Old API, new web app | The list of products doesn't load |

These come from reading the code. Only the rejected save was tested.

### Rules for later stories

| Story | Rule |
|---|---|
| All that use the price | Compare it with `null`. `price ? … : …` takes 0 as "no price" |
| All that add an amount | Use `[Amount("…")]` in the API, and `checkAmount` and `readAmount` in the web app. `checkAmount` doesn't accept an empty text: check that first |
| All that add a value that can be null to a `PUT` | If an old client would erase it by not sending it, reject the missing field, as `SentPrice` does. Don't use `[JsonRequired]` or `required`: the 400 would have no `errors` |
| All that add a field to a form | Add it to `productFields` or `entryFields`, in `api.ts` |
| All that move or delete data in a migration | Read the order that EF Core writes, and test it with data, forward and back, as `PriceMigrationTests` does. Say in the guides what is lost, and how to copy it before |
| All that change the columns of the list of products | In narrow windows it is a grid that places the cells by their position. Correct the `:nth-child` rules in `styles.css`, the `colSpan` of the details, and the tests at 320, 641, 768 and 1280 pixels |
| All that change that table | Keep its `role` attributes: some browsers forget that a grid is a table. Check it with `readTable` in `spanish.e2e.ts`, which reads Chromium's tree. `getByRole` could pass with a broken table |

**What this means for the next stories.** These are points for their specs, not decisions:

| Story | Point |
|---|---|
| CVRA-36 | The hint of the price says "por cada unidad", which is wrong by weight. "Precio de venta" is still right |
| CVRA-36 | The list must say that a price is per kilo. At 320 pixels, a price up to `$ 99.999.999,99` and a stock up to `99.999.999` fit in one line; there is little room for more text |
| CVRA-36 | Decide what happens to the price if the unit of a product changes |
| CVRA-37 | A product can have no price. Decide whether to ask for it or block the sale. Never use 0, but a price of 0 is valid |
| CVRA-37 | There is no price history. Save the price and the cost in each sale. The price is in the product, and the cost in each entry |
| CVRA-37 | The price can change between showing the total and confirming. Decide which one counts |
| CVRA-38 | Show the price saved in the sale, not the one of the product |
| CVRA-39 | The first screen is now taller in narrow windows, so warnings below the list would be far down |
| CVRA-40 | Put the price in the products, not in the entries. Include one with "Sin precio" only if the guide explains it |
| CVRA-25 | This is the first migration that changes existing data, and it can't be fully undone. Decide on a copy before it runs. Between the migration and the new API, the entries fail |
| CVRA-25 | The image of the migrations can also undo: it accepts the name of the target migration. `backend/README.md` has the command for Compose, not for Kubernetes |

**Rules of earlier stories that this one replaces:**

| From | Rule | Now |
|---|---|---|
| CVRA-14 | An entry has a cost and a price | Only a cost. The price is in the product |
| CVRA-17 | A missing field, null and blank text are all empty | Not for `price`: missing is an error, and null is no price |
| CVRA-18, CVRA-20 | `PUT` replaces three values of a product, and six of an entry | Four and five |
| CVRA-20 | The rules about separators are only in `entryRules.ts` | Those of amounts are in `productRules.ts`. Those of quantities stay |
| CVRA-34 | `texts.e2e.ts` has 22 texts | 21 |
| CVRA-34 | Check a screen at 320 pixels | For the list of products, also at 641, 768 and 1280 |
| CVRA-17 to CVRA-20, for CVRA-25 | There is no new migration | There is one. Apply it before updating the API |

## User guide

For the Confluence "User guide" page. New paragraphs, or replacements:

**See what you have**

> Each product shows its price and its stock. "Sin precio" means that nobody has written its price yet. `$ 0,00` means that its price is 0. In a narrow window, each product uses two lines, with the price and the stock below.

**Add a product, step 2**

> Write the code ("Código"), which is your own for the product, and the name ("Nombre"). The description and the price ("Precio de venta") are optional. The price is what you charge for each unit. If you don't know it yet, leave the field empty.

**Change the price of a product,** a new section after "Change a product"

> 1. Select the product's name, and press "Editar", below its description.
> 2. Write the new price in "Precio de venta". To remove it, leave the field empty.
> 3. Press "Guardar". The new price applies to all the stock of the product.
>
> The price doesn't change by itself when you buy at a new cost: save the lote, and then change the price here.

**Add an entry, step 2**

> Write the quantity ("Cantidad") and the cost of one unit ("Costo por unidad"). The expiry date ("Vencimiento"), serial number ("Número de serie") and location ("Ubicación") are optional. The price isn't here: it belongs to the product.

**After the update,** for the shop that already has data

> Each product took its price from one of its lotes, usually the last one added. Check your prices once. Reload every page of COMVRA that was open.

## Known limits

- **Windows: pending.** The human does the five checks at the end of the [spec](spec.md#what-the-human-checks-on-windows-before-merging) before the merge, after copying the database. Write the result here and in Confluence.
- **Not tested:** phones, Firefox, Safari, Edge, a real screen reader, an old version together with a new one, the update in the Kubernetes cluster, and the wording with a shop owner. The commands of the guide weren't run on Windows.
- **The price of an existing product can be wrong.** The app knows which lote was added last, not which price was changed last. A product that was really free becomes "Sin precio". The query of the guide lists the products to check, but only before the update.
- **Going back loses data.** Each lote gets the price of its product, or 0. The price of a product without lotes is lost, and so is the difference between 0 and "Sin precio".
- **Undoing the migration needs the code that has it,** with .NET or only with Docker. Both commands are in `backend/README.md`. The one with Docker was tried on Linux, not on Windows.
- **No guide has a command to copy the database of the Kubernetes cluster,** or to undo the migration there. The update deletes its prices too.
- A page left open during the update doesn't load the lotes. If someone adds one there, it is saved, but the page says "No sabemos si el lote se agregó", and saving again repeats it.
- A price can be forgotten: nothing warns about "Sin precio", or about a price below the cost. There is no price history, and prices are changed one by one.
- If two people change a product at once, the last save wins, now also for the price.
- In windows up to 768 pixels, the code has little room: `AZ-1000` takes 2 lines, and a barcode of 13 digits takes 3. From 641 to 768 pixels, this is new.
- At 320 pixels, a stock above `99.999.999` can use two lines, as before.

## Test counts

Backend: 421 tests (65 unit and 356 integration). Frontend: 534. End-to-end: 31. Before, they were 368, 487 and 22.

AC1 to AC14 passed on Linux with Chromium, on commit `2608f44`; see the [test report](test-report.md). The backend and frontend counts are from the developers' runs. AC15 passed on GitHub on commit `52a512e`: the three checks of PR #20 are green. After that commit, only guides and documents changed. **Before publishing, confirm the checks of the last commit.**

## Publishing map

On 2026-12-30, the pages marked "Read" were read in full, as HTML. Publish only after the merge, and link CVRA-35 and PR #20. **13 pages: 1 new and 12 to change.**

Edit as in [CVRA-34](../CVRA-34/docs.md#how-to-edit): as HTML, only the parts listed, with the same dates and links as before plus the new ones. Pages of old stories get a note at the top and "Since CVRA-35" where a sentence is no longer true. Their test summaries don't change.

The note, after the last "Changed by" one, or after the status if there is none. Link the story and the new page:

> Changed by CVRA-35: the price is now in the product, not in each entry. See CVRA-35: Give each product one selling price.

| Page | ID | Action |
|---|---|---|
| CVRA-35: Give each product one selling price | none | **Create** under Features (196754): Behavior, Technical details with the rules, Known limits with the result on Windows, and a test summary |
| User guide | 131092 | Read. See below |
| Architecture | 65942 | Read. See below |
| Repository guide | 557089 | Read. See below |
| Operations | 458771 | Read. See below |
| Release notes | 229573 | Read. See below |
| CVRA-14: Product and inventory data model | 360559 | Read. Note, and **its tables change** |
| CVRA-16: Inventory list | 1212418 | Read. Note, and see below |
| CVRA-17: Add a product | 360620 | Read. Note, and see below |
| CVRA-18: Edit a product | 1376257 | Read. Note, and see below |
| CVRA-20: Manage stock entries | 1048734 | Read. Note, and see below |
| CVRA-21: End-to-end tests | 983156 | Read. Its own note, and see below |
| CVRA-34: Show the app in Argentine Spanish | 2719745 | Read. Note, and see below |

**No change:** CVRA-19 (1343511) and CVRA-23 (2031617), both read. CVRA-22 (1769473), searched for the price and the migrations. The other pages weren't read: a search of the space for "price" and "precio" doesn't find them. Features only gets the new child page.

### User guide (131092)

| Section | Today | Change |
|---|---|---|
| See what you have, step 1 | "with the total quantity of each one in the column "Stock"" | With the price of each one in the column "Precio", and its total quantity in "Stock" |
| See what you have, end | - | Add the paragraph of this document |
| See the entries of a product | "with its own cost, price, expiry date and location" | Remove "price" |
| Add a product, step 2 | "Write the code…" | Replace with the step of this document |
| Change a product, step 2 | "Change the code, the name or the description." | The code, the name, the description or the price |
| After "Change a product" | - | Add the section "Change the price of a product" |
| Add an entry, step 2 | "Write the quantity ("Cantidad"), and the cost and price of one unit…" | Replace with the step of this document |
| Add an entry | "Write amounts with a comma or a point…" | Start with: "Write amounts, such as this cost or the price of a product, with a comma…" |
| Messages, "No se pudieron cargar los productos. / … los lotes." | "Press "Probar de nuevo"." | Add: just after an update of COMVRA, reload the page |
| Messages, "Los cambios no se guardaron. Revisá los datos…" | "Check what you typed and save again." | Add: just after an update of COMVRA, copy what you need and reload the page |
| Messages, "Escribí el costo sin $…" | "The price has the same message" | The price of a product has the same message, with "el precio" |
| Before "Messages and problems" | - | Add "After the update" of this document, as a section |
| Last paragraph | "CVRA-34 put it in Spanish", and the links | Add: CVRA-35 gave each product one price, with links to the story and the new page |

### Architecture (65942)

| Section | Today | Change |
|---|---|---|
| Repository layout | The list ends with CVRA-34 (PR #19) | Add: CVRA-35 (PR #20) moved the price from the entries to the product. Link the new page |
| API | "`POST /products` adds a product: it answers 400 when a value isn't valid" | Add: also when `price` is missing. `null` is a product without a price |
| API, Database and Web app | The last links | Add the new page |
| Database | "with one cost, price, expiry date and location" | "with one cost, expiry date and location". Add: each product has one selling price, which can be null |
| Web app | "shows the products with their total quantity" | With their price and total quantity |
| Rules for endpoints and screens | "…CVRA-33 and CVRA-34 set these rules" | Add CVRA-35, and the rules of this document. Don't add its table of points for the next stories |
| Same | "All that change a rule or a text of a product": "now 22" | Now 21 |
| Same | "All that change a rule or a text of an entry": "The rules about separators are only in `entryRules.ts`", and "now 22" | Those of a quantity are in `entryRules.ts`, and those of an amount in `checkAmount`, in `productRules.ts`. Now 21 |
| Same | "All that receive numbers in JSON": "with `[Required]`" | Add: if null is a real value, use an attribute like `SentPrice` |
| Same | "All that change a screen": "Check it at 320 pixels" | Add: the list of products, also at 641, 768 and 1280 |
| Same | CVRA-25: "CVRA-17, CVRA-18, CVRA-19 and CVRA-20 added no migration." | Add: CVRA-35 adds one, which deletes data. Apply it, then update the API and then the web app, close together |
| Same | CVRA-25: "They don't test a Kubernetes Job, or a migration on existing data" | Add: since CVRA-35, the backend tests do test one on existing data |

### Repository guide (557089)

Link "Keep the prices of the entries" as `https://github.com/ErwinGutbrod/Comvra/blob/develop/backend/README.md#keep-the-prices-of-the-entries`.

| Section | Today | Change |
|---|---|---|
| Run the full app, before "Always use `--profile app`" | - | Add: **the update to CVRA-35 deletes the price of each entry.** The start command does it, also to the development data. To keep them, first follow "Keep the prices of the entries" |
| Run the local cluster, after the update commands | - | Add: the update to CVRA-35 also deletes the prices there, and no guide has a command to copy that database |
| Create or update the tables, after "Repeat step 4…" | - | The same warning, for the migration command |
| Same, problems | - | Add a row: "After going back to older code, the entries can't be loaded". The tables are the new ones. Undo the migration from a version that has it, or recover the copy |
| Run and check the web app, first problem | "that the migrations are applied" | Add: and that the API and the web app are of the same version |
| Same, last line | The links to the pages of the stories | Add the new page |

### Operations (458771)

| Section | Change |
|---|---|
| Deploy and update, first in the list | Add: **the update to CVRA-35 deletes the price of each entry in the cluster.** The product keeps one. Until command 11 ends, the entries can't be loaded |
| Data and backups, "There are no backups." | Add: no guide has a command to copy this database. The one in `backend/README.md` is for daily development and the full app |

### Release notes (229573)

First under "Merged into develop, not yet released", with links and a Confluence date like the others:

> CVRA-35: Give each product one selling price. The price is now in the product and in the list, and changing it once applies to all its stock. A product can have no price, and then it says "Sin precio". Existing products take the price of one of their entries. **The update deletes the separate price of each entry:** to keep them, follow the guide before updating. Merged on (date) in PR #20. See CVRA-35: Give each product one selling price.

### CVRA-14 (360559)

This page is the reference of the data model, so its tables show the current state. Add to the note: "The tables on this page are the ones of today."

| Section | Today | Change |
|---|---|---|
| Behavior | "with one cost, price, expiry date and location" | Remove "price" |
| Behavior, table of fields | - | Add after the description: Product, Price, No, "Per unit, 0 or more, 2 decimals. Empty means no price, which isn't 0. The currency isn't stored. Since CVRA-35" |
| Same | Entry, "Cost, price" | "Cost" |
| Technical details, `Migrations/` | "The first migration, `CreateProductsAndInventoryEntries`" | Add: and, since CVRA-35, `MovePriceToProducts` |
| Technical details, tests | "`DataModelTests.cs`, `MigrationTests.cs`" | Add `PriceMigrationTests.cs`, since CVRA-35 |
| Tables, `products` | "`description`, `sku_key`" | "`description`, `price`, `sku_key`" |
| Tables, `inventory_entries` | "`cost`, `price`, `expiry_date`" | Remove `price` |
| Tables, list | "Cost and price are `numeric(12,2)`" | Add: the price, in `products`, can be null |
| Constraints | - | Add after `ck_products_name`: `ck_products_price`, "0 or more, or null", `23514` |
| Constraints | "…, `ck_inventory_entries_cost`, `ck_inventory_entries_price`" | Remove the last one |
| Rules, "All that change the model" | "Add a new migration." | Add: since CVRA-35, if it moves or deletes data, test it with data, forward and back |
| Known limits, not tested | "undoing the migration, which deletes both tables" | "undoing the first migration…". Add: undoing `MovePriceToProducts` is tested |

The limit about `NaN` stays true for the cost and the price.

### CVRA-16, CVRA-17, CVRA-18 and CVRA-20

| Page | Section | Today | Change |
|---|---|---|---|
| CVRA-16 | Behavior | "The list has the SKU, name and total quantity" | Since CVRA-35, also the price |
| CVRA-16 | Behavior | "Entries show quantity, cost, price…" | Since CVRA-35, without the price |
| CVRA-16 | Endpoints, `GET /products` | "…, `description`, `totalQuantity`" | Since CVRA-35, also `price`, before `totalQuantity` |
| CVRA-16 | Endpoints, entries | "`cost`, `price`, …" | Since CVRA-35, without `price` |
| CVRA-17 | Behavior | "opens a form with SKU, name and description" | Since CVRA-35, also the price |
| CVRA-17 | Behavior, table of fields | - | Add: "Price, since CVRA-35", No, "9999999999.99, with at most 2 decimals", "Negative amounts, "$" and thousands separators" |
| CVRA-17 | `POST /products`, after the request | "A missing field, null and blank text are all empty." | Add: since CVRA-35, the request and the answer also have `price`, a number or null. It must be sent: without it, the answer is 400 |
| CVRA-17 | Same, 400 | "`sku`, `name`, `description`" | Since CVRA-35, also `price` |
| CVRA-18 | Behavior | "with the product's SKU, name and description" | Since CVRA-35, also the price |
| CVRA-18 | Behavior | "the save replaces their three values" | Since CVRA-35, four, with the price |
| CVRA-18 | `GET` and `PUT` | "replaces the three values: a missing description is saved as null" | Since CVRA-35, four values, and a missing `price` gives 400. The answer also has `price` |
| CVRA-18 | One `UPDATE` | "`PUT` writes the three values" | Since CVRA-35, four |
| CVRA-20 | Behavior, twice | "replaces the six values" and "shows the six values" | Since CVRA-35, five, without the price |
| CVRA-20 | Behavior, table of fields | "Cost, price" | Since CVRA-35, only the cost |
| CVRA-20 | Behavior | "In the cost and the price, a comma and a point…" | Since CVRA-35, the price is in the form of the product, with the same rules |
| CVRA-20 | Endpoints, `PUT` | "The six values are replaced" | Since CVRA-35, five |
| CVRA-20 | Endpoints, after the example | - | Since CVRA-35, an entry has no `price`. If one is sent, it is ignored |
| CVRA-20 | Endpoints, 400 | "`cost`, `price`, `expiryDate`" | Since CVRA-35, without `price` |
| CVRA-20 | Rules, a rule or a text of an entry | "The rules about separators are only in `entryRules.ts`" | Since CVRA-35, those of amounts are in `productRules.ts` |
| CVRA-20 | Rules, the first row for CVRA-21 | "Edit entry: quantity 5, cost 1.00, price 2.00" | Since CVRA-35, the names don't have the price |

### CVRA-21 (983156)

Its note: "Changed by CVRA-35: there are 31 tests. See CVRA-35: Give each product one selling price."

| Section | Today | Change |
|---|---|---|
| Behavior | "and since CVRA-34, 22" | Add: since CVRA-35, 31 |
| Table of files, `products.e2e.ts` | - | Since CVRA-35, also adds, changes and removes the price |
| Table of files | - | Add a row: `entries.e2e.ts`, since CVRA-35. Changing the price of a product with 3 entries once doesn't change the entries |
| Table of files, `spanish.e2e.ts` | "11 tests of …, and a screen of 320 pixels" | Since CVRA-35, 19: also the price, the screen at 641, 768 and 1280 pixels, and the list as a table for screen readers |
| Rules, CVRA-25 | "or a migration on existing data" | Since CVRA-35, the backend tests do, with `PriceMigrationTests` |

### CVRA-34 (2719745)

| Section | Today | Change |
|---|---|---|
| Behavior, "The 113 texts…" | The link to the spec | Add: CVRA-35 moved or removed those of the price, and added others. Link the texts of its spec: `https://github.com/ErwinGutbrod/Comvra/blob/develop/specs/CVRA-35/spec.md#texts` |
| Behavior, table of words | "Costo por unidad, Precio por unidad. In the table, Costo and Precio" | Add: since CVRA-35, the price is "Precio de venta" in the form of the product |
| The new tests, `texts.e2e.ts` | "It sends 22 wrong values to both" | Since CVRA-35, 21 |
| Rules, a rule or a text of a field | "now 22" | Since CVRA-35, 21 |
| Rules, all that change a screen | "Check it at 320 pixels" | Since CVRA-35, the list of products also at 641, 768 and 1280 |
| Next stories, CVRA-35 | "If the price moves to the product…" | Done: it moved, and in narrow windows each product uses two lines |
| Known limits | "is split, such as "Galletita-s"" | Since CVRA-35, "Galletitas" fits in one line. A longer word can still be split |

### Check at the end

1. Read the 13 pages again as HTML. Each has its old dates and links, and the new ones.
2. Search the space for "Precio por unidad", "six values", "three values" and "now 22". They must appear only next to "Since CVRA-35", or in the glossary of CVRA-34.
3. Compare each Spanish text with the spec.
4. Move CVRA-35 to Finalizada.
