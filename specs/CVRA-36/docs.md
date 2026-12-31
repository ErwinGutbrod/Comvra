# CVRA-36: documentation

Draft for publishing to Confluence after the merge. The final wording of the texts is in the [spec](spec.md#texts). Text numbers are those of that table.

## Behavior

**Each product is sold by unit or by weight, in kilos.** Before, every quantity was a whole number, so 350 grams of cheese couldn't be saved.

- The form of a product has a new field, "¿Cómo se vende?", above the price. Its options are "Por unidad", already chosen in a new product, and "Por peso, en kilos".
- By weight, the price and the cost are per kilo, and the labels and hints say so.
- **How a product is sold can change only while it has no lotes** (stock entries). Lotes with quantity 0 also count. Otherwise, nothing is saved and text 8 appears. After it, "Cancelar" loads the list again, because someone else may have added the lote.
- **When editing, choosing the other option empties the price,** because a price per unit isn't a price per kilo. If there was a price in the field, a text says so. Choosing the saved option again brings the saved price back. When adding a product, the typed price stays.
- By weight, a serial number is allowed with any quantity. By unit, still only with 0 or 1.
- If someone changes how a product is sold while another person is adding a lote, the lote isn't saved, and text 18 appears. After "Cancelar", the row and the next form use the new way.

| Where | By unit, as before | By weight |
|---|---|---|
| Stock, and quantity of a lote | `1.250` | `0,350 kg`, `1.250,000 kg`, always with 3 decimals |
| Price in the list | `$ 1.250,00` | `$ 12.500,00 por kilo` |
| No price | Sin precio | Sin precio |
| Cost of a lote | "Costo" | "Costo por kilo" |
| Quantity field, when editing | `1250` | `0,350`, `1250,000` |

**Typing a weight:**

| Typed | Result |
|---|---|
| `0,350`, `0,35`, `0.350`, `0.35` | 0,350 kg |
| `12`, `12,5`, `12.5` | 12,000 kg, and 12,500 kg |
| `1,250`, `1.25` | 1,250 kg |
| `1250` | 1.250,000 kg |
| **`1.250`**, `12.500` | **Rejected:** it could be 1,250 or 1250 kilos |
| `1.250,5`, `1,2505`, `0,350 kg`, `350 g`, `,350` | Rejected |
| `999999,999` | The maximum of a lote |

**Existing products are sold by unit after the update.** Their other values, and those of their lotes, don't change.

**Never start the old version of the API while there are products by weight.** It works, but drops the decimals without a warning: 0,350 kg shows as 0. Editing that lote there can save the wrong quantity. See [Go back from products by weight](../../backend/README.md#go-back-from-products-by-weight).

## Technical details

| Path | What changed |
|---|---|
| `backend/src/Comvra.Api/Data/Migrations/` | New migration, `AddMeasure` |
| `Data/Measures.cs`, in the same project | New. The two values, `"unit"` and `"weight"` |
| `Data/Product.cs`, `InventoryEntry.cs`, `ComvraDbContext.cs` | `Measure` in both, the decimal quantity, and the rules |
| `ProductRequest.cs`, `EntryRequest.cs` | `Measure`, and `QuantityAttribute`, which replaces `OneUnitWithSerialNumberAttribute` |
| `InventoryEndpoints.cs`, `EntryEndpoints.cs` | The measure, the exact total and the two new 409. `WithoutZeros` removes the zeros at the end |
| `frontend/src/api.ts` | The type `Measure`, required in each product and lote. By unit, the quantity must be whole |
| `frontend/src/format.ts` | `formatQuantity`, `formatPrice` and `formatQuantityToEdit` are new |
| `frontend/src/entryRules.ts`, `entryColumns.ts` | How a weight is typed, and the title of the cost. Both take the measure |
| `frontend/src/useForm.tsx` | `setFields`, `groupProps` and `optionProps` are new, for a group of options |
| `frontend/src/ProductForm.tsx`, `EntryForm.tsx` | The new field, the emptied price, and the texts by weight |
| `frontend/src/Products.tsx`, `Total.tsx` | The product that is loaded after a change in its lotes replaces the one of the list |
| `frontend/src/styles.css` | Wider columns for the price and the stock, and the style of the options |
| `MeasureMigrationTests.cs`, in the integration tests | New. The migration on existing data, forward and back |
| `frontend/e2e/` | Products and lotes by weight, both kinds in the list, and a fifth width, 769 pixels |

There are no new packages, and no change in the settings, the images or the checks on GitHub.

### The API

A product in an answer: `{"id":1,"sku":"QU-1","name":"Queso","description":null,"measure":"weight","price":12500.00,"totalQuantity":1251.6}`.

A lote: `{"id":1,"measure":"weight","quantity":0.35,"cost":9800.00,"expiryDate":null,"serialNumber":null,"location":null}`.

`POST` and `PUT` of products and lotes must send `measure`. In a lote, it says what the person thought they were typing.

| Request | Answer |
|---|---|
| `measure` missing, `null`, or another text, such as `"liter"` or `"Weight"` | 400 with the key `measure` |
| `measure` of another type, such as `5` | 400 without `errors` |
| `quantity` missing, negative, above the maximum, or with too many decimals | 400 with the key `quantity`, and only the first error that applies. The maximum is 2147483647 by unit and 999999.999 by weight |
| By unit, `1.0` | Accepted, the same as 1. Before, it was rejected |
| By unit, more than 1 with a serial number | 400 with the key `quantity`, as before |
| `PUT` of a product with lotes, with another `measure` | 409 with the key `measure`. Nothing changes |
| `POST` or `PUT` of a lote, with a `measure` that isn't the one of its product | 409 with the key `measure`. Nothing changes |

- In answers, a quantity has no extra zeros: `0.35`, not `0.350`. The total is exact.
- `PUT` replaces five values in a product. In a lote, it replaces the same five as before: its measure never changes.
- **The API doesn't empty the price.** It saves the one it gets, together with the measure.
- **In the log,** a blocked change of measure leaves one `fail:` entry, and adding a lote with another measure leaves two. This is expected.

### The database

| Table | Change |
|---|---|
| `products` | `measure`, required, with `ck_products_measure`. `ak_products_id_measure`: unique `(id, measure)` |
| `inventory_entries` | `measure`, required. `quantity` is now `numeric(13,3)` |
| | `fk_inventory_entries_product` now uses the product and its measure. The index `ix_inventory_entries_product_measure` is new |
| | `ck_inventory_entries_quantity`: from 0 to the maximum of its measure. It also rejects `NaN` |
| | `ck_inventory_entries_quantity_whole`: by unit, only whole quantities |
| | `ck_inventory_entries_serial_number_quantity`: by weight, any quantity |
| | The trigger `tr_inventory_entries_measure`: the measure of a lote never changes |

- **Each lote has a copy of the measure,** because a check can only read its own row. The foreign key keeps it equal to that of the product, also when both change at once.
- **The trigger stops one statement that changes both tables together.** EF Core doesn't know it, or its function `reject_measure_change`: they are only in the migration.
- These rules also apply to direct writes. More than 3 decimals by weight are rounded there; the API rejects them.

### The migration

- **It was changed by hand.** The one that EF Core writes fails if there is any product.
- It locks both tables, and deletes nothing.
- **Going back stops if any product is sold by weight,** even without lotes. It says how many there are, and the codes of the first five. Nothing changes. With only products by unit, nothing is lost.
- **Update in this order, close together: migration, API, web app.**

| Mix | What happens |
|---|---|
| New tables, old API | The lists load, but **weights lose their decimals without a warning.** Products and lotes can't be added |
| Old tables, new API | Nothing loads |
| New API, old web app | It loads with only products by unit, and nothing can be saved. A stock such as 0,350 stops the list from loading |
| Old API, new web app | Nothing loads |

All were tried with the real images.

### Rules for later stories

| Story | Rule |
|---|---|
| All that show a quantity or a price | Use `formatQuantity` and `formatPrice`, with the measure. Never `formatWholeNumber` for a quantity |
| All that put a quantity in a text field | Use `formatQuantityToEdit` |
| All that ask for a quantity | Use the rules of `checkEntry`, in `entryRules.ts`. `1.250` by weight is always rejected, never guessed |
| All that receive a quantity | Also ask for `measure`, and answer 409 if the product has another one. Otherwise, 5 units could be saved as 5 kilos |
| All that calculate with quantities | Use `decimal` in .NET, never `int` or `long`. In the browser, add nothing up: show the total of the API |
| All that add a measure, such as liters | Change `Measures`, its text 17, both constraints with the values, `api.ts`, the forms and the formats. In the maximum of the database, every measure that isn't `unit` counts as a weight |
| All that insert products or lotes with SQL | Give `measure` in both tables. It has no default |
| All that change `products` or `inventory_entries` in a migration | Keep the trigger and its function. EF Core doesn't show them, and would not recreate them |
| All that generate `AddMeasure` again | Don't: its changes by hand would be lost. `MeasureMigrationTests` finds it |
| All that add a migration | The tests of an older one must stop at its name, as `PriceMigrationTests` does |
| All that add a group of options to a form | Use `groupProps` and `optionProps`, with a `fieldset` of role `radiogroup` |
| All that change several fields at once in a form | Use `setFields`. It returns false while saving, and then nothing changes |
| All that show a product after a change in its lotes | Use the product that `Total` loaded, not the one of the list, whose measure can be old |
| All that change the columns of the list of products | Check it also at 769 pixels. `splitNumbers`, in `spanish.e2e.ts`, finds a number split in two lines. "por kilo" and "kg" can go on the line below, whole |
| All that read the price or the cost from the database | **They accept `NaN` in a direct write,** as before this story, and the API can't read it. Only the quantity rejects it |
| All that go back to an older version | **The old API silently drops the decimals of weights.** Check first that there are no products by weight |

**What this means for the next stories.** These are points for their specs, not decisions:

| Story | Point |
|---|---|
| CVRA-37 | Decide how to round 0,350 kg by a price per kilo. The result can have 5 decimals |
| CVRA-37 | Decide whether the way of selling can change in a product with sales and no lotes. Today only lotes block it. If it can, save the measure in each sale |
| CVRA-37 | The measure can also change between showing the total and confirming, if the product has no lotes |
| CVRA-37 | Decide how to sell a lote by weight with a serial number. It can be one whole piece, such as a ham, but the app can't check it |
| CVRA-37 | Typing `350` means 350 kilos, not grams. Decide if a sale needs a stronger warning than the hint |
| CVRA-38 | Show each quantity and price with the measure saved in the sale, not that of the product |
| CVRA-38 | If canceling a sale returns stock, decide what happens when the product is now sold in another way |
| CVRA-39 | The texts must say kilos or units. 0,020 kg isn't 0, so decide what "almost used up" means by weight |
| CVRA-39 | If a product has a minimum stock, decide what happens to it when the measure changes, as with the price |
| CVRA-40 | Include a product by weight, and `measure` in every product and lote. The example data of `backend/README.md` has one, "Cheese", in English |
| CVRA-25 | **An automatic return to the old version is dangerous:** with products by weight, the old API runs and loses decimals. Block it, or check the database first |
| CVRA-25 | Undoing the migration can fail on purpose. Decide what the deployment does then |
| CVRA-25 | From the migration until the new API, products and lotes can't be added. The user of the database must be able to create a function and a trigger |

**Rules of earlier stories that this one replaces:**

| From | Rule | Now |
|---|---|---|
| CVRA-14 | The quantity is a whole number, `integer` | By weight, it has 3 decimals. The column is `numeric(13,3)` |
| CVRA-14, CVRA-20 | With a serial number, the quantity is 0 or 1 | Only by unit |
| CVRA-18, CVRA-35 | `PUT` replaces three values of a product, then four | Five |
| CVRA-19, CVRA-20 | When adding a lote, an error of `fk_inventory_entries_product` means that the product doesn't exist | It can also mean another measure. The API looks for the product to know which |
| CVRA-20 | For a rule that needs two fields, follow `OneUnitWithSerialNumber` | Follow `QuantityAttribute` |
| CVRA-20 | `2.5`, `1.0` and `3000000000` can't be read as a quantity | They can. `1.0` is valid, and the other two give 400 with the key `quantity` by unit |
| CVRA-34, CVRA-35 | `texts.e2e.ts` has 22 texts, then 21 | 23 |
| CVRA-35 | Check the list at 320, 641, 768 and 1280 pixels | Also at 769 |
| CVRA-35 | Undo its migration to go back | That also undoes `AddMeasure`, so it stops if there are products by weight |

## User guide

For the Confluence "User guide" page, in English like the rest of it, with the Spanish texts of the screen. New paragraphs, or replacements:

**See what you have,** after its last paragraph

> A product sold by weight shows its price with "por kilo", and its stock in kilos with 3 decimals: `0,350 kg` is 350 grams, and `1.250,000 kg` is 1250 kilos.

**Add a product, step 2**

> Write the code ("Código"), which is your own for the product, and the name ("Nombre"). In "¿Cómo se vende?", choose "Por unidad" or "Por peso, en kilos". The description and the price ("Precio de venta") are optional. The price is what you charge for each unit, or for each kilo by weight. If you don't know it yet, leave the field empty.

**Change how a product is sold,** a new section after "Change the price of a product"

> 1. Select the product's name, and check that it has no lotes. Those with quantity 0 also count.
> 2. Press "Editar", below its description.
> 3. In "¿Cómo se vende?", choose the other option. The price field empties, because a price per unit isn't a price per kilo.
> 4. Write the new price, and press "Guardar".
>
> If the product has lotes, delete them first, or add another product with another code. **Deleted lotes can't be recovered,** and their costs are lost.

**Add an entry, step 2**

> Write the quantity ("Cantidad") and the cost of one unit ("Costo por unidad"). If the product is sold by weight, write the kilos ("Cantidad en kilos") and the cost of one kilo ("Costo por kilo"). The expiry date ("Vencimiento"), serial number ("Número de serie") and location ("Ubicación") are optional. The price isn't here: it belongs to the product.

**Write a weight,** a new section after "Add an entry"

> Write the kilos with a comma, and at most 3 decimals:
>
> | You have | Write |
> |---|---|
> | 350 grams | `0,350` or `0,35` |
> | A kilo and 250 grams | `1,250` |
> | 12 kilos and a half | `12,5` |
> | 1250 kilos | `1250` |
>
> **Never write grams:** `350` is 350 kilos. `1.250` is rejected, because it could be 1,250 or 1250 kilos. After saving, check the quantity in the list.

**Messages and problems,** new rows

> | You see | What to do |
> |---|---|
> | Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo. | Write the price per kilo, or leave the field empty. Nothing is saved until you press "Guardar". There is a similar message in the other direction |
> | No se puede cambiar cómo se vende porque este producto tiene lotes. | Nothing was saved. To save your other changes, choose the option from before and press "Guardar". Or press "Cancelar", which updates the list, and delete the lotes first |
> | El lote no se guardó porque cambió cómo se vende este producto. | Someone changed the product while you were typing. Press "Cancelar", and add the lote again |
> | Escribí los kilos con coma, sin puntos de miles y con 3 decimales como máximo. | Write `1,250` for a kilo and 250 grams, or `1250` for 1250 kilos |

**After the update,** for the shop that already has data

> After the update to CVRA-36, all your products are sold by unit, with the same prices and stock. Reload every page of COMVRA that was open. To sell one by weight, see "Change how a product is sold".

## Known limits

- **Windows: pending.** The human does the five checks at the end of the [spec](spec.md#what-the-human-checks-on-windows-before-merging) before the merge. Write the result here and in Confluence.
- **Not tested:** phones, Firefox, Safari, Edge, the zoom of a real browser window, a real screen reader, the update in the Kubernetes cluster, and the wording with a shop owner. The commands of the guide ran in Bash, not in PowerShell.
- **The first shop is assumed to be an almacén.** This isn't confirmed.
- **Someone can type grams.** `350` is saved as 350 kilos. Only the hint and the `kg` in the list help to see it.
- **Correcting a product with lotes is slow.** Its lotes must be deleted, with their costs, or another product added.
- **Going back needs no products by weight,** or a copy of the database made before. No guide has a command to copy the database of the Kubernetes cluster, or to undo the migration there.
- A page left open during the update can't save products or lotes until it is reloaded.
- Only kilos: there are no grams, liters or meters, and no scale.
- The app can't check that a lote by weight with a serial number is only one piece.
- If two people change a product at once, the last save wins, now also for how it is sold.
- The database accepts `NaN` as a price or a cost, only in a direct write. This isn't new.
- At 320 pixels, a price from `$ 10.000,00` can put "por kilo" on a second line. A stock above `999.999,999 kg`, or by unit above `99.999.999`, can be split. Just above 768 pixels, the name has less room than before.
- In a plan's test, the browser showed some totals near 9.000.000.000.000 kg with an error. Up to 1.000.000.000.000 kg, they were exact.

## Test counts

Backend: 534 tests (95 unit and 439 integration). Frontend: 632. End-to-end: 39. Before, they were 421, 534 and 31.

AC1 to AC20 passed on Linux with Chromium, on commit `74ea4bb`; see the [test report](test-report.md). AC21 passed on GitHub on commit `066fce0`: the three checks of PR #21 are green. The change of "Cancelar" after text 8 is later, so it isn't in these counts. **Before publishing, confirm the checks of the last commit, and correct the frontend count.**

## Publishing map

On 2026-12-31, the pages marked "Read" were read in full, as Markdown, which drops their dates. **Read them again as HTML before editing.** Publish only after the merge, and link CVRA-36 and PR #21. **14 pages: 1 new and 13 to change.**

Edit as in [CVRA-34](../CVRA-34/docs.md#how-to-edit): as HTML, only the parts listed, with the same dates and links as before plus the new ones. Pages of old stories get a note at the top and "Since CVRA-36" where a sentence is no longer true. Their test summaries don't change.

The note, after the last "Changed by" one, or after the status if there is none. Link the story and the new page:

> Changed by CVRA-36: each product is now sold by unit or by weight, in kilos. See CVRA-36: Sell by unit or by weight.

| Page | ID | Action |
|---|---|---|
| CVRA-36: Sell by unit or by weight | none | **Create** under Features (196754): Behavior, Technical details with the rules, Known limits with the result on Windows, and a test summary |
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
| CVRA-35: Give each product one selling price | 3112961 | Read. Note, and see below |

**No change:** CVRA-19 (1343511), read. The other pages weren't read. Features only gets the new child page.

### User guide (131092)

| Section | Today | Change |
|---|---|---|
| See what you have, end | - | Add the paragraph of this document |
| Add a product, step 2 | "Write the code…" | Replace with the step of this document |
| Change a product, step 2 | "Change the code, the name, the description or the price." | Add: to change how it is sold, see "Change how a product is sold" |
| After "Change the price of a product" | - | Add the section "Change how a product is sold" |
| Add an entry, step 2 | "Write the quantity ("Cantidad") and the cost of one unit…" | Replace with the step of this document |
| Add an entry | "With a serial number, the quantity can only be 0 or 1." | Start with: "By unit, with a serial number…" |
| After "Add an entry" | - | Add the section "Write a weight" |
| After the update | "…after the update to CVRA-35…" | Keep it, and add the paragraph of this document |
| Messages | - | Add the four rows of this document |
| Messages, "Escribí la cantidad con un número entero…" | "Write `1250`, not `1.250`" | Add: this product is sold by unit |
| Last paragraph | "CVRA-35 gave each product one price", and the links | Add: CVRA-36 added products by weight, with links to the story and the new page |

### Architecture (65942)

| Section | Today | Change |
|---|---|---|
| Repository layout | The list ends with CVRA-35 (PR #20) | Add: CVRA-36 (PR #21) added products by weight. Link the new page |
| API, `POST /products` | "also when `price` is missing" | "also when `measure` or `price` is missing" |
| API, `PUT /products/{productId}` | "409 when another product has the SKU" | Add: or when `measure` changes and the product has entries |
| API, entries | "409 when another entry of the product has the serial number" | Add: or when `measure` isn't the one of the product |
| API, Database and Web app | The last links | Add the new page |
| Database | "Each product has one selling price, which can be null." | Add: each product is sold by unit or by weight, and each entry has a copy of this. By weight, quantities have 3 decimals |
| Web app | "with their price and total quantity" | Add: in units or in kilos |
| Rules for endpoints and screens | "…CVRA-34 and CVRA-35 set these rules" | Add CVRA-36, and the rules of this document. Don't add its table of points for the next stories |
| Same, a rule of a product, and a rule of an entry | "now 21", twice | Now 23 |
| Same, a rule that needs two fields | "as `OneUnitWithSerialNumber` does" | As `QuantityAttribute` does |
| Same, a rule or a text of an entry | "those of a quantity in `entryRules.ts`" | Add: also those of a weight |
| Same, an amount in a text field | "Use `formatAmountToEdit`" | Add: for a quantity, `formatQuantityToEdit` |
| Same, the total after a change | "Use `Total` with a new `key`…" | Add: it also gives the product that it loaded, which replaces the one of the list |
| Same, change a screen, and the columns of the list | "641, 768 and 1280", twice | 641, 768, 769 and 1280 |
| Same, CVRA-25, migrations | "CVRA-35 adds one, which deletes data" | Add: CVRA-36 adds another, which deletes nothing. **Never return to the old API while there are products by weight** |
| Same, CVRA-25, tests on existing data | "with `PriceMigrationTests`" | Add `MeasureMigrationTests` |

### Repository guide (557089)

Link "Go back from products by weight" as `https://github.com/ErwinGutbrod/Comvra/blob/develop/backend/README.md#go-back-from-products-by-weight`.

| Section | Today | Change |
|---|---|---|
| Run the full app, after the warning about CVRA-35 | - | Add: the update to CVRA-36 deletes nothing, but the old version can't keep products by weight. If you may want to go back, first follow the guide |
| Run the local cluster, after the bullet of CVRA-35 | - | Add: during the update to CVRA-36, products and entries can't be added from command 8 until command 11 ends |
| Create or update the tables, after the warning about CVRA-35 | - | The same as in "Run the full app", for `AddMeasure` |
| Same, problems, "After going back to older code…" | "the entries can't be loaded" | Add a row: "After going back to older code, quantities have no decimals, or nothing can be added". Stop the API at once, don't edit any entry, and follow the guide |
| Same, that row | "Undo the migration from a version that has it" | Add: since CVRA-36, this stops if there are products by weight |
| Run and check the web app, `fail:` entries | "It also shows one after trying to delete a product with entries" | Add: or to change how it is sold. Two after adding an entry with another measure |
| Same, last line | The links to the pages of the stories | Add the new page |

### Operations (458771)

| Section | Change |
|---|---|
| Deploy and update, after the bullet of CVRA-35 | Add: during the update to CVRA-36, products and entries can't be added from command 8 until command 11 ends. **Then never return to the old images while there are products by weight:** the old API drops their decimals without a warning. No guide has a command to undo the migration in the cluster. Link the new page |

### Release notes (229573)

First under "Merged into develop, not yet released", with links and a Confluence date like the others:

> CVRA-36: Sell by unit or by weight. Each product is now sold by unit or by weight, in kilos. By weight, quantities have up to 3 decimals, and the price and the cost are per kilo. Existing products stay by unit, with the same values. How a product is sold can change only while it has no entries. **The old version can't keep products by weight:** to be able to go back, follow the guide before updating. Merged on (date) in PR #21. See CVRA-36: Sell by unit or by weight.

### CVRA-14 (360559)

Its note of CVRA-35 says that the tables on this page are the ones of today, so they change.

| Section | Today | Change |
|---|---|---|
| Behavior, table of fields | - | Add after the description: Product, Measure, Yes, "`unit` or `weight`. It can't change while the product has entries. Since CVRA-36" |
| Same | Product price and entry cost, "Per unit" | Per unit or per kilo |
| Same | Quantity, "Whole number, 0 or more" | By unit, a whole number up to 2147483647. By weight, up to 999999.999 kilos, with 3 decimals |
| Same | Serial number, "When set, the quantity is 0 or 1" | Only by unit |
| Same | - | Add: Entry, Measure, Yes, "The one of its product" |
| Technical details, `Migrations/` | "since CVRA-35, `MovePriceToProducts`" | Add: and, since CVRA-36, `AddMeasure` |
| Technical details, tests | "`PriceMigrationTests.cs`" | Add `MeasureMigrationTests.cs`, since CVRA-36 |
| Tables | The columns of both tables | Add `measure` to `products`, after `description`, and to `inventory_entries`, after `product_id` |
| Tables, list | "Quantity is `integer`." | Quantity is `numeric(13,3)`, since CVRA-36 |
| Constraints | - | Add `ck_products_measure`, `23514`; `ak_products_id_measure`, `23505`; `ck_inventory_entries_quantity_whole`, `23514`; and the trigger `tr_inventory_entries_measure`, `23514` |
| Constraints | `fk_inventory_entries_product`, "The product exists, and can't be deleted while it has entries" | Add: and has the same measure, which can't change while it has entries |
| Constraints | "`ck_inventory_entries_quantity`, `ck_inventory_entries_cost`", "0 or more" | Two rows. The quantity also has a maximum for each measure, and rejects `NaN` |
| Constraints | `ck_inventory_entries_serial_number_quantity` | Only by unit |
| Known limits, not tested | "Undoing `MovePriceToProducts` is tested." | Add: and undoing `AddMeasure` |
| Known limits | "Fractional quantities and more than one currency aren't supported." | Since CVRA-36, fractional quantities are supported, only in kilos |

The limit about `NaN` stays true for the cost and the price.

### CVRA-16, CVRA-17, CVRA-18 and CVRA-20

| Page | Section | Today | Change |
|---|---|---|---|
| CVRA-16 | Behavior | "Since CVRA-35, it also has the price." | Add: since CVRA-36, by weight, the price is per kilo and the total is in kilos |
| CVRA-16 | Endpoints, both rows | "Since CVRA-35, also `price`…", "…without `price`" | Since CVRA-36, also `measure`: after `description` in products, and after `id` in entries |
| CVRA-16 | Endpoints | "`totalQuantity` can be larger than a 32-bit integer." | Since CVRA-36, it can also have 3 decimals |
| CVRA-17 | Behavior | "Since CVRA-35, the form also has the price." | Add: and since CVRA-36, how the product is sold |
| CVRA-17 | Behavior, table of fields | - | Add: "How it is sold, since CVRA-36", Yes, "By unit or by weight", - |
| CVRA-17 | `POST /products`, after the request | "It must be sent: without it, the answer is 400." | Add: since CVRA-36, `measure` too, `"unit"` or `"weight"` |
| CVRA-17 | Same, 400 | "Since CVRA-35, also `price`" | Since CVRA-36, also `measure` |
| CVRA-18 | Behavior | "Since CVRA-35, the form also has the price." | Add: and since CVRA-36, how the product is sold, which can change only without entries. Changing it empties the price |
| CVRA-18 | Behavior, "Cancel" | ""Cancel" loads the list again after…" | Since CVRA-36, also after the error that the product has entries |
| CVRA-18 | Behavior, `GET` and `PUT`, and one `UPDATE` | "four", three times | Since CVRA-36, five |
| CVRA-18 | `GET` and `PUT`, 409 | "another product has the SKU" | Since CVRA-36, also `measure`, when it changes and the product has entries |
| CVRA-20 | Behavior, table of fields | "Whole number from 0 to 2147483647…" | Since CVRA-36, only by unit. By weight, kilos up to 999999.999, with at most 3 decimals and any serial number |
| CVRA-20 | Same | Cost, "Per unit" | Since CVRA-36, per unit or per kilo |
| CVRA-20 | Endpoints, after "Since CVRA-35, an entry has no `price`" | - | Since CVRA-36, `measure` must be sent. An entry never changes its measure |
| CVRA-20 | Endpoints, 400 | "a quantity of `2.5`, `1.0` or `3000000000`" | Since CVRA-36, these can be read. By unit, `1.0` is valid, and the other two give the key `quantity` |
| CVRA-20 | Endpoints, 400 with keys | "`quantity`, `cost`…" | Since CVRA-36, also `measure` |
| CVRA-20 | Endpoints, 409 | "`serialNumber`" | Since CVRA-36, also `measure`, when it isn't the one of the product |
| CVRA-20 | "The database decides" | "`fk_inventory_entries_product` into "Product not found"" | Since CVRA-36, if the product exists, it is the 409 of `measure` |
| CVRA-20 | Rules, two fields | "as `OneUnitWithSerialNumber` does" | Since CVRA-36, as `QuantityAttribute` does |

### CVRA-21 (983156)

Its note: "Changed by CVRA-36: there are 39 tests. See CVRA-36: Sell by unit or by weight."

| Section | Today | Change |
|---|---|---|
| Behavior | "and since CVRA-35, 31" | Add: and since CVRA-36, 39 |
| Table of files | - | Add rows, since CVRA-36. `products.e2e.ts`: adding a product by weight, and changing how it is sold with only the keyboard. `entries.e2e.ts`: entries by weight, the rules by unit, and a product that changed while adding an entry |
| Table of files, `texts.e2e.ts` | "Two tests" | Since CVRA-36, three: also a product with entries that changes how it is sold |
| Table of files, `spanish.e2e.ts` | "Since CVRA-35, 19" | Since CVRA-36, 21: also 769 pixels, and products of both kinds |
| Rules, CVRA-25 | "with `PriceMigrationTests`" | Since CVRA-36, also with `MeasureMigrationTests` |

### CVRA-34 (2719745)

| Section | Today | Change |
|---|---|---|
| Behavior, "The 113 texts…" | The link to the texts of CVRA-35 | Add: CVRA-36 added those by weight. Link `https://github.com/ErwinGutbrod/Comvra/blob/develop/specs/CVRA-36/spec.md#texts` |
| Behavior, table of formats | "Quantity, stock, page number" | Add a row, since CVRA-36: Weight, `0,350 kg`, always with 3 decimals, and `0,350` in a field |
| The new tests, `texts.e2e.ts` | "since CVRA-35, 21" | Since CVRA-36, 23 |
| Rules, a rule or a text of a field | "Since CVRA-35, it is 21" | Since CVRA-36, 23 |
| Rules, all that change a screen | "also at 641, 768 and 1280 pixels" | Since CVRA-36, also at 769 |
| Next stories, CVRA-36 | "`formatWholeNumber` would write 0.350 as `0,35`…" | Done: `formatQuantity` writes the weight, and `1.250` is rejected by weight |

### CVRA-35 (3112961)

| Section | Today | Change |
|---|---|---|
| The API | "`PUT` replaces four values in a product" | Since CVRA-36, five. `measure` must also be sent |
| Rules, the columns of the list | "320, 641, 768 and 1280 pixels" | Since CVRA-36, also at 769 |
| Next stories, CVRA-36, three rows | The hint, "per kilo" in the list, and the price when the unit changes | Done: the hint says "por cada kilo", the list says "por kilo", and changing the measure in the form empties the price |
| Rules that this one replaces, `texts.e2e.ts` | "21" | Since CVRA-36, 23 |
| Known limits, "Undoing the migration needs the code that has it" | - | Since CVRA-36, it also undoes `AddMeasure`, and stops if there are products by weight |

### Check at the end

1. Read the 14 pages again as HTML. Each has its old dates and links, and the new ones.
2. Search the space for "OneUnitWithSerialNumber", "now 21" and "four values". They must appear only next to "Since CVRA-36", or in a table of rules that were replaced.
3. Compare each Spanish text with the spec.
4. Move CVRA-36 to Finalizada.
