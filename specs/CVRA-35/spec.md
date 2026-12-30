# CVRA-35: Give each product one selling price

## User story
As a shop owner, I want one selling price per product, so that I change it once and it applies to all my stock.

Today each lote (stock entry) has its own price. To raise the price of a product with 5 lotes, the owner edits 5 lotes.

## Scope / Out of scope
In scope:
- The price of a product: in the database, the API, the product form and the list of products.
- The price of the lotes, and the rule that gives a price to existing products.
- The tests and guides that these changes affect.

Out of scope:
- From the story: price history, discounts, and raising many prices at once.
- Changing the price from the list or from the form of a lote. After buying at a new cost, the owner saves the lote and then edits the product.
- Calculating the price from the cost, or warning that it is below the cost.
- Selling (CVRA-37) and selling by weight (CVRA-36).

The rest of this spec follows the recommended answers to the [open questions](#open-questions). Another answer changes the parts marked (Q1) to (Q6).

### Behavior
- The product form has a new last field, the price. It is optional (Q3).
- The list of products has a new column, "Precio", between "Nombre" and "Stock". A product without a price shows "Sin precio", never "$ 0,00" or "-".
- **0 is a real price.** It shows as `$ 0,00` and is only saved if someone writes it.
- A lote no longer has a price (Q1). It disappears from its form, its table, the names of its buttons for screen readers, and the panel before deleting it. The cost stays.

### Rule for existing products (Q2)
The migration gives each product the price of one of its lotes, chosen in this order:
1. Ignore the lotes with price 0.
2. Prefer the lotes with stock (quantity above 0) over the used-up ones.
3. Take the one that was added last.

| The product has | Its price |
|---|---|
| No lotes | Sin precio |
| Only lotes with price 0 | Sin precio |
| Lotes at 200 and then 150, both with stock | 150 |
| A lote at 100 with stock, and a newer used-up one at 120 | 100 |
| Only used-up lotes, at 90 and then 100 | 100 |
| A lote at 0 with stock, and a used-up one at 100 | 100 |

**What the data can tell.** A lote has no creation or change date, only an id, which PostgreSQL gives in increasing order. So the app knows which lote was *added* last, but not which price was *changed* last. An old lote whose price was corrected yesterday still counts as old.

### Values of the price
The same limits and typing rules as the cost today.

| Typed | Result |
|---|---|
| `1250`, `1250,5`, `1250,50`, `1250.50`, `0` | Accepted |
| Empty, or only spaces | Accepted: no price (Q3) |
| `-1` | Rejected, with text 6 |
| `1.250`, `1,250`, `1.250,00`, `$ 1250`, `12,555`, `abc` | Rejected, with text 7 |
| `9999999999,99` | Accepted, the maximum |
| `10000000000` | Rejected, with text 8 |

When editing, the field contains `1250,00`, or is empty without a price. Saving without changes never changes the price.

## Texts
The wording is final once the spec is approved.

| # | Where | Today | New |
|---|---|---|---|
| 1 | Product form, label | - | Precio de venta (opcional) |
| 2 | Product form, hint below 1, also read aloud | - | Lo que le cobrás al cliente por cada unidad. Si todavía no lo sabés, dejá el campo vacío. |
| 3 | List of products, column | - | Precio |
| 4 | List of products, no price | - | Sin precio |
| 5 | Product: price with more than 2 decimals. Only in the API | In a lote | El precio puede tener 2 decimales como máximo. |
| 6 | Product: negative price. Web and API | In a lote | El precio no puede ser menor que 0. |
| 7 | Product: price written wrong. Only in the web app | In a lote | Escribí el precio sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50. |
| 8 | Product: price too high. Web and API | In a lote | El precio no puede ser mayor que 9.999.999.999,99 pesos. |
| 9 | Lote form, label | Precio por unidad (obligatorio) | Removed (Q1) |
| 10 | Lote, column and panel before deleting | Precio | Removed (Q1) |
| 11 | Buttons of a lote (read aloud) | Editar lote: cantidad 5, costo $ 12,50, precio $ 1.250,00, vencimiento… | Editar lote: cantidad 5, costo $ 12,50, vencimiento… The same for "Borrar lote" |
| 12 | Empty price. Web and API | Escribí un precio. | Removed (Q1, Q3) |

5 to 8 keep their words from CVRA-34 and move to the product. The other texts don't change, such as "Se guardaron los cambios de “X”."

**Glossary:** "Precio de venta" in the form, "Precio" in the table. It replaces "Precio por unidad". "Costo por unidad" stays.

## API, migration and update
**API**
- Every answer with a product has `price`: a number, or `null` without a price.
- `POST /products` and `PUT /products/{id}` take `price`: a number or `null`. The field must be present (Q4).
- Entries no longer have `price`, in answers or requests. If one is sent, it is ignored, like any unknown field.
- Statuses and the format of the errors don't change. A wrong price has the key `price`.

**Migration.** One new migration adds the price of the product, applies the rule, and drops the price of the lotes. The existing migration isn't edited. The API still never changes tables: the migration runs with its command, as today.

- **It deletes data (Q1).** The separate price of each lote is lost. Only a copy of the database made before can bring it back.
- **The start command of the full app runs it too,** on the same database as daily development. On Windows, only starting the app from this branch is enough to lose those prices.
- The guide gives a command to copy the database, and this query, which lists the products whose lotes have different prices. Both run **before** the migration, because afterwards the differences are gone:

```sql
SELECT p.sku, p.name, string_agg(e.price || ' x ' || e.quantity, ', ' ORDER BY e.id)
FROM products p JOIN inventory_entries e ON e.product_id = p.id
GROUP BY p.id HAVING count(DISTINCT e.price) > 1 ORDER BY p.name;
```

**Order: migration, API, web app, close together.** This is already the order of the guides.

| Mix | What happens |
|---|---|
| New tables, old API | The list of products works. The lotes fail |
| Old tables, new API | The list of products fails |
| New API, old web app | The list works. The lotes don't load. Saving a product is rejected, so its price isn't erased (Q4) |
| Old API, new web app | The list of products doesn't load |

**Going back.** Undo the migration with the code of this branch, and then return to the old code. Every lote gets the price of its product, or 0 without a price, because the old column can't be empty. The original prices of the lotes don't come back.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, one price that can be set and changed:
- **AC1** Given the form to add a product, when it is saved with `1250,50` or with the price empty, then the list shows `$ 1.250,50` or "Sin precio".
- **AC2** Given a product with or without a price, when it is edited, then the price can be set, changed or removed, and saving without changes keeps it, up to the maximum.
- **AC3** Given each value of "Values of the price", when the form is saved, then the result is the one in the table, and nothing is sent if it is rejected.
- **AC4** (Q4) Given a `POST` or `PUT` of a product without the field `price`, when it is sent, then the answer is 400 and nothing changes. With `null`, it is saved without a price.

Jira criterion 2, the list:
- **AC5** Given products with a price, with price 0 and without one, when the list is shown, then they show `$ 1.250,00`, `$ 0,00` and "Sin precio".
- **AC6** (Q5) Given a window 320 pixels wide, when the list is shown, then:
  - The page doesn't scroll sideways, nothing is cut off or overlaps, and no text is smaller than today.
  - "Yerba", "Galletitas", the four titles, a price up to `$ 99.999.999,99` and a stock up to `99.999.999` each stay in one line. Higher values can use two.
  - The same is true at 641, 768 and 1280 pixels, and when a product is open.
- **AC7** Given the list at 320 and at 1280 pixels, when its accessibility tree is read, then it is a table with 4 column headers, and each row gives code, name, price and stock in that order. "Sin precio" is real text with a contrast of at least 4.5 to 1, not only a color or an icon.
- **AC8** Given the price field, when a screen reader reaches it, then it gets the label, the hint and, after a mistake, the error before the hint. Phones show the keyboard with decimals.

Jira criterion 3, all the stock:
- **AC9** Given a product with 3 lotes, when its price is changed once, then the list shows the new price, and the quantities and costs of the lotes don't change.
- **AC10** (Q1) Given any lote, when it is listed, added, edited or about to be deleted, then no price is shown, asked or read aloud, and the API and the database have none.

Jira criterion 4, existing products:
- **AC11** (Q2) Given a database with the previous migration and every case of the rule's table, when the migration runs, then each product has the price of the table, and the other values of products and lotes are the same. Running it again changes nothing.
- **AC12** Given a migrated database, when the migration is undone, then each lote has the price of its product, or 0.

Jira criterion 5, no negatives:
- **AC13** Given a price of -0,01, when it is saved through the form, the API or directly in the database, then it is rejected and nothing changes. The form and the API give text 6.

General:
- **AC14** Given each rule of the price that the API and the web app share, when the same wrong value goes to both, then they give the same text.
- **AC15** Given the pull request, when its checks run, then `frontend`, `backend` and `e2e` pass.

## Edge cases
- **Two people change a product at once:** the last save wins, as today, now also for the price.
- **A page left open during the update** doesn't load the lotes. If someone adds a lote there, it is saved without its price, but the page says "No sabemos si el lote se agregó", and saving again repeats it. Reload every open page after updating.
- **A product without a price in CVRA-37:** that spec decides whether to ask for the price or block the sale. It must not use 0.
- **CVRA-36, by weight:** text 2 says "por cada unidad", so that story must change it.

## Tests and guides that change
- **Backend tests:** products (add, edit, list, rules, data model), entries (add, edit, delete, rules), deleting a product, the shared helpers, and a new migration test that starts with data.
- **Web app tests:** product and entry forms and rules, `api.test.ts`, `App.test.tsx`, `Entries.flow.test.tsx`, and editing and deleting an entry.
- **End-to-end tests:** all the files that fill in or send a price of a lote, or read the row of a product. In `texts.e2e.ts`, the number of texts goes from 22 to 21, because "Escribí un precio." disappears. "fits in 320 pixels" gets the new column.
- **`backend/README.md`:** the endpoints, the rules of both requests, **the command with example data, which would fail,** and how to copy, check and go back.
- **`frontend/README.md`:** the fields of products and lotes.
- **Confluence:** decided in the documentation phase.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-30.

1. **What happens to the price of the lotes?**
   - **Recommended: remove it** from the screen, the API and the database. There is only one price, so no one can read or change the wrong one. Consequence: **the separate prices are deleted for good,** and only a copy made before keeps them.
   - Alternative: hide it, but keep the column. Nothing is lost, but the database keeps old prices that look valid, new lotes need an empty or invented one, and a later story must remove it.
   - Alternative: keep it as an exception to the price of the product. It goes against criterion 3.
2. **Which price do existing products get?**
   - **Recommended: the last lote added, first among those with stock, and never 0.** It is usually the most recent price. Consequence: it can be wrong if an older lote was corrected later, so the owner checks the products in the query. A product that was really free becomes "Sin precio".
   - Alternative: the highest price. It avoids selling too cheap, but one typing mistake wins forever.
   - Alternative: no price if the lotes differ. Nothing is guessed, but the owner writes more prices by hand.
3. **Can a product have no price?**
   - **Recommended: yes, and the list says "Sin precio".** Products without lotes have no price to copy, and the owner can add a product before deciding. Consequence: a price can be forgotten, and CVRA-37 must handle it.
   - Alternative: required in the form. New products always have one, but an existing product without a price can't even have its name corrected until someone writes one, and people may write 0 to get past it.
4. **What if a program saves a product without sending `price`?**
   - **Recommended: reject it with 400.** Otherwise a page left open since before the update would **erase the price without a warning** when someone corrects a name. Consequence: it differs from the description, which can be left out.
   - Alternative: treat it as no price, like the description. Simpler, with that risk.
5. **How do four values fit at 320 pixels?** That is also a normal screen with a zoom of 400%, so it matters for low vision. In a trial, four columns left no room for the name: it had one letter per line, under the price.
   - **Recommended: two lines per product in narrow windows,** code and name above, price and stock below, with the titles in the same places. The text keeps its size and the reading order doesn't change. Consequence: each product is taller, so fewer fit on the screen.
   - Alternative: scroll the list sideways. Less work, but with zoom the price is out of sight.
   - Alternative: show the price only in the open product when it is narrow. It doesn't meet criterion 2 there.
6. **What is the field called?**
   - **Recommended: "Precio de venta",** which can't be confused with the cost and will still be right by weight. Consequence: one more word than in the table.
   - Alternative: keep "Precio por unidad", which CVRA-36 would change.

## What was checked, and what wasn't
On 2026-12-30.

- **Read:** the code of the API, the web app and the migration, the end-to-end tests, and the guides. The behavior of the mixes of versions comes from reading, not from a trial.
- **Tried, the rule, the way back and the query:** as SQL on simplified tables in PostgreSQL 16. They gave the results of this spec. The app uses PostgreSQL 18.
- **Tried, the list:** a copy of it with the real styles, in Chrome on Linux. At 320 pixels, two lines per product fit and are still a table for screen readers. The highest price and the highest stock don't fit in one line together. Just above 640 pixels, four columns are tight, so the plan may use two lines up to a wider window.
- **Not checked:** the migration with EF Core and Q4 in .NET, because this computer has no .NET; Windows; a real screen reader; phones and other browsers; the wording with a real shop owner.

## What the human checks on Windows before merging
**Before starting this branch,** copy the database if you want to keep the prices of the lotes, and run the query. Starting the full app already deletes them.
1. Start the full app. The prices follow the rule, and products without a usable price say "Sin precio".
2. Change the price of a product with several lotes. The list shows it, and the lotes have no price.
3. Add a product without a price, and then edit it and write one. Try `-1` and `1.250`: both are rejected.
4. Set the browser's zoom to 400%. You can read the code, name, price and stock without scrolling sideways.
5. If you can, turn on Narrator. It reads the title "Precio" with each price, and the hint of the field.

To return to develop before the merge, undo the migration first, from this branch. Otherwise the lotes don't load.
