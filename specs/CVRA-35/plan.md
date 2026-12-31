# CVRA-35: plan

## What you approve

1. **A new Spanish text, 13,** for a program that saves a product without sending the price: "Falta el precio. Para guardar el producto sin precio, mandá null." The spec left it open. No one sees it on the screen: the new web app always sends the price, and a page left open since before shows its general message, such as "Los cambios no se guardaron. Revisá los datos y probá de nuevo."
2. **Two lines per product up to 768 pixels wide,** not only on phones. With four columns, a window just above 640 pixels leaves about 115 pixels for the name.
3. **In two lines, the price is on the left, below the code,** and the stock on the right. In wide windows, both are on the right, as numbers are today.
4. **An exception to the agent limits:** `backend-dev` also adds one line to the root `README.md`. The start command of the full app is there, and it deletes the prices of the lotes. Nothing else outside `backend/`, `deploy/` and `frontend/` changes.

There are no contradictions with the spec.

## API contract and data changes

Fixed here, so that both agents can work at once.

**Product**, in every answer. `price` goes between `description` and `totalQuantity`:

```json
{"id":1,"sku":"YE-1","name":"Yerba","description":null,"price":1250.50,"totalQuantity":5}
```

**`POST /products` and `PUT /products/{id}`:** `{"sku":"YE-1","name":"Yerba","description":null,"price":1250.5}`

| `price` in the request | Answer |
|---|---|
| A number from 0 to 9999999999.99, with at most 2 decimals | 201 or 200 |
| `null` | 201 or 200, without a price |
| Missing | 400, `errors.price` = text 13 |
| Negative, too high, more than 2 decimals | 400, `errors.price` = text 6, 8 or 5. Only the first that applies, in this order |
| Another type, such as `"5"`, `""` or `{}`, or a number too large to read, such as `1e30` | 400 without `errors`, as the cost today |

Several wrong fields give all their errors at once. A missing price for a product that doesn't exist gives 400, not 404, as the other fields.

**Lote:** `{"id":1,"quantity":5,"cost":12.50,"expiryDate":null,"serialNumber":null,"location":null}`. A request has the same fields without `id`. A `price` is ignored, whatever its type.

**Database:** `products.price numeric(12,2)`, which can be null, with the constraint `ck_products_price`: `price >= 0`. `inventory_entries.price` and `ck_inventory_entries_price` disappear.

## Backend / deploy tasks

For `backend-dev`: `backend/`, `deploy/README.md`, and line 35 of the root `README.md`.

### 1. `CVRA-35: Move the price from the entries to the product`

**The missing price.** `null` and "missing" both arrive as `null`, so `ProductRequest` remembers whether it was sent. JSON calls `init` only when the field is there, also with `null`:

```csharp
[SentPrice(ErrorMessage = "Falta el precio. Para guardar el producto sin precio, mandá null.")]
[Amount("precio")]
public decimal? Price { get; init { field = value; IsPriceSent = true; } }

// Not public, so it isn't part of the JSON.
internal bool IsPriceSent { get; private init; }
```

- `SentPriceAttribute` inherits from `RequiredAttribute`, with `RequiresValidationContext => true`. Its `IsValid` fails only if `IsPriceSent` is false, and gives the member name. Because it is a `[Required]`, the OpenAPI document also says that `price` is required.
- Don't use `[JsonRequired]` or `required`: the request couldn't be read, and the 400 would have no `errors`.

**The rest of the code:** `Product`, `InventoryEntry`, `ComvraDbContext`, `ProductResponse`, `EntryRequest`, `EntryResponse` and their endpoints. `PUT` still makes one `UPDATE`, now of four values in a product and five in a lote. Correct the comments that count them.

**The migration, `MovePriceToProducts`.** Generate it with the command of the guide. **EF Core writes it in an order that deletes the prices before copying them,** and its way back leaves a default of 0 in the table. Change it to this:

| Up | Down |
|---|---|
| 1. Drop `ck_inventory_entries_price`. First, because it locks the lotes until the end, so no change of price is lost | 1. Add `inventory_entries.price`, which **can** be null and has no default |
| 2. Add `products.price` | 2. The SQL below |
| 3. The SQL below | 3. `AlterColumn` to `NOT NULL` |
| 4. Drop `inventory_entries.price` | 4. Add `ck_inventory_entries_price` |
| 5. Add `ck_products_price` | 5. Drop `ck_products_price` and `products.price` |

```sql
-- Up. The last entry added, first among those with stock, and never a price of 0.
UPDATE products SET price = (
    SELECT e.price FROM inventory_entries e
    WHERE e.product_id = products.id AND e.price > 0
    ORDER BY (e.quantity > 0) DESC, e.id DESC
    LIMIT 1);

-- Down
UPDATE inventory_entries SET price = COALESCE(
    (SELECT p.price FROM products p WHERE p.id = inventory_entries.product_id), 0);
```

EF Core runs it in one transaction: if it fails, nothing changes.

**Tests, in the same commit:**

- **`PriceMigrationTests.cs`, new.** With `CreateEmptyDatabaseAsync()`: `Database.MigrateAsync("CreateProductsAndInventoryEntries")`, insert with SQL (the model no longer has the old column), `MigrateAsync()`, check, and `MigrateAsync("CreateProductsAndInventoryEntries")` to go back. Compare the columns and constraints with those of the start: this finds a default that was left.
- **`TestHelpers.cs`:** `InvalidProducts` needs `price` in every case, except those about a missing one, and new cases for each error. `InvalidEntries` and `UnreadableEntries` lose the price.
- **Every test that sends a product** now needs `price`, also those about something else, such as the deletions. In `ProductRequestTests`, set `Price = null`.
- **Two tests can hide a mistake.** A canceled request without `price` waits 20 seconds and fails with a text about a blocked query. "Unreadable" requests must still be unreadable for their own reason.
- Others: `AddProductTests`, `EditProductTests`, `DeleteProductTests` (its SQL has the price), `DataModelTests`, `InventoryTests` (also OpenAPI), `AddEntryTests`, `EditEntryTests`, `DeleteEntryTests` and `EntryRequestTests`.

### 2. `CVRA-35: Explain how to update and go back in the guides`

**`backend/README.md`:** the endpoints, the two tables of fields, "replaces the four values" and "the five values", the example data, and a new section, "Keep the prices of the entries", after "Tables".

Its commands, from the repository root. The database must be running, and nobody must be changing data:

| Task | Command |
|---|---|
| 1. See the products whose lotes have different prices | `docker compose exec database psql -U comvra -c "SELECT p.sku, p.name, string_agg(e.price \|\| ' x ' \|\| e.quantity, ', ' ORDER BY e.id) AS prices FROM products p JOIN inventory_entries e ON e.product_id = p.id GROUP BY p.id HAVING count(DISTINCT e.price) > 1 ORDER BY p.name"` |
| 2. Copy the database inside its container | `docker compose exec database pg_dump -U comvra -d comvra --format custom --file /tmp/comvra.dump` |
| 3. Take the copy out, next to the repository | `docker compose cp database:/tmp/comvra.dump ../comvra-before-prices.dump` |
| 4. Check the copy: it lists 3 lines with "TABLE DATA" | `docker compose exec database pg_restore --list /tmp/comvra.dump` |
| Undo the migration, from this branch, with the API stopped | `dotnet ef database update CreateProductsAndInventoryEntries --project backend/src/Comvra.Api` |

To recover the copy, with the API stopped. **It replaces all the data with that of the copy:**

```
docker compose cp ../comvra-before-prices.dump database:/tmp/comvra.dump
docker compose exec database pg_restore -U comvra -d comvra --clean --if-exists --single-transaction --exit-on-error /tmp/comvra.dump
```

- **Never write the copy with `>`.** Windows PowerShell changes the bytes, and the copy can't be read. These commands don't use it. The `\|` of the table above is only for Markdown: put the query in a code block.
- The copy is outside the repository, so that it can't be committed.
- The copy has the old tables. After recovering it, start the old code, not this branch, which would migrate again.
- To stop the API of the full app and leave the database running, use the command of the root README.

**The example data:**

```
docker compose exec database psql -U comvra -c "WITH p AS (INSERT INTO products (sku, name, description, price) VALUES ('DEMO-1', 'Paracetamol 500 mg', 'Box of 20 tablets', 2.50), ('DEMO-2', 'Digital thermometer', NULL, NULL) ON CONFLICT DO NOTHING RETURNING id, sku) INSERT INTO inventory_entries (product_id, quantity, cost, expiry_date, serial_number, location) SELECT p.id, e.* FROM p CROSS JOIN (VALUES (100, 1.25, CURRENT_DATE + 365, NULL, 'Shelf A'), (40, 1.10, CURRENT_DATE + 30, NULL, 'Shelf B'), (1, 1234.50, NULL, 'SN-0001', NULL)) AS e WHERE p.sku = 'DEMO-1'"
```

**Root `README.md`, line 35, and `deploy/README.md`, before "Update after a change in the code":** one sentence. The update to CVRA-35 deletes the price of each lote, with a link to the new section.

## Frontend tasks

For `frontend-dev`: only `frontend/`. It doesn't need the backend to be finished, except for the end-to-end tests. Each agent commits only its own paths.

### 1. `CVRA-35: Move the price from the lote form to the product form`

| File in `src/` | Change |
|---|---|
| `api.ts` | `price: number \| null` in `Product` and `ProductValues`. A new `productFields`, used by the form and to read the errors: without `price` in it, the error of the API is lost. `isProduct` requires a number or `null`. `Entry`, `entryFields` and `isEntry` lose the price |
| `productRules.ts` | `checkAmount` and `readAmount` move here from `entryRules.ts`, which imports them, as `trimText` today. Without the check for an empty text: `checkEntry` does it for the cost. In a product, empty gives `null` |
| `ProductForm.tsx` | The last field, with `inputMode="decimal"`, the hint between the label and the input, and `fieldProps('price', 'product-price-hint')`. To fill it in, compare with `null`: **`product.price ? … : ''` would erase a price of 0** |
| `EntryForm.tsx`, `entryRules.ts`, `entryColumns.ts` | Remove the price. The table, the names of the buttons and the panel come from `entryColumns` |
| `Products.tsx` | The column, `product.price === null ? 'Sin precio' : formatMoney(product.price)`, `colSpan={4}`, and the roles below |

"Sin precio" has the normal text color, so it needs no style and its contrast is that of the other cells.

### 2. `CVRA-35: Show each product in two lines in narrow windows`

**Roles.** A `<tr>` can't have two lines, so in narrow windows the table uses `display: grid`. Some browsers then forget that it is a table. `Products.tsx` writes the roles on every element of this table, also in wide windows: `table`, `rowgroup`, `row`, `columnheader` and `cell`, also in the row with the details. The table of lotes doesn't change.

**`styles.css`.** Outside any `@media`: `.sku` is 24% wide instead of 28%, and `.price` is `11.5rem`. From the block of `40rem`, remove `.sku`, `.total` and `.products … td.number`. Before that block, add:

```css
@media (max-width: 48rem) {
  .products,
  .products > thead,
  .products > tbody {
    display: block;
  }

  /* "Código" and a stock of 99.999.999 fit in one line. */
  .products > * > tr {
    display: grid;
    grid-template-columns: 4.75rem minmax(0, 1fr) max(7rem, 25%);
  }

  .products > * > tr > * {
    padding-inline: 0.5rem;
  }

  /* Code and name, above. */
  .products > * > tr > :nth-child(-n + 2) {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .products > * > tr > :nth-child(2) {
    grid-column: 2 / -1;
  }

  /* The price, below the code. */
  .products > * > tr > :nth-child(3) {
    grid-column: 1 / 3;
    width: auto;
    text-align: left;
  }

  .products > * > tr > .sku,
  .products > * > tr > .total {
    width: auto;
  }

  .products > tbody > .details > td {
    grid-column: 1 / -1;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--line);
  }

  /* The bar of a new product, also in its second line. */
  .products > tbody > .new > td:nth-child(3) {
    box-shadow: inset 0.25rem 0 var(--accent);
  }

  /* A larger number uses two lines, instead of covering another. */
  .products > tbody > tr > td.number {
    white-space: normal;
  }
}
```

The `>` matter: without them, the table of lotes inside the product would change too.

### 3. `CVRA-35: Test the price of the product from end to end`

| File in `e2e/` | Change |
|---|---|
| `products.e2e.ts` | Add with `1250,50`, reload, change, remove the price, and see "Sin precio" |
| `entries.e2e.ts` | No price in the lote, and `price: null` in the product. AC9 |
| `errors.e2e.ts`, `test.ts` | The field, the cells and the rows. `addDrill` sends `price: null` |
| `spanish.e2e.ts` | The formats of the price, now in the list. The highest price after saving without changes. The wrong price in "a product". `price` in the false answer of the list. 4 cells for each product. The narrow windows, below |
| `texts.e2e.ts` | `-1` and `10000000000` move from the lote to the product, the empty price disappears, and **22 texts become 21** |

"fits in 320 pixels" also runs at 641, 768 and 1280, with the product closed and open.

**To read the accessibility tree, use Chromium's:** `page.context().newCDPSession(page)` and `Accessibility.getFullAXTree`. Playwright's own `getByRole` and `ariaSnapshot` calculate the roles from the HTML, so they could pass with a broken table.

### 4. `CVRA-35: Describe the price of the product in the guide of the web app`

`frontend/README.md`: the fields and messages of a product, the column and "Sin precio", the fields of a lote, and the paragraph about commas and points, now for both.

**Unit tests** change with commits 1 and 2: `App`, `ProductForm`, `EditProduct`, `EntryForm`, `EditEntry`, `DeleteEntry`, `DeleteProduct`, `Entries.flow`, `api`, `entryRules` and `productRules`. Every false product needs `price`.

After commits 1 and 2, `npm run check`, `npm run build` and `npm test` pass. The end-to-end tests pass only when both agents have finished.

## Test strategy

| Criteria | Task | Test or check |
|---|---|---|
| AC1 | F1, F3 | `ProductForm.test.tsx`. `products.e2e.ts` |
| AC2 | B1, F1, F3 | `EditProduct.test.tsx`: saves the same value without changes, with none, 0 and the maximum. `EditProductTests`. `spanish.e2e.ts` |
| AC3 | F1 | `ProductForm.test.tsx`: each value of the table, and the request or none. `productRules.test.ts` |
| AC4 | B1 | `AddProductTests` and `EditProductTests`: missing gives text 13 and nothing changes, `null` is saved. OpenAPI says that it is required |
| AC5 | F1, F3 | `App.test.tsx`: a price, 0 and none. `spanish.e2e.ts` |
| AC6 | F2, F3 | `spanish.e2e.ts`: no sideways scroll, no cell wider than its place, and the lines of each text, at the 4 widths. Tester: looks at the pictures |
| AC7 | F2, F3 | `spanish.e2e.ts`, with Chromium's tree at 320 and 1280. Tester: the contrast, also in the open and the new product |
| AC8 | F1 | `ProductForm.test.tsx`: the label, `inputMode`, and `aria-describedby` with the error before the hint |
| AC9 | B1, F3 | `EditProductTests`: the lotes don't change. `entries.e2e.ts`: 3 lotes, one change |
| AC10 | B1, F1 | `AddEntryTests` and `EditEntryTests`: a sent price is ignored. `PriceMigrationTests`: the column isn't there. `EntryForm`, `Entries.flow` and `DeleteEntry` tests, also the names of the buttons |
| AC11, AC12 | B1 | `PriceMigrationTests`: every row of the rule's table, twice, and back |
| AC13 | B1, F1 | `AddProductTests`, `EditProductTests`, `DataModelTests` with `INSERT` and `UPDATE`, `ProductForm.test.tsx` |
| AC14 | F3 | `texts.e2e.ts` |
| AC15 | All | The three checks of the pull request |

| Who | Command |
|---|---|
| backend-dev | `dotnet format backend/Comvra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |
| frontend-dev | In `frontend/`: `npm ci`, `npm run check`, `npm run build`, `npm test` |
| tester, after both | All of the above, `npm run e2e`, and the commands of the new section of the guide |

**You check on Windows** the five points at the end of the spec. Make the copy first.

## Risks

| Risk | What reduces it |
|---|---|
| **The prices of the lotes are lost** by starting the full app without a copy | The warning in the three guides, and the copy before starting this branch |
| The order written by EF Core comes back if someone generates the migration again | `PriceMigrationTests` fails |
| The API and the web app are updated at different times | The order of the spec. A page left open can't erase a price |
| Safari and Firefox read the grid differently | The roles are written. Only Chromium is tested |
| A real screen reader reads something else | You check it with Narrator |

## What I tried

On 2026-12-30, on Linux, in a copy outside the repository, with .NET SDK 10.0.116, PostgreSQL 18 in Docker, Node 22.24.0 and Chromium:

- **The API:** each row of the contract for `price`, with `POST` and `PUT`, as above.
- **The migration:** every row of the rule's table, twice, and back, with the same columns and constraints as at the start.
- **The guide:** the query, the copy and its recovery, and the example data, with PowerShell 7.6 on Linux, adding `-T` because there was no terminal. The recovered lotes were identical to the original ones. The undo command, with Bash.
- **The list,** with the real API: at 320, 375, 640, 641, 768, 769 and 1280 pixels, closed and open, nothing scrolls sideways or is cut off. Chromium's tree has the table, the 4 titles and the 4 cells in order. In Chromium it is also right without the roles.
- **Existing tests:** with only the code changed, 225 of 487 fail in the web app, and about 120 of 370 in the backend. I didn't check the reason of each one.

**Not tried:** Windows and its PowerShell 5.1; the end-to-end tests and the full app, because building the images failed on this computer, at `dotnet tool restore` inside Docker; Safari, Firefox, phones and screen readers; an old version together with a new one.
