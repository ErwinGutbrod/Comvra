# CVRA-36: Sell by unit or by weight

## User story
As a shop owner, I want some products measured in kilos, so that I can manage what I sell by weight, such as cheese or ham.

Today every quantity is a whole number, so 350 grams of cheese can't be saved.

**Assumption:** the first shop is an almacén. This isn't confirmed. If it is another kind of shop, ask first whether it sells by weight.

## Scope / Out of scope
In scope: how each product is sold, and its quantities, stock, costs and prices by weight, in the database, the API and the screens.

Out of scope: connecting a scale; liters, meters or grams; converting units into kilos; selling (CVRA-37) and warnings (CVRA-39).

The rest of this spec follows the recommended answers to the [open questions](#open-questions). Another answer changes the parts marked (Q1) to (Q6).

### Behavior
- The product form has a new field, "¿Cómo se vende?", just above the price. Its two options are always visible: "Por unidad", already chosen in a new product, and "Por peso, en kilos".
- By weight, the price and the cost are per kilo. The labels and hints change as soon as the option changes.
- **The measure can change only while the product has no lotes (Q1).** Used-up lotes count too.
- **When editing, changing it empties the price field (Q1),** because $ 3.000 per piece isn't $ 3.000 per kilo. A text says so. Going back to the saved option brings the saved price back.
- By weight, a serial number is allowed with any quantity (Q5). By unit, it is still only with 0 or 1.

### Typing a weight (Q2)

| Typed | Result |
|---|---|
| `0,350`, `0,35`, `0.350`, `0.35` | 0,350 kg |
| `12`, `12,5`, `12.5` | 12,000 kg and 12,500 kg |
| `1,250`, `1.25` | 1,250 kg |
| `1250` | 1.250,000 kg |
| `0` | 0,000 kg, a used-up lote |
| **`1.250`**, `12.500` | **Rejected, with text 12:** it could be 1,250 kg or 1250 kg |
| `1.250,5`, `1,2505`, `0,350 kg`, `350 g`, `,350`, `abc` | Rejected, with text 12 |
| `-1` | Rejected, with the text of today |
| `999999,999` | Accepted, the maximum of a lote |
| `1000000` | Rejected, with text 14 |

So a comma always works. A point works with 1 or 2 decimals, as in amounts, and also with 3 after a single 0, because `0.350` can't be a thousand.

Quantities by unit, prices and costs keep the rules of today.

### Showing a weight (Q3, Q4)

| Where | By unit, as today | By weight |
|---|---|---|
| Stock, and quantity of a lote | `1.250` | `0,350 kg`, `1.250,000 kg`, `0,000 kg` |
| Price in the list | `$ 1.250,00` | `$ 12.500,00 por kilo` |
| Product without a price | Sin precio | Sin precio |
| Cost of a lote | "Costo", `$ 1.250,00` | "Costo por kilo", `$ 9.800,00` |
| Quantity field, when editing | `1250` | `0,350`, `1250,000` |

## Texts
The wording is final once the spec is approved.

| # | Where | Today | New |
|---|---|---|---|
| 1 | Product form, new field | - | ¿Cómo se vende? |
| 2 | Its options | - | Por unidad / Por peso, en kilos |
| 3 | Hint of 1, only when editing | - | Solo se puede cambiar si el producto no tiene lotes. |
| 4 | Price label, by weight | Precio de venta (opcional) | Precio de venta por kilo (opcional) |
| 5 | Price hint, by weight | Lo que le cobrás al cliente por cada unidad. Si todavía no… | Lo que le cobrás al cliente por cada kilo. Si todavía no lo sabés, dejá el campo vacío. |
| 6 | Below the price, after changing to weight. Also read aloud | - | Borramos el precio de este campo porque era por unidad. Escribí el precio por kilo. |
| 7 | The same, after changing to unit | - | Borramos el precio de este campo porque era por kilo. Escribí el precio por unidad. |
| 8 | Product: change with lotes. Web and API | - | No se puede cambiar cómo se vende porque este producto tiene lotes. Los lotes con cantidad 0 también cuentan. Borrá los lotes o agregá otro producto. |
| 9 | Lote form, quantity label, by weight | Cantidad (obligatoria) | Cantidad en kilos (obligatoria) |
| 10 | Its hint, by weight | - | Por ejemplo: 0,350 son 350 gramos. |
| 11 | Lote form, cost label, by weight | Costo por unidad (obligatorio) | Costo por kilo (obligatorio) |
| 12 | Weight written wrong. Only web | - | Escribí los kilos con coma, sin puntos de miles y con 3 decimales como máximo. Por ejemplo: 1,250 es un kilo y 250 gramos. |
| 13 | Quantity by unit too high. Web and API | Only web | La cantidad no puede ser mayor que 2.147.483.647. |
| 14 | Weight too high. Web and API | - | La cantidad no puede ser mayor que 999.999,999 kilos. |
| 15 | Quantity by unit with decimals. Only API | - | La cantidad por unidad tiene que ser un número entero. |
| 16 | Weight with more than 3 decimals. Only API | - | La cantidad en kilos puede tener 3 decimales como máximo. |
| 17 | Measure missing or unknown. Only API | - | Falta cómo se vende el producto. Mandá "unit" o "weight". |
| 18 | Lote sent with the wrong measure. Web and API | - | El lote no se guardó porque cambió cómo se vende este producto. Cancelá y probá de nuevo. |
| 19 | List of products, price by weight | - | $ 12.500,00 por kilo |
| 20 | Lotes, column and panel before deleting, by weight | Costo | Costo por kilo |
| 21 | Buttons of a lote by weight (read aloud) | Editar lote: cantidad 5, costo $ 12,50… | Editar lote: cantidad 0,350 kg, costo por kilo $ 9.800,00… The same for "Borrar lote" |

By unit, the texts don't change. "Escribí una cantidad." and "La cantidad no puede ser menor que 0." serve both.

**Glossary:** "por peso" is the way to sell; "kilo" is the word in a sentence; "kg" goes only after a number.

## API, migration and update
**API**
- Products have a new field, `measure`: `"unit"` or `"weight"`. It is in every answer, and `POST` and `PUT` must send it. **Without it, the answer is 400 (text 17),** the same rule as `price` in CVRA-35. Otherwise an old open page could turn a product by weight into one by unit.
- Lotes also have `measure`, in answers and requests, with the same rule. It says what the person thought they were typing. If it isn't the one of the product, the answer is 409 (text 18), so "5 units" is never saved as "5 kg".
- `quantity` and `totalQuantity` can have up to 3 decimals. The total must be exact.
- Changing the measure of a product with lotes gives 409, with the key `measure` (text 8). Nothing changes.
- The API doesn't empty the price: it saves the one it gets, with the measure, in one step.

**What the database must guarantee, also for direct writes.** The architect decides how.
- Every product is by unit or by weight.
- A lote by unit has a whole quantity. A lote by weight has at most 3 decimals; PostgreSQL rounds any others, as with costs.
- The quantity is from 0 to the maximum of its measure, and is always a real number. Today the type of the column guarantees this. A decimal type doesn't: it accepts `NaN`.
- The measure of a product with lotes can't change, even if both changes arrive at once.

**Migration.** One new migration. Every existing product becomes by unit, and all its values and those of its lotes stay the same. Nothing is deleted. The start command of the full app also runs it, on the database of daily development.

**Order: migration, API, web app, close together,** as in CVRA-35.

| Mix | What is expected |
|---|---|
| New tables, old API | The list and the lotes load, but **weights lose their decimals without a warning**, so 0,350 kg shows as 0. Products and lotes can't be added. Never start the old API while there are products by weight |
| Old tables, new API | Nothing loads |
| New API, old web app | Everything loads, but no product or lote can be saved. **If one product has a stock such as 0,350, its page of the list doesn't load** |
| Old API, new web app | Nothing loads |

**Going back (Q6).** With only products by unit, undoing the migration loses nothing. If any product is by weight, even without lotes, it **stops and changes nothing.** The owner deletes those products, or recovers a copy made before.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, by unit or by weight:
- **AC1** Given the form to add a product, when it opens, then "Por unidad" is chosen. When it is saved with either option, then the product keeps it.
- **AC2** (Q1) Given a product without lotes, when its measure is changed in the form, then the price field empties with text 6 or 7, going back brings the saved price, and saving keeps what the form shows.
- **AC3** (Q1) Given a product with a lote, also with quantity 0, when its measure is changed by the form or the API, then the answer is 409 with text 8 and nothing changes. A direct write is also rejected.
- **AC4** (Q1) Given a product without lotes, when its measure is changed and a lote is added at the same moment, in either order, then only one of the two is saved.
- **AC5** Given a request for a product or a lote without `measure`, or with `"liter"`, when it is sent, then the answer is 400 with text 17 and nothing changes.
- **AC6** Given a lote form that was opened before the measure changed, when it is saved, then text 18 appears and nothing is saved. After "Cancelar", the list and the next form use the new measure.

Jira criterion 2, decimals by weight:
- **AC7** (Q2) Given each value of "Typing a weight", when the form of a lote by weight is saved, then the result is the one in the table, and nothing is sent if it is rejected.
- **AC8** (Q3) Given lotes of 0,350 kg, 1,250 kg and 1250 kg, when they are listed, then they show `0,350 kg`, `1,250 kg` and `1.250,000 kg`, and the stock is `1.251,600 kg`.
- **AC9** Given a lote with any accepted weight, up to the maximum, when it is edited and saved without changes, then its quantity is the same.
- **AC10** (Q5) Given a serial number, when a lote by weight of 7,350 kg is saved, then it is accepted. By unit, 2 is still rejected.

Jira criterion 3, whole numbers by unit:
- **AC11** Given a product by unit, when a lote of 1,5 is sent through the form, the API or directly to the database, then it is rejected and nothing changes. The form gives the text of today, and the API text 15.
- **AC12** Given a direct write of a negative quantity, one above the maximum of its measure, or `NaN`, when it is sent, then the database rejects it.

Jira criterion 4, price per kilo:
- **AC13** (Q4) Given products by weight with a price, with price 0 and without one, when the list is shown, then they show `$ 12.500,00 por kilo`, `$ 0,00 por kilo` and "Sin precio". Products by unit show no "por kilo".
- **AC14** Given a product by weight, when its forms, its lotes and the panel before deleting a lote are shown, then they use texts 4, 5, 9, 10, 11, 20 and 21.
- **AC15** Given a window of 320 pixels, when the list is shown with products of both kinds, then:
  - The page doesn't scroll sideways, nothing is cut off or overlaps, and no text is smaller than today.
  - **No number is split in two lines,** up to a price of `$ 99.999.999,99` and a stock of `999.999,999 kg`. "por kilo" and "kg" can go on the line below, whole.
  - A stock up to `999,999 kg`, and the values by unit of CVRA-35, stay in one line.
  - At 641, 768, 769 and 1280 pixels the same is true, and `$ 99.999.999,99 por kilo` and `999.999,999 kg` each stay in one line.
- **AC16** Given the list, when its accessibility tree is read, then it is still a table with 4 columns, and "por kilo" and "kg" are real text in the same cell as their number, with a contrast of at least 4.5 to 1.
- **AC17** Given the product form, when it is used with only the keyboard, then both options can be reached and chosen. A screen reader gets the question, the hint, the error, and texts 6 and 7 when they appear.

Jira criterion 5, existing products:
- **AC18** Given a database with the previous migration and data, when the migration runs, then every product is by unit, and every other value is the same. Running it again changes nothing.
- **AC19** (Q6) Given a migrated database, when the migration is undone, then it works with the same data if all the products are by unit. With one by weight, it stops with a clear message and changes nothing.

General:
- **AC20** Given each rule that the API and the web app share, when the same wrong value goes to both, then they give the same text.
- **AC21** Given the pull request, when its checks run, then `frontend`, `backend` and `e2e` pass.

## Edge cases
- **Typing grams:** `350` is saved as 350 kg. The app can't know, so the hint gives an example and the list shows `350,000 kg`.
- **Products by unit that are really sold by weight:** their lotes must be deleted before changing them, or the owner adds another product with another code.
- **Two people edit the same product:** the last save wins, as today. The measure and the price are saved together, so they never mix.
- **For CVRA-37:** decide how to round 0,350 kg by a price, and whether the measure can change in a product with sales and no lotes.
- **For CVRA-39:** the texts must say kilos or units. A product can have 0,020 kg left, which isn't 0.

## Tests and guides that change
- **Tests:** every request of a product or a lote gets `measure`. New ones for the rules by weight, two changes at once, the migration with data in both directions, and the list with both kinds. `texts.e2e.ts` goes from 21 to 23 texts, with 13 and 14.
- **`backend/README.md`:** the fields, how to copy and go back, and **the command with example data, which would fail.** A quantity by unit of `1.0` is rejected today, and will be the same as 1.
- **`frontend/README.md`:** the fields of products and lotes.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-31.

1. **Can the measure of a product change?**
   - **Recommended: only without lotes, and the price is written again.** Quantities, costs and prices never get a wrong meaning. Consequence: to correct a product with lotes, the owner deletes them, also the used-up ones, and loses their costs; or adds another product.
   - Alternative: never. Simpler, but a mistake means deleting the product.
   - Alternative: also with used-up lotes. More comfortable, but their old costs per unit would read as costs per kilo.
2. **What does `1.250` mean in a weight?**
   - **Recommended: reject it, and ask for a comma.** The mistake would be of 1000 times. Consequence: someone who types points must correct it, but `0.350` and `12.5` work.
   - Alternative: 1,250 kg. Faster, but 1.250 in the list means a thousand.
   - Alternative: reject every point. One simple rule, but different from the one of prices.
3. **How many decimals does a weight show?**
   - **Recommended: always 3.** Without them, 1250 kg would be `1.250 kg`, and 1,250 kg would be `1,25 kg`. Someone with low vision could confuse the first with `1,250 kg`. With 3, they are `1.250,000 kg` and `1,250 kg`. Consequence: whole kilos are longer, `12,000 kg`.
   - Alternative: only the needed ones. Shorter, with that risk.
4. **How does the list say that a price is per kilo?**
   - **Recommended: "por kilo" after the price.** Everyone understands it, and it is read aloud as it is written. Consequence: at 320 pixels, from `$ 100.000,00` it uses a second line, so that product is taller.
   - Alternative: "/kg". It fits in one line at 320 pixels, but it is more technical, small to see, and a screen reader may say "barra".
5. **What about the serial number by weight?**
   - **Recommended: allow it with any weight.** It can identify one piece, such as a ham of 7,350 kg. Consequence: the app can't check that it is only one piece.
   - Alternative: no serial number by weight. One field less, but the form and the table change more.
6. **What if we go back to the old version with products by weight?**
   - **Recommended: stop, and change nothing.** Consequence: they must be deleted first, or a copy recovered.
   - Alternative: round to whole kilos. It always works, but 0,350 kg would become 0, and prices per kilo would look like prices per unit.

## What was checked, and what wasn't
On 2026-12-31.

- **Read:** the API, the two migrations, the forms, rules, formats, list and styles of the web app, the end-to-end tests of texts and formats, and the guides. The mixes of versions come only from reading.
- **Tried, the database:** one possible design, on simplified tables in PostgreSQL 16. Existing quantities stayed the same, 1,5 units were rejected, and with a lote and a change of measure at once, in both orders, only one was saved. The app uses PostgreSQL 18.
- **Tried, the list:** a copy with the real styles, in Chrome on Linux. At 320 pixels, `$ 99.999.999,99 por kilo` needs two lines, and "/kg" one. **With the styles of today, some numbers are split,** such as `999.999,99` and `9 kg`, and above 768 pixels the highest price per kilo is wider than its column. So the plan must adjust the widths. Those weren't tried.
- **Tried, typing and showing:** most values of the two tables, with a small script. Not `0`, `12.500`, `350 g`, `-1` or the limits.
- **Not checked:** anything in .NET or EF Core, and undoing the migration; Windows; which key the numeric keypad gives there; a real screen reader; phones and other browsers; the wording, and the need, with a real shop owner.

## What the human checks on Windows before merging
Starting the full app from this branch updates your daily database. Nothing is deleted, but the old code can't show the lotes afterwards. Make the copy of the guide first if you want an easy way back.
1. Start the full app. Your products have the same prices and stock, without "kg" or "por kilo".
2. Add "Queso" by weight with a price. Add a lote of `0,350`. Try `1.250`: it is rejected, and the text helps.
3. Edit "Queso" and choose "Por unidad": the price empties. Save: it says that it has lotes.
4. Set the browser's zoom to 400%. You can read "por kilo" and "kg", and no number is split.
5. If you can, turn on Narrator. It reads the question with each option, and "por kilo" with the price.

To return to develop before the merge, delete the products by weight and undo the migration first, from this branch.
