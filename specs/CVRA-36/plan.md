# CVRA-36: plan

## What you approve

1. **A small trigger in the database.** The other rules stop almost every way of changing the measure of a product with lotes. But one SQL statement that changes the product and its lotes together got through in my trial. The spec says "also for direct writes", so the trigger closes that gap. Without it, there is one less piece to maintain.
2. **Texts 6 and 7 appear only if a price was erased.** If the field was already empty, "Borramos el precio" would be false. When adding a product, the typed price stays: the spec asks to empty it only when editing.
3. **In windows just above 768 pixels, the name has less space:** about 172 pixels instead of 224. The price per kilo needs it to stay in one line.
4. **Numbers above the limits of AC15 can still be split,** such as a stock of `2.147.483.647` at 320 pixels, as today. The other option is that they cover the next column.
5. **After text 18, "Cancelar" loads that product again.** Its row then also shows its new name and price, not only the measure.

**One correction to the spec.** With the new tables and the old API, the spec says that the lotes fail. In my trial they load, but **weights lose their decimals without a warning:** 0,350 kg shows as 0. Editing that lote there could save the wrong quantity. The order of the update doesn't change, but the guide must say: never start the old API while there are products by weight. Nothing else in the spec is wrong or impossible.

No file outside `backend/`, `deploy/` and `frontend/` changes.

## API contract and data changes

Fixed here, so that both agents can work at once. Text numbers are those of the spec.

**Product**, in every answer. `measure` goes between `description` and `price`:

```json
{"id":1,"sku":"QU-1","name":"Queso","description":null,"measure":"weight","price":12500.00,"totalQuantity":1251.6}
```

**Lote**, in every answer. `measure` goes after `id`:

```json
{"id":1,"measure":"weight","quantity":0.35,"cost":9800.00,"expiryDate":null,"serialNumber":null,"location":null}
```

`POST` and `PUT` take the same fields, without `id` and `totalQuantity`. In answers, `quantity` and `totalQuantity` have no extra zeros: `5` and `0.35`, not `5.000` and `0.350`.

| Request | Answer |
|---|---|
| `measure` missing, `null`, `""`, `"liter"` or `"Weight"` | 400, `errors.measure` = text 17, together with the errors of the other fields |
| `measure` of another type, such as `5` | 400 without `errors`, as the other texts |
| `quantity` missing or `null` | 400, "Escribí una cantidad." |
| `quantity` negative, too high, or with too many decimals | 400, `errors.quantity`: today's text, then 13 or 14, then 15 or 16. Only the first that applies |
| By unit, more than 1 with a serial number | 400, today's text, after the ones above |
| `quantity` wrong, and `measure` also wrong | Text 17, and for the quantity only "missing" or "negative" |
| By unit, `1.0` | Accepted, saved as 1 |
| `quantity` of another type, or too large to read, such as `1e30` | 400 without `errors`, as the cost |
| Product with lotes, another `measure` | 409, `errors.measure` = text 8 |
| Lote with a `measure` that isn't that of its product | 409, `errors.measure` = text 18 |
| The product or lote doesn't exist | 404, as today. Wrong values still give 400 first |

**Database**

| Table | Change |
|---|---|
| `products` | `measure text NOT NULL`, without a default. `ck_products_measure`: `measure IN ('unit', 'weight')`. `ak_products_id_measure`: unique `(id, measure)` |
| `inventory_entries` | `measure text NOT NULL`, without a default. `quantity numeric(13,3)` |
| | `fk_inventory_entries_product`, the same name, now `(product_id, measure)` to `products (id, measure)` |
| | `ck_inventory_entries_quantity`: `quantity >= 0 AND quantity <= CASE measure WHEN 'unit' THEN 2147483647 ELSE 999999.999 END`. It also rejects `NaN`, which PostgreSQL orders above every number |
| | `ck_inventory_entries_quantity_whole`: `measure = 'weight' OR quantity = trunc(quantity)` |
| | `ck_inventory_entries_serial_number_quantity`: also accepts `measure = 'weight'` |
| | Trigger `tr_inventory_entries_measure`: the measure of a lote never changes |

**Why a copy of the measure in each lote:** a check can only read its own row, and the foreign key makes PostgreSQL lock the product. So two changes at once wait for each other. Saving a product with the same measure doesn't wait.

## Backend / deploy tasks

For `backend-dev`: only `backend/` and `deploy/`.

### 1. `CVRA-36: Add how each product is sold`

**Model.** `Measure` is a `string` in both entities, with two constants, not an `enum`: an unknown value must reach the validation. It is `required` in `Product`. In `InventoryEntry` it isn't, because EF Core fills it in from the product when both are added together. In `ComvraDbContext`, use `HasAlternateKey` and `HasPrincipalKey`. EF Core also adds an index on `(product_id, measure)`: name it `ix_inventory_entries_product_measure`.

**Validation.**
- `Measure`: `[Required]` and `[AllowedValues("unit", "weight")]`, both with text 17. Don't use `[JsonRequired]`, which gives no `errors`.
- `Quantity` is `decimal?`, with `[Required]` and one new attribute that replaces `[Range]` and `[OneUnitWithSerialNumber]`. It reads the measure from `ObjectInstance`, and gives the first error in the order of the contract.

**From a database error to its answer:**

| Operation | What happens | Answer |
|---|---|---|
| `PUT` product | Error of `fk_inventory_entries_product` | 409, text 8 |
| `POST` lote | The same error. Then look for the product | It exists: 409, text 18. It doesn't: 404 |
| `PUT` lote | Add `Measure == request.Measure` to its `WHERE`. If it changes 0 rows, look for the lote | It exists: 409, text 18. It doesn't: 404, as today |
| `DELETE` product | The same error | 409, as today |

`PUT` lote doesn't write the measure. A `POST` with a repeated serial number and also the wrong measure gives the error of the serial number first.

**Quantities.** `TotalQuantity` is `decimal`, and the sum has no cast to `long`. Remove the zeros with `quantity / 1.000m`, in a static method called from the `Select`. Don't redeclare the property in the record: that moves it to the end of the JSON.

**The migration, `AddMeasure`.** Generate it with the command of the guide, then change this. As generated, it fails if there is any product.

- **Up:** keep `DropForeignKey` first, because it locks both tables. Both `AddColumn` get `defaultValue: "unit"`, each followed by an `AlterColumn` with `oldDefaultValue: "unit"`, which removes the default. At the end:

```sql
CREATE OR REPLACE FUNCTION reject_measure_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'The measure of an entry can''t change.'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'tr_inventory_entries_measure';
END $$;
CREATE TRIGGER tr_inventory_entries_measure BEFORE UPDATE ON inventory_entries
    FOR EACH ROW WHEN (OLD.measure IS DISTINCT FROM NEW.measure) EXECUTE FUNCTION reject_measure_change();
```

  `OR REPLACE` matters: recovering an old copy leaves the function there, and the next update would fail.

- **Down:** first, the SQL below. Then what EF Core generated:

```sql
LOCK TABLE inventory_entries, products;
DO $$
DECLARE
    found bigint;
    examples text;
BEGIN
    SELECT count(*), string_agg(sku, ', ' ORDER BY id) FILTER (WHERE place <= 5) INTO found, examples
    FROM (SELECT id, sku, row_number() OVER (ORDER BY id) AS place FROM products WHERE measure = 'weight') AS p;
    IF found > 0 THEN
        RAISE EXCEPTION 'Nothing was changed. % product(s) are sold by weight, which the old version cannot keep. The first ones: %. Delete them, or recover a copy made before.', found, examples;
    END IF;
END $$;
DROP TRIGGER tr_inventory_entries_measure ON inventory_entries;
DROP FUNCTION reject_measure_change();
```

**Tests, in the same commit:**
- **`MeasureMigrationTests.cs`, new,** like `PriceMigrationTests`: data, up twice, back, the same tables as at the start; and with a product by weight without lotes, the message and no change.
- **`PriceMigrationTests` must stop at `MovePriceToProducts`,** not at the last migration. Otherwise it compares the new columns too.
- **Two changes at once,** in both orders: hold one in an open transaction, use `WaitForBlockedQueryAsync`, then commit.
- **`DataModelTests`:** the direct writes of AC3, AC11 and AC12, also the statement that changes both tables. Its existing SQL needs `measure`.
- **`TestHelpers.cs`:** in `UnreadableEntries`, `2.5`, `1.0` and `3000000000` can now be read. Move them to the invalid or accepted cases.
- **Every product and lote in the other tests needs `measure`.** Without it, a test about something else could pass because of text 17.

### 2. `CVRA-36: Explain products by weight in the guides`

**`backend/README.md`:** the endpoints, both tables of fields, "the four values" and "the five values", `1.0` in "Numbers must be JSON numbers", the two new 409, the log lines, and the example data:

```
docker compose exec database psql -U comvra -c "WITH p AS (INSERT INTO products (sku, name, description, price, measure) VALUES ('DEMO-1', 'Paracetamol 500 mg', 'Box of 20 tablets', 2.50, 'unit'), ('DEMO-2', 'Digital thermometer', NULL, NULL, 'unit'), ('DEMO-3', 'Cheese', NULL, 12500, 'weight') ON CONFLICT DO NOTHING RETURNING id, sku, measure) INSERT INTO inventory_entries (product_id, measure, quantity, cost, expiry_date, serial_number, location) SELECT p.id, p.measure, e.quantity, e.cost, e.expiry_date, e.serial_number, e.location FROM p JOIN (VALUES ('DEMO-1', 100, 1.25, CURRENT_DATE + 365, NULL, 'Shelf A'), ('DEMO-1', 40, 1.10, CURRENT_DATE + 30, NULL, 'Shelf B'), ('DEMO-1', 1, 1234.50, NULL, 'SN-0001', NULL), ('DEMO-3', 0.350, 9800, CURRENT_DATE + 20, NULL, 'Fridge')) AS e (sku, quantity, cost, expiry_date, serial_number, location) USING (sku)"
```

It prints `INSERT 0 4`, and `INSERT 0 0` the second time.

**A new section, "Go back from products by weight",** after "Keep the prices of the entries":
- Copy the database first, with steps 2 to 4 of that section and the name `comvra-before-weight.dump`.
- See the products by weight: `docker compose exec database psql -U comvra -c "SELECT sku, name FROM products WHERE measure = 'weight'"`. Delete them and their entries in the app.
- Stop the API, and from this version run `dotnet ef database update MovePriceToProducts --project backend/src/Comvra.Api`, or with only Docker, the `migrations` image with that name.
- Never start the old API while there are products by weight.
- The way back of CVRA-35 now also needs this one first.

**`deploy/README.md`:** one sentence. During the update to CVRA-36, saving fails from command 8 until command 11 ends.

## Frontend tasks

For `frontend-dev`: only `frontend/`. Only the end-to-end tests need the backend.

### 1. `CVRA-36: Choose how a product is sold and write weights`

| File in `src/` | Change |
|---|---|
| `api.ts` | `Measure = 'unit' \| 'weight'`, in `Product` and `Entry`. `isProduct` and `isEntry` require it, and a whole number only by unit. `productFields` has `measure` before `price`. `saveEntry` also reads the error `measure`, which isn't in `entryFields` because the form doesn't show it |
| `format.ts` | `formatQuantity(value, measure)`: by weight, always 3 decimals, a normal space and `kg`. `formatPrice(price, measure)`: adds ` por kilo`, with U+00A0 between "por" and "kilo". `formatQuantityToEdit`: `toFixed(3)` with a comma |
| `entryRules.ts` | `checkEntry(typed, measure)`. A weight is `/^(\d+(,\d{1,3})?\|\d+\.\d{1,2}\|0\.\d{3})$/`. Order: empty, negative, text 12, text 14. By weight, no rule for the serial number |
| `useForm.tsx` | A function that sets fields and clears their errors. The focus of an error can go to the chosen option of a group |
| `ProductForm.tsx` | The field and the price, below |
| `EntryForm.tsx` | Labels, hint and `inputMode="decimal"` by measure: `entry?.measure ?? product.measure`. A 409 with `errors.measure` goes to `setGeneralError`: the form has no such field, so `showFieldErrors` would fail |
| `entryColumns.ts`, `Entries.tsx`, `DeleteEntry.tsx` | The title of the cost depends on **the measure of the lote**, not of the product in the list, which can be old |
| `Total.tsx`, `Products.tsx` | AC6, below |

**"¿Cómo se vende?"** is a `<fieldset role="radiogroup">` with a `<legend>` and two radio buttons. The error and the hint are in the `aria-describedby` of both buttons, so they are read when one gets the focus. `aria-invalid` goes on the group. While saving, a change is ignored: radio buttons have no `readOnly`.

**The price, when editing:**

| Change | Price field | Text |
|---|---|---|
| To the other option, with something written | Empty | 6 or 7 |
| To the other option, already empty | Empty | None |
| Back to the saved option | The saved price, also if another one was typed | None |

The text is below the price and in its `aria-describedby`, and goes to `announce` when it appears.

**AC6, an open page.** `Total` already asks for the product after each change of a lote, and also after "Cancelar" when a save was rejected with 409. Today it uses only the total. Now it also gives the product to `ProductTable`, which uses it instead of the one of the list, for its row and the next form. The product stays open.

### 2. `CVRA-36: Keep each number in one line in the list`

In `styles.css`:

```css
.price { width: 14.25rem; }
.total { width: 10rem; }

/* "por kilo" and "kg" can go on the line below. Outside @media, or a high price scrolls the page. */
.products > tbody > tr > td.number { white-space: normal; }
```

In the block of `48rem`, the third column is `max(7.5rem, 25%)` instead of `max(7rem, 25%)`, and the rule for `td.number` is removed. The two options also need a style, because `.field input` is 100% wide and `.field label` is bold.

### 3. `CVRA-36: Test products by weight from end to end`

| File in `e2e/` | Change |
|---|---|
| `test.ts` and all the others | `measure` in every request and false answer |
| `products.e2e.ts` | AC1, and AC2 with the keyboard only |
| `entries.e2e.ts` | AC6, AC8, AC9 with 0,001, 0,350 and the maximum, and AC10 |
| `spanish.e2e.ts` | The formats by weight. In "fits", products of both kinds with the values of AC15, and **also 769 pixels**. A new check: no number is split. In the accessibility tree, "por kilo" and "kg" |
| `texts.e2e.ts` | `2147483648` by unit and `1000000` by weight. **21 texts become 23.** Text 8 in its own test, like the one about deleting |

"No number is split" must read each character's position. Counting lines isn't enough, because "por kilo" can be on the second one.

### 4. `CVRA-36: Describe products by weight in the guide of the web app`

`frontend/README.md`: the fields of products and lotes, the list, the new messages, and how to write a weight next to "How to write an amount".

**Unit tests** change with commit 1. After commits 1 and 2, `npm run check`, `npm run build` and `npm test` pass.

## Test strategy

`backend-dev` writes the tests of B1, and `frontend-dev` those of F1 to F3, also the end-to-end ones. The tester runs everything, adds what is missing, and does the checks marked "Tester".

| Criteria | Task | Test or check |
|---|---|---|
| AC1, AC2 | B1, F1, F3 | `ProductForm.test.tsx`, `EditProduct.test.tsx`: each row of the price table. `AddProductTests`, `EditProductTests`. `products.e2e.ts` |
| AC3, AC4 | B1, F1 | `EditProductTests`, `DataModelTests`, with quantity 0. Both orders at once. `EditProduct.test.tsx`: text 8 and the focus |
| AC5 | B1 | `ProductRequestTests`, `EntryRequestTests`, and the four `POST` and `PUT`. OpenAPI says that it is required |
| AC6 | B1, F1, F3 | `AddEntryTests`, `EditEntryTests`. `Entries.flow.test.tsx`, `entries.e2e.ts` |
| AC7, AC8, AC9 | B1, F1, F3 | `entryRules.test.ts`: every value of the table. `EntryForm.test.tsx`: sent or not. `format.test.ts`. `InventoryTests`: the exact total. `entries.e2e.ts` |
| AC10, AC11, AC12 | B1, F1 | `EntryRequestTests`, `DataModelTests` with `INSERT` and `UPDATE`, `entryRules.test.ts` |
| AC13, AC14 | F1 | `App`, `EntryForm`, `DeleteEntry` and `Entries.flow` tests |
| AC15, AC16 | F2, F3 | `spanish.e2e.ts` at the 5 widths, with Chromium's tree. Tester: the pictures and the contrast |
| AC17 | F1, F3 | `ProductForm.test.tsx`: names, descriptions and announcements. `products.e2e.ts` |
| AC18, AC19 | B1 | `MeasureMigrationTests`. Tester: the commands of the guide |
| AC20, AC21 | F3, all | `texts.e2e.ts`. The three checks of the pull request |

The commands are those of "Checks" in the root `README.md`. **You check on Windows** the five points at the end of the spec.

## Risks

| Risk | What reduces it |
|---|---|
| The old API runs with products by weight, and loses decimals | The order of the update, and the warning in the guide |
| Someone generates the migration again and loses the changes by hand | `MeasureMigrationTests` fails |
| EF Core doesn't know the trigger, so its model doesn't show it | A comment in `ComvraDbContext`, and a test of the direct write |
| Other fonts are wider than the ones tried | Three fonts tried, and the e2e test. You check at 400% zoom |
| A real screen reader reads something else | You check it with Narrator |

## What I tried

On 2026-12-31, on Linux, in a copy outside the repository, with .NET SDK 10.0.116, PostgreSQL 18, Node 22.24.0 and Chromium:

- **The API:** almost every row of the contract, with the answers above. The four errors of a wrong product come together.
- **Two changes at once:** in both orders, holding the first one open, the second waited and got text 8 or 18. In 60 pairs of requests sent together, only one of the two was saved each time.
- **The migration,** with `dotnet ef`: up twice and back, with the same data and the same tables as before. With a product by weight and no lotes, it stopped with the message and changed nothing. Recovering an old copy and updating again works.
- **Direct writes:** 1,5 by unit, `NaN`, above each maximum, another measure, and both tables at once are all rejected.
- **Weights:** every value of "Typing a weight". In JavaScript, one million random weights up to the maximum of a lote, and another million up to 1.000.000.000.000 kg in total, were exact. Near 9.000.000.000.000 kg, some weren't.
- **The list,** with a copy of its HTML and the real styles, at 320, 641, 768, 769 and 1280 pixels, with three fonts. Today's styles split `999.999,999 kg`. With the ones above, no number up to the limits is split, and the page doesn't scroll sideways. In the wider fonts, `$ 12.500,00 por kilo` already uses two lines at 320 pixels.
- **The two options:** in Chromium's tree, with the question, error and hint, and the arrow keys choose.
- **The old API with the new tables,** and the example data, twice.

**Not tried:** the React code, the end-to-end tests, the full app and its images; the existing tests with the new code, because they need `measure` first; the commands of the guide through Compose; an old web app with the new API; Windows, Safari, Firefox, phones and screen readers.

**Seen, but not part of this story:** the cost and the price of the database also accept `NaN` in a direct write.
