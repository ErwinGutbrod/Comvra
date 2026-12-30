# CVRA-34: documentation

Draft for publishing to Confluence after the merge. The final wording of the 113 texts is only in the [spec](spec.md#texts).

## Behavior

The whole app is now in everyday Argentine Spanish, with "vos". The rules, the steps and the endpoints are the same, except how the expiry date is typed.

- Every button, title, label, confirmation and error is in Spanish, also those that only a screen reader gets. So are the messages of the API about a field.
- Technical words have an everyday one:

| Before | On the screen |
|---|---|
| SKU | Código |
| Inventory entry | Lote |
| Quantity, Total quantity | Cantidad, Stock |
| Cost per unit, Price per unit | Costo por unidad, Precio por unidad. In the table, Costo and Precio |
| Expiry date | Vencimiento |
| Serial number, Location | Número de serie, Ubicación |
| Add, Edit, Delete | Agregar, Editar, Borrar |
| Save, Cancel, Try again | Guardar, Cancelar, Probar de nuevo |

- **Formats are always the Argentine ones,** whatever the language or the time zone of the browser:

| Value | Shown | In a field, when editing |
|---|---|---|
| Amount | `$ 1.250,00`, always with 2 decimals. The space after "$" doesn't break the line | `1250,00` |
| Quantity, stock, page number | `1.250` | `1250` |
| Date | `05/01/2027`, always with 2 digits for the day and the month | `05/01/2027` |

- **The expiry date is a text field, always day, month and year.** Below its label it says: "Día, mes y año. Por ejemplo: 31/12/2026". Before, the browser drew the field in its own language. In a browser in English, `05/01/2027` was saved as 1 May.

| Typed as the expiry date | Result |
|---|---|
| `31/12/2026`, `5/1/2027`, `05-01-2027`, `05.01.2027`, `05012027` | Accepted. What was typed isn't rewritten |
| Empty | Accepted: no expiry date |
| `31/02/2027`, `12/31/2026`, `31/12/26`, `12/2026`, `31/12/1899`, `2027-01-05`, `5/1-2027` | Rejected, with an example. Nothing is sent |

- **The rules for typing amounts didn't change.** `1250`, `1250,5`, `1250,50` and `1250.50` are accepted. `1.250`, `1,250`, `1.250,00` and `$ 1250` are rejected, and the error now gives an example.
- The page tells screen readers and the browser that its language is `es-AR`.
- What the user typed, such as the name of a product, is shown as it was saved.

## Technical details

| Path | What changed |
|---|---|
| `frontend/src/*.tsx`, `entryColumns.ts`, `productRules.ts`, `entryRules.ts` | The texts, each next to its component. There is no text catalogue and no library |
| `frontend/index.html` | `lang="es-AR"` |
| `frontend/src/format.ts` | Fixed formats, without `navigator.languages`. `parseDate` is new: it turns what was typed into `YYYY-MM-DD`, or undefined |
| `frontend/src/entryRules.ts`, `EntryForm.tsx` | The expiry date as text. `isDateIncomplete`, `type="date"` and `max` are gone |
| `frontend/src/useForm.tsx` | `fieldProps(field, hintId?)`: the id of a text that explains the field. The error is read before it |
| `frontend/src/PagedList.tsx` | Page numbers use `formatWholeNumber` |
| `frontend/src/styles.css` | `.hint`, and the widths below which "Código" and the highest amount would be cut at 320 pixels |
| `backend/src/Comvra.Api/ProductRequest.cs`, `EntryRequest.cs`, `EntryEndpoints.cs`, `InventoryEndpoints.cs` | Only the texts in `errors` |
| `frontend/playwright.config.ts` | The time zone is `America/Los_Angeles`, not UTC. The language is still `en-US` |
| `frontend/e2e/test.ts`, `sendTexts.ts` | Every test with a page fails if the page had a word of `forbiddenWords` at any moment |
| `frontend/e2e/spanish.e2e.ts`, `texts.e2e.ts` | New. See below |

There are no new packages, no migration, and no change in the settings, the images or the checks on GitHub.

### The API

- **Only the texts in `errors` changed.** The statuses, the keys, their order and the JSON values are the same. `expiryDate` is still `YYYY-MM-DD` or null.
- **"Product not found" and "Entry not found" stay in English.** The web app recognizes them, and the user never sees them.
- The default .NET texts, "Healthy" and "COMVRA API" also stay. The web app never shows the text of an answer that has no field: it shows its own.

### The new tests

| Test | What it proves |
|---|---|
| The `page` of `e2e/test.ts` | No forgotten English. It reads each text when it changes, so it also sees "Guardando…", hidden texts and names for screen readers. It compares whole words, ignoring case |
| `spanish.e2e.ts` | The same formats in English, German and Spanish; the same day in Los Angeles and Tokyo; each kind of error; what no longer exists; 21 products in 2 pages; 320 pixels |
| `texts.e2e.ts` | The API and the web app say the same. It sends 22 wrong values to both, and compares the message of a product with lotes |

### Rules for later stories

| Story | Rule |
|---|---|
| All that show a text | Write it in everyday Argentine Spanish, with "vos" and the words of the [glossary](spec.md#glossary). Say first what happened, and then what to do. Put the final wording in the spec, so that the human approves it |
| All that show a text | Write it whole in the code, so that a search finds it. Join pieces only if nothing else in the sentence changes with the gender. Avoid the gender of the product: "Se agregó “Yerba”.", not "“Yerba” fue agregado." |
| All that need a new word | Add it to the glossary of their spec, and use one word for one thing in every screen |
| All that add a button with a longer name for screen readers | The name starts with the visible text |
| All that change a rule or a text of a field | If the API and the web app both have it, change both together, in `ProductRequest.cs` and `productRules.ts`, or `EntryRequest.cs` and `entryRules.ts`. **Add its wrong value to `e2e/texts.e2e.ts`, and correct the number of texts there, now 22** |
| All that answer 404 | The titles that the web app recognizes stay in English. They are identifiers. The web app shows its own text |
| All that show an amount, a number or a date | Use only the functions of `format.ts`, and add there what is missing. Never `toLocaleString`, `navigator.languages` or an `Intl` format without `es-AR`. `es` and `es-ES` are wrong: Spain writes `1250`, not `1.250` |
| All that show a date without time | Use `formatDate`. It reorders the text without `Date`, so no time zone can change the day |
| All that ask for a date | Use a text field with a hint, and `parseDate`. Never `type="date"`, which the browser shows in its own language |
| All that explain a field | Give the id of the text to `fieldProps`, as `EntryForm` does with `hint` |
| All that write an end-to-end test | Its data must not have a word of `forbiddenWords`, such as "name", "date", "number" or "page". Use Spanish data, such as "Yerba" |
| All that replace an English text, or find one | Add its words to `forbiddenWords`, unless they are also Spanish, such as "no", "a" and "total". The list finds only its own words, so also read each new screen |
| All that change a screen | Check it at 320 pixels, with the longest texts and the highest amounts. The page must not scroll sideways. Add the new screen to "fits in 320 pixels" |
| All that check the space after "$" in a test | It is U+00A0. Playwright and `getByText` treat it as a normal space: compare `textContent` |
| All that write a guide or a Confluence page | Write it in English, and quote the Spanish texts exactly. Say once that an entry is a "lote" |

**What this means for the next stories.** These are points for their specs, not decisions:

| Story | Point |
|---|---|
| CVRA-35 | The price texts of a lote are in the API, in `entryRules.ts` and in `texts.e2e.ts`. If the price moves to the product, they move too. A fourth column in the list of products is tight at 320 pixels |
| CVRA-36 | `formatWholeNumber` would write 0.350 as `0,35`, so a weight needs its own function in `format.ts`. **In a weight, `1.250` could be 1,250 kg or a thousand:** decide what is accepted. The text of a quantity says "sin puntos ni comas", which is only true by unit |
| CVRA-37, CVRA-38 | `formatDate` takes only a date. A date with a time needs its own function, with the Argentine time zone written in it. The end-to-end tests run in Los Angeles, so they find a mistake |
| CVRA-38 | "Cancelar" already means "close without saving". Choose another word for canceling a sale |
| CVRA-38 | To choose another day, use `parseDate` |
| CVRA-39 | The product's gender isn't known, so test the sentences with several names |
| CVRA-40 | Use Spanish product names. The example data in `backend/README.md` is still in English |
| CVRA-25 | Update the API first, or both together. With a new web app and an old API, only two texts are in English: a repeated code and a repeated serial number |

**Rules of earlier stories that this one replaces:**

| From | Rule | Now |
|---|---|---|
| CVRA-16 | "Format them in UTC, as `formatDate` does" | `formatDate` no longer uses `Date`. Use it, and don't format dates in another way |
| CVRA-16 | Numbers and dates use the format of the browser's language, and amounts have no currency symbol | Always the Argentine format, and "$" |
| CVRA-17, CVRA-20 | Change a text in the API and in the web app. "A test on each side fixes the texts" | Still true, and `texts.e2e.ts` also compares the two |
| CVRA-19, CVRA-20 | The rules quote "Loading products…" and "Loading…" | The same rules, with "Cargando productos…" and "Cargando…" |
| CVRA-20 | The date is a field of the browser, which can be incomplete | A text field, with `parseDate` |
| CVRA-20 | Use `formatAmountToEdit`, not `formatMoney`, which adds thousands separators | Still true. `formatMoney` now also adds "$" |
| CVRA-20, for CVRA-21 | Fix the language of the browser, because the names of the buttons of an entry use its format | The names no longer depend on the browser. The tests keep `en-US` to prove it |
| CVRA-21 | The browser of the tests uses UTC | `America/Los_Angeles` |
| CVRA-18, CVRA-20 | The two titles of a 404 are the exceptions to "never by the texts" | No change: they stay in English |

## User guide

For the Confluence "User guide" page, which stays in English and quotes the screen. The steps are the same. These paragraphs are new or replace another one.

**At the top**

> COMVRA is in Argentine Spanish. This guide quotes its buttons and messages as they are on the screen. An entry is a "lote", and the SKU is the "Código".

**Add an entry, the amounts**

> Write amounts with a comma or a point for the decimals, and without "$" or a separator for the thousands: `1250,50` or `1250.50`. The list shows them as `$ 1.250,50`, so an amount copied from there is rejected. With a serial number, the quantity can only be 0 or 1.

**Add an entry, the expiry date**

> Write the expiry date as day, month and year, as on the package: `31/12/2026`. `5/1/2027` and `05-01-2027` also work, and `05012027` if your keypad has no "/". The year needs 4 digits. Leave the field empty if the product doesn't expire.

The messages table is in the publishing map.

## Known limits

- **Windows: pending.** The human does the five checks at the end of the [spec](spec.md#what-the-human-checks-on-windows-before-merging) before the merge. Write the result here and in Confluence.
- **Not tested:** phones, browsers other than Chromium on Linux, a real screen reader, and the wording with a real shop owner. How a screen reader says "$" isn't known.
- The expiry date has no calendar.
- `1.250` is rejected, although the list shows amounts that way. The error gives an example.
- At 320 pixels, a stock above 99.999.999 uses two lines in its cell. A long word in the name of a product is split, such as "Galletita-s". The second one isn't new.
- The check for forgotten English finds only the words of its list. A new text in English without any of them passes.
- A page that was open before the update keeps the old texts until it is reloaded.
- A browser in another language can offer to translate the page. If the user accepts, the texts are the browser's.
- The browser's own menus and its page when the app is off, and the error pages of the web server, aren't in the app's Spanish.

**No longer true from CVRA-20:** an incomplete date that the user then removes no longer keeps its error, because the field is now text.

## Test counts

Backend: 368 tests (55 unit and 313 integration). Frontend: 487. End-to-end: 22. Before, they were 368, 415 and 9.

AC1 to AC16 passed on Linux, and AC17 on GitHub, on commit `ebeccd9`; see the [test report](test-report.md). The backend count is from the developer's run. The new end-to-end tests add about 9 seconds.

## Publishing map

On 2026-12-30, the pages marked "Read" were read in full. Publish only after the merge, and link CVRA-34 and PR #19. **13 pages: 1 new and 12 to change.**

### How to edit

- **Read and edit every page as HTML.** Reading them as Markdown drops their dates. Change only the paragraphs and cells listed, not the whole page.
- **Keep the dates and the links.** Count the `<time>` elements and the links before and after: only the new ones may be added.
- Keep every address with the key `Convra` and every old GitHub address. In new links, use `https://github.com/ErwinGutbrod/Comvra`.
- Quote the Spanish texts exactly, with their accents, "¿" and “ ”. Copy them from the spec.
- Write the pages in English.

**Pages of old stories** (CVRA-16 to CVRA-20) follow the convention of the earlier stories: a "Changed by CVRA-34" note at the top, and "Since CVRA-34" where a sentence or a rule is no longer true. Don't translate their quoted buttons and messages. The note says so, as the note of CVRA-16 does in the page of CVRA-12:

> Changed by CVRA-34: the app is in Argentine Spanish, with Argentine formats. On this page, the quoted buttons and messages are the English ones from before CVRA-34. For the texts of today, see CVRA-34: Show the app in Argentine Spanish.

Link the story and the new page in the note. The test summaries of old stories don't change.

### Pages

| Page | ID | Action |
|---|---|---|
| CVRA-34: Show the app in Argentine Spanish | none | **Create** under Features (196754): Behavior, Technical details with the rules, Known limits with the result on Windows, and a test summary. Link the table of texts of the spec on develop, instead of copying it |
| User guide | 131092 | Read. **The most changes;** see below |
| Architecture | 65942 | Read. Update; see below |
| Repository guide | 557089 | Read. Update; see below |
| Operations | 458771 | Read. "Troubleshooting": "Try again" becomes "Probar de nuevo", once |
| Release notes | 229573 | Read. Add CVRA-34 first under "Merged into develop, not yet released"; see below |
| CVRA-16: Inventory list | 1212418 | Read. Note, and see below |
| CVRA-17: Add a product | 360620 | Read. Note, and see below |
| CVRA-18: Edit a product | 1376257 | Read. Only the note |
| CVRA-19: Delete a product | 1343511 | Read. Note, and see below |
| CVRA-20: Manage stock entries | 1048734 | Read. Note, and see below |
| CVRA-21: End-to-end tests | 983156 | Read. Its own note, and see below |
| CVRA-23: Local Kubernetes cluster | 2031617 | Read. Known limits: after "Try again", add: since CVRA-34, "Probar de nuevo". No note |

**No change:**

| Page | ID | Why |
|---|---|---|
| CVRA-12: React and Vite frontend | 753665 | Read. Its texts are from before CVRA-16, and it says so |
| CVRA-14: Product and inventory data model | 360559 | Read. The tables are the same, and the SKU is still the name of the field |
| CVRA-22: Container images | 1769473 | Searched for the texts of the screen, the formats and the tests. Its count of tests is from that story |
| CVRA-33: Rename the app to COMVRA | 2457615 | Read. Nothing in it changed |
| Features | 196754 | Not read. It only gets the new child page |
| CVRA-10, CVRA-11, CVRA-13, CVRA-15 | 196777, 163893, 753699, 1081392 | Not read. Searches for the main texts of the screen don't find them |
| Agent development workflow, Development, COMVRA (space home) | 458753, 163862, 65882 | Not read, for the same reason |

### User guide (131092)

**In every section and in both columns of the table,** change the quoted buttons:

| Today | New |
|---|---|
| "Previous", "Next" | "Anterior", "Siguiente" |
| "Add product", "Add entry" | "Agregar producto", "Agregar lote" |
| "Edit", "Delete" | "Editar", "Borrar" |
| "Save", "Cancel" | "Guardar", "Cancelar" |
| "Try again", in quotes | "Probar de nuevo". The advice "Try again.", without quotes, stays |

| Section | Today | Change |
|---|---|---|
| Top | - | Add the paragraph "COMVRA is in Argentine Spanish…" of this document |
| See what you have | "with the total quantity of each one" | Add: in the column "Stock" |
| See the entries of a product | "Each entry is a batch" | Add: "lote" on the screen |
| Add a product | "Write the SKU, which is your own code for the product, and the name." | Write the code ("Código"), which is your own for the product, and the name ("Nombre") |
| Add a product | "Its total is 0." | Its stock is 0 |
| Change a product | "Change the SKU, the name or the description. The total can't be changed here." | The code, and the stock |
| Add an entry | "Write the quantity, and the cost and price of one unit. The expiry date, serial number and location are optional." | Add the labels: "Cantidad", "Costo por unidad", "Precio por unidad", "Vencimiento", "Número de serie", "Ubicación" |
| Add an entry | "Write amounts with a comma or a point…" | Replace with the paragraph of this document |
| Add an entry | - | Add the paragraph about the expiry date |
| Last paragraph | "Added with CVRA-16, … and CVRA-20", and the links to their pages | Add: CVRA-34 put it in Spanish, with links to the story and the new page |

**Messages and problems.** The first column, in the order of the page. In the second column, change only the buttons, unless it says more:

| # | Today | New first column |
|---|---|---|
| 1 | There are no products yet. | Todavía no hay productos. |
| 2 | The products, or the entries, could not be loaded. | No se pudieron cargar los productos. / No se pudieron cargar los lotes. |
| 3 | The product could not be loaded. | No se pudo cargar el producto. |
| 4 | This product no longer exists. | Este producto ya no existe. |
| 5 | This product no longer exists, so the changes can't be saved. | Este producto ya no existe, así que no se pueden guardar los cambios. |
| 6 | A total that doesn't match the entries | A stock that doesn't match the entries |
| 7 | An error below a field | No change |
| 8 | A product with this SKU already exists. | Ya hay un producto con este código. Second column: "use another code" |
| 9 | The product may or may not have been saved. | No sabemos si el producto se guardó. |
| 10 | Your earlier attempt may have saved it. | Puede que se haya guardado en tu intento anterior. |
| 11 | The product was not saved. Check the values and try again. | El producto no se guardó. Revisá los datos y probá de nuevo. |
| 12 | “Drill” was added, but the products could not be loaded | "Se agregó “Drill”.", but the products could not be loaded |
| 13 | “Drill” was saved, but the products could not be loaded | "Se guardaron los cambios de “Drill”.", but the products could not be loaded |
| 14 | The changes were not saved. Check the values and try again. | Los cambios no se guardaron. Revisá los datos y probá de nuevo. |
| 15 | The changes may or may not have been saved. | No sabemos si los cambios se guardaron. |
| 16 | “Drill” no longer exists. | “Drill” ya no existe. |
| 17 | This product can't be deleted because it has inventory entries. | Este producto no se puede borrar porque tiene lotes. |
| 18 | The product may or may not have been deleted. | No sabemos si el producto se borró. |
| 19 | The product was not deleted. | El producto no se borró. |
| 20 | “Drill” was deleted, but the products could not be loaded | "Se borró “Drill”.", but the products could not be loaded |
| 21 | The entry was added, but the entries could not be loaded | "Se agregó el lote a “Drill”.", but the entries could not be loaded |
| 22 | The entry was not saved, or was not deleted. | El lote no se guardó. / El lote no se borró. |
| 23 | The entry may or may not have been deleted. | No sabemos si el lote se borró. |
| 24 | The entry may or may not have been added. You can save again… | No sabemos si el lote se agregó. Podés guardar de nuevo… |
| 25 | The entry may or may not have been added. Saving again can add it twice. | No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. |
| 26 | This product already has an entry with this serial number. | Este producto ya tiene un lote con este número de serie. |
| 27 | Write the cost with only digits, and a comma or a point before at most 2 decimals. | Escribí el costo sin $ ni puntos de miles, y con 2 decimales como máximo. Second column: remove "$" and the thousands separator |
| 28 | This entry of “Drill” no longer exists. | Este lote de “Drill” ya no existe. |
| 29 | This entry, or this product, no longer exists, so the values can't be saved. | Este lote ya no existe, así que no se pueden guardar los cambios. / Este producto ya no existe, así que no se puede guardar el lote. |
| 30 | This entry no longer exists. | Este lote ya no existe. |
| 31 | The total could not be loaded. | No se pudo cargar el stock. |
| 32 | The entry could not be loaded. | No se pudo cargar el lote. |
| New, after 27 | - | Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. What to do: write the day, the month and the 4 digits of the year, such as `31/12/2026`. Check that the date exists |
| New, after it | - | Escribí la cantidad con un número entero, sin puntos ni comas. What to do: write `1250`, not `1.250` |

### Architecture (65942)

| Section | Today | Change |
|---|---|---|
| Repository layout | The list ends with CVRA-33 (PR #18) | Add: CVRA-34 (PR #19) put the app in Argentine Spanish. Link the new page |
| API | "Errors use the problem details format…" | Add: the messages in `errors` are in Argentine Spanish. The titles are in English, and the web app recognizes two of them |
| Web app | "It has one page, the inventory list…" | Add: it is in Argentine Spanish, with formats that don't depend on the browser |
| How the web app reaches the API | The last links | Add the new page |
| Rules for endpoints and screens | "CVRA-16, … CVRA-23 and CVRA-33 set these rules" | Add CVRA-34, and the rules of this document. Don't add its table of points for the next stories |
| Same | "Use the same error format… the titles "Product not found" and "Entry not found" of a 404" | Add: they stay in English |
| Same | "Format them in UTC, as `formatDate` does. Otherwise they show one day early in America" | **Now wrong.** Replace with the rule about `formatDate` |
| Same | "Change it in `ProductRequest.cs` and in `productRules.ts`. A test on each side fixes the texts" | Add the row in `texts.e2e.ts` |
| Same | "Change it in `EntryRequest.cs` and in `entryRules.ts`…" | The same |
| Same | "Use `formatAmountToEdit`, not `formatMoney`, which adds thousands separators" | Add "$" |
| Same | "Without an id, "Loading products…" replaces the final message" | "Cargando productos…" |
| Same | "A quiet request doesn't announce "Loading…"" | "Cargando…" |
| Same | "Don't depend on another test: the tables are empty at the start…" | Add the rule about `forbiddenWords` and the data |
| Same | The row for CVRA-25: "Update the API before the web app…" | Add: with an old API, two texts are in English |

### Repository guide (557089)

| Section | Today | Change |
|---|---|---|
| Run the full app, problems | "press "Try again"", once | "Probar de nuevo" |
| Run the local database, problems | "The products could not be loaded.", and "Try again" in quotes, in two rows | The new texts. "Try again;" at the start of the second row stays |
| Run and check the web app, problems | The five messages "… could not be loaded." | No se pudieron cargar los productos. / No se pudo cargar el producto. / No se pudieron cargar los lotes. / No se pudo cargar el lote. / No se pudo cargar el stock. Also "Try again" |
| Same | "The product may or may not have been saved." | No sabemos si el producto se guardó. |
| Same | "The changes may or may not have been saved." | No sabemos si los cambios se guardaron. |
| Same | "The entry may or may not have been added." | No sabemos si el lote se agregó. |
| Same | "The product may or may not have been deleted." or "The entry may or may not have been deleted.", and "Delete" | No sabemos si el producto se borró. / No sabemos si el lote se borró. And "Borrar" |
| Same, last line | The links to the pages of CVRA-16 to CVRA-20 | Add the new page |
| Run the end-to-end tests, problems | - | Add a row: "texts with a forbidden word". A text is in English, or the data of the test has a word of `forbiddenWords`, in `frontend/e2e/test.ts`. Correct the text or the data |

### Release notes (229573)

> CVRA-34: Show the app in Argentine Spanish. Every screen and message is in everyday Spanish, with words such as "Código" and "Lote". Amounts are in pesos, and numbers and dates always use the Argentine format, whatever the language of the browser. The expiry date is now typed as day, month and year, without the browser's calendar. Merged on (date) in PR #19. See CVRA-34: Show the app in Argentine Spanish.

Link the story, the PR and the page, and write the date as a Confluence date, like the other entries. The older entries quote "Delete" and "Edit", and stay: they say what was added then.

### Pages of old stories

| Page | Section | Today | Change |
|---|---|---|---|
| CVRA-16 | Behavior | "Numbers and dates use the format of the browser's language. Cost and price have no currency symbol." | Since CVRA-34, always the Argentine format, and amounts have "$" |
| CVRA-16 | Rules | "Format them in UTC, as `formatDate` does…" | Since CVRA-34, use `formatDate`, which reorders the text without a time zone |
| CVRA-17 | Rules | "A test on each side fixes the texts" | Since CVRA-34, `texts.e2e.ts` also compares them |
| CVRA-19 | Rules | "Without an id, "Loading products…" replaces the final message" | Since CVRA-34, it is "Cargando productos…" |
| CVRA-20 | Behavior, table of fields | "A complete date, from the year 1900 to 9999" | Since CVRA-34, typed as day, month and year in a text field |
| CVRA-20 | Behavior | ""Edit" fills in the amounts with the decimal separator of the list" | Since CVRA-34, always a comma and 2 decimals |
| CVRA-20 | Rules | "All that change a rule or a text of an entry" | Since CVRA-34, also the row in `texts.e2e.ts` |
| CVRA-20 | Rules | "not `formatMoney`, which adds thousands separators" | Since CVRA-34, also "$" |
| CVRA-20 | Rules | "A quiet request doesn't announce "Loading…"" | Since CVRA-34, "Cargando…" |
| CVRA-20 | Rules, the first row for CVRA-21 | "Fix the language of the browser. The names … have its values with that format" | Since CVRA-34, the names don't depend on the browser |
| CVRA-20 | Known limits | "An amount copied from the list can have thousands separators" | Since CVRA-34, it always has "$" too |
| CVRA-20 | Known limits | "An incomplete date that the user then removes keeps its error…" | **No longer true** since CVRA-34 |

**CVRA-21 (983156).** Its note is different: "Changed by CVRA-34: there are 22 tests, which look for the Spanish texts. Every test with a page also looks for forgotten English. On this page, the quoted messages are the English ones from before CVRA-34."

| Section | Today | Change |
|---|---|---|
| Behavior | "Since CVRA-22, there are nine." | Add: since CVRA-34, 22 |
| Behavior, table of files | - | Add `spanish.e2e.ts` (11 tests) and `texts.e2e.ts` (2 tests), since CVRA-34 |
| Behavior, table of files | `products.e2e.ts`: "Since CVRA-33, it also checks the page title and the main heading" | Add: since CVRA-34, also the language of the page |
| Technical details | `frontend/e2e/test.ts` | Since CVRA-34, it also has the check for forgotten English, with `sendTexts.ts` |
| How a run works, settings | "Chromium, with the language `en-US` and the time zone UTC" | Since CVRA-34, `America/Los_Angeles` |
| Rules | "All that write an end-to-end test" | Add the rule about `forbiddenWords` and the data |

### Check at the end

1. Read the 13 pages again as HTML. Each one has its old dates and links, and the new ones.
2. Search the space for "Try again", "could not be loaded" and "browser's language". They must appear only in the pages of old stories and in the advice of the User guide and the Repository guide.
3. Compare each Spanish text of the User guide and the Repository guide with the spec.
4. Move CVRA-34 to Finalizada.
