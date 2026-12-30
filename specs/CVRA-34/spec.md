# CVRA-34: Show the app in Argentine Spanish

## User story
As a shop owner, I want the app in the Spanish I speak, so that I understand it without technical terms.

The reader is the owner of a small Argentine shop, such as an almacén, often without technical knowledge. The texts are short, use "vos", and say first what happened and then what to do.

## Scope / Out of scope
In scope: every text and accessible name of the web app, the messages of the API that can reach the screen, the format of amounts, numbers and dates, the language of the page, and the tests that look for these texts.

Out of scope:
- Choosing between languages.
- Translating the code, the guides or Confluence. They stay in English, but where they quote a text of the screen, they quote the new one.
- What the user typed, such as product names. It is shown as it was saved.
- The error pages of the web server, for an address that isn't the app. The app has one address and no links to others.
- New rules or screens, except the date field if Q1 is approved.

**Assumptions.** Approving the spec approves them too.
- **The wording in the tables is final.** A change found later changes this file too.
- **The app name, COMVRA, and "-" for an empty value don't change.**
- **Quotes stay “ ”.** They are the usual ones in Argentina. « » looks bookish.
- **Messages avoid the gender of the product.** The app doesn't know if "Yerba" is feminine, so it says "Se agregó “Yerba”.", not "“Yerba” fue agregado."
- **Dates always have 2 digits for the day and month:** 05/01/2027, as on most packages. The browser's own Argentine format would give 5/1/2027.
- **Amounts always have 2 decimals,** also when they are zero: $ 1.250,00.
- **The language of the page is `es-AR`,** not only `es`.

## Glossary
| Today | On the screen | Why |
|---|---|---|
| SKU | **Código** | The shop's own code for the product. "SKU" means nothing to most owners |
| Product | **Producto** | - |
| Inventory entry | **Lote** | An entry is a batch: a quantity received together. The word is also on food packages, next to the expiry date. "Ingreso" also means income |
| Quantity | **Cantidad** | The units of one lote |
| Total quantity | **Stock** | Everyday word in Argentine shops. It can't be confused with the quantity of a lote |
| Cost per unit | **Costo por unidad**, "Costo" in the table | What the shop paid |
| Price per unit | **Precio por unidad**, "Precio" in the table | What the customer pays |
| Expiry date | **Vencimiento** | The word on the package |
| Serial number | **Número de serie** | The word on the box of an appliance |
| Location | **Ubicación** | "Lugar" is simpler, but "Ubicación" is clearer without context |
| Delete / Edit | **Borrar / Editar** | "Eliminar" is more formal |
| Try again (button) | **Probar de nuevo** | "Reintentar" is computer language |

## Texts
`X` is the name of a product. Each row is one whole text. Texts with the same words in several places have one row.

"Read aloud" means that only a screen reader gets it. All the messages, such as "Cargando…", confirmations and errors, are shown and also read aloud with the same words.

### General and lists
| # | Where | Today | New |
|---|---|---|---|
| 1 | Browser tab, main heading | COMVRA | COMVRA |
| 2 | Button above the list; form (read aloud) | Add product | Agregar producto |
| 3 | List of products (read aloud) | Products | Productos |
| 4 | Column | SKU | Código |
| 5 | Column | Name | Nombre |
| 6 | Column | Total quantity | Stock |
| 7 | List | Loading products… | Cargando productos… |
| 8 | List | There are no products yet. | Todavía no hay productos. |
| 9 | List | The products could not be loaded. | No se pudieron cargar los productos. |
| 10 | Pages | Previous | Anterior |
| 11 | Pages | Next | Siguiente |
| 12 | Pages | Page 1 of 3 | Página 1 de 3 |
| 13 | Button after an error | Try again | Probar de nuevo |
| 14 | Stock of a product | Loading… | Cargando… |
| 15 | Stock of a product | The total could not be loaded. | No se pudo cargar el stock. |
| 16 | Stock, lotes, edit forms | This product no longer exists. | Este producto ya no existe. |

### Buttons of an open product and of a lote
| # | Where | Today | New |
|---|---|---|---|
| 17 | Button | Edit | Editar |
| 18 | Button | Delete | Borrar |
| 19 | Button | Add entry | Agregar lote |
| 20 | Button 17 (read aloud); title of the form | Edit “X” | Editar “X” |
| 21 | Button 18 (read aloud) | Delete “X” | Borrar “X” |
| 22 | Button 19 (read aloud); title of the form | Add entry to “X” | Agregar lote a “X” |
| 23 | Edit in a lote (read aloud) | Edit entry: quantity 5, cost 12.50, price 1,250.00, expiry date 12/31/2030, serial number SN-1, location Shelf A | Editar lote: cantidad 5, costo $ 12,50, precio $ 1.250,00, vencimiento 31/12/2030, número de serie SN-1, ubicación Estante A |
| 24 | Delete in a lote (read aloud) | Delete entry: quantity 5, … | Borrar lote: cantidad 5, … |

In 23 and 24, values that are empty are left out, as today.

### Lotes of a product
| # | Where | Today | New |
|---|---|---|---|
| 25 | List of lotes (read aloud) | Entries of X | Lotes de X |
| 26 | Column; question of 55 | Quantity | Cantidad |
| 27 | Same | Cost | Costo |
| 28 | Same | Price | Precio |
| 29 | Same | Expiry date | Vencimiento |
| 30 | Same | Serial number | Número de serie |
| 31 | Same | Location | Ubicación |
| 32 | Column of the buttons (read aloud) | Actions | Acciones |
| 33 | List | Loading entries… | Cargando lotes… |
| 34 | List | This product has no entries. | Este producto no tiene lotes. |
| 35 | List | The entries could not be loaded. | No se pudieron cargar los lotes. |

### Forms
| # | Where | Today | New |
|---|---|---|---|
| 36 | Product | SKU (required) | Código (obligatorio) |
| 37 | Product | Name (required) | Nombre (obligatorio) |
| 38 | Product | Description (optional) | Descripción (opcional) |
| 39 | Lote | Quantity (required) | Cantidad (obligatoria) |
| 40 | Lote | Cost per unit (required) | Costo por unidad (obligatorio) |
| 41 | Lote | Price per unit (required) | Precio por unidad (obligatorio) |
| 42 | Lote | Expiry date (optional) | Vencimiento (opcional) |
| 43 | Lote, below 42, only with Q1 | - | Día, mes y año. Por ejemplo: 31/12/2026 |
| 44 | Lote | Serial number (optional) | Número de serie (opcional) |
| 45 | Lote | Location (optional) | Ubicación (opcional) |
| 46 | Button | Save | Guardar |
| 47 | Button | Cancel | Cancelar |
| 48 | Button while saving | Saving… | Guardando… |
| 49 | Title of the form | Edit entry of “X” | Editar lote de “X” |
| 50 | Edit a product | Loading product… | Cargando el producto… |
| 51 | Edit a product | The product could not be loaded. | No se pudo cargar el producto. |
| 52 | Edit a lote | Loading entry… | Cargando el lote… |
| 53 | Edit a lote | The entry could not be loaded. | No se pudo cargar el lote. |
| 54 | Edit a lote | This entry no longer exists. | Este lote ya no existe. |

### Before deleting
| # | Where | Today | New |
|---|---|---|---|
| 55 | Title, lote | Delete this entry of “X”? | ¿Querés borrar este lote de “X”? |
| 56 | Title, product | Delete “X”? | ¿Querés borrar “X”? |
| 57 | Below 55 | This can't be undone. | Esto no se puede deshacer. |
| 58 | Below 56 | This can't be undone. Only a product without inventory entries can be deleted. | Esto no se puede deshacer. Solo se puede borrar un producto que no tenga lotes. |
| 59 | Button while deleting | Deleting… | Borrando… |

### Confirmations
| # | After | Today | New |
|---|---|---|---|
| 60 | Adding a product | “X” was added. | Se agregó “X”. |
| 61 | Changing a product | “X” was saved. | Se guardaron los cambios de “X”. |
| 62 | Deleting a product | “X” was deleted. | Se borró “X”. |
| 63 | Deleting, but it was already gone | “X” no longer exists. | “X” ya no existe. |
| 64 | Adding a lote | The entry was added to “X”. | Se agregó el lote a “X”. |
| 65 | Changing a lote | The entry of “X” was saved. | Se guardaron los cambios del lote de “X”. |
| 66 | Deleting a lote | The entry of “X” was deleted. | Se borró el lote de “X”. |
| 67 | Deleting, but it was already gone | This entry of “X” no longer exists. | Este lote de “X” ya no existe. |

### Errors after "Guardar" or "Borrar"
| # | When | Today | New |
|---|---|---|---|
| 68 | Product, no clear answer, adding | The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice. | No sabemos si el producto se guardó. Podés guardar de nuevo: como el código no se puede repetir, no se va a agregar dos veces. |
| 69 | Product or lote, no clear answer, changing | The changes may or may not have been saved. You can save them again. | No sabemos si los cambios se guardaron. Podés guardarlos de nuevo. |
| 70 | Lote without serial number, no clear answer | The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first. | No sabemos si el lote se agregó. Si guardás de nuevo, puede quedar repetido. Primero fijate en los lotes del producto. |
| 71 | Lote with serial number, no clear answer | The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice. | No sabemos si el lote se agregó. Podés guardar de nuevo: con el mismo número de serie, no se va a agregar dos veces. |
| 72 | Product, rejected without a reason | The product was not saved. Check the values and try again. | El producto no se guardó. Revisá los datos y probá de nuevo. |
| 73 | Changes, rejected without a reason | The changes were not saved. Check the values and try again. | Los cambios no se guardaron. Revisá los datos y probá de nuevo. |
| 74 | Lote, rejected without a reason | The entry was not saved. Check the values and try again. | El lote no se guardó. Revisá los datos y probá de nuevo. |
| 75 | Product deleted meanwhile, changing it | This product no longer exists, so the changes can't be saved. | Este producto ya no existe, así que no se pueden guardar los cambios. |
| 76 | Product deleted meanwhile, saving a lote | This product no longer exists, so the values can't be saved. | Este producto ya no existe, así que no se puede guardar el lote. |
| 77 | Lote deleted meanwhile | This entry no longer exists, so the values can't be saved. | Este lote ya no existe, así que no se pueden guardar los cambios. |
| 78 | Product with lotes. **Also in the API** | This product can't be deleted because it has inventory entries. Entries with quantity 0 also count. | Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan. |
| 79 | Product, no clear answer, deleting | The product may or may not have been deleted. You can try again. | No sabemos si el producto se borró. Podés probar de nuevo. |
| 80 | Product, not deleted | The product was not deleted. | El producto no se borró. |
| 81 | Lote, no clear answer, deleting | The entry may or may not have been deleted. You can try again. | No sabemos si el lote se borró. Podés probar de nuevo. |
| 82 | Lote, not deleted | The entry was not deleted. | El lote no se borró. |
| 83 | Added after 84 or 85, if an earlier attempt had no clear answer | Your earlier attempt may have saved it. | Puede que se haya guardado en tu intento anterior. |

### Errors in a field
"Both" means that the web app and the API have the text, and it must be the same in both.

| # | In | Today | New |
|---|---|---|---|
| 84 | API | A product with this SKU already exists. | Ya hay un producto con este código. |
| 85 | API | This product already has an entry with this serial number. | Este producto ya tiene un lote con este número de serie. |
| 86 | Both | Enter a SKU. | Escribí un código. |
| 87 | Both | The SKU can have at most 50 characters. | El código puede tener hasta 50 caracteres. |
| 88 | Both | The SKU has line breaks or other characters that can't be used. | El código tiene más de un renglón o símbolos que no se pueden usar. |
| 89 | Both | Enter a name. | Escribí un nombre. |
| 90 | Both | The name can have at most 200 characters. | El nombre puede tener hasta 200 caracteres. |
| 91 | Both | The name has line breaks or other characters that can't be used. | El nombre tiene más de un renglón o símbolos que no se pueden usar. |
| 92 | Both | The description can have at most 1,000 characters. | La descripción puede tener hasta 1.000 caracteres. |
| 93 | Both | The description has characters that can't be used. | La descripción tiene símbolos que no se pueden usar. |
| 94 | Both | Enter a quantity. | Escribí una cantidad. |
| 95 | Both | The quantity can't be negative. | La cantidad no puede ser menor que 0. |
| 96 | Web | Write the quantity as a whole number, without separators. | Escribí la cantidad con un número entero, sin puntos ni comas. Por ejemplo: 1250. |
| 97 | Web | The quantity can be at most 2147483647. | La cantidad no puede ser mayor que 2.147.483.647. |
| 98 | Both | The quantity can only be 0 or 1 with a serial number. | Si hay número de serie, la cantidad solo puede ser 0 o 1. |
| 99 | Both | Enter a cost. | Escribí un costo. |
| 100 | Both | Enter a price. | Escribí un precio. |
| 101 | Both | The cost can't be negative. | El costo no puede ser menor que 0. |
| 102 | Both | The price can't be negative. | El precio no puede ser menor que 0. |
| 103 | Web | Write the cost with only digits, and a comma or a point before at most 2 decimals. | Escribí el costo sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50. |
| 104 | Web | Write the price with only digits, and a comma or a point before at most 2 decimals. | Escribí el precio sin $ ni puntos de miles, y con 2 decimales como máximo. Por ejemplo: 1250 o 1250,50. |
| 105 | Both | The cost can be at most 9999999999.99. | El costo no puede ser mayor que 9.999.999.999,99 pesos. |
| 106 | Both | The price can be at most 9999999999.99. | El precio no puede ser mayor que 9.999.999.999,99 pesos. |
| 107 | API | The cost can have at most 2 decimals. | El costo puede tener 2 decimales como máximo. |
| 108 | API | The price can have at most 2 decimals. | El precio puede tener 2 decimales como máximo. |
| 109 | Both | Enter a complete date from the year 1900 on, or leave it empty. | Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026. |
| 110 | Both | The serial number can have at most 100 characters. | El número de serie puede tener hasta 100 caracteres. |
| 111 | Both | The serial number has line breaks or other characters that can't be used. | El número de serie tiene más de un renglón o símbolos que no se pueden usar. |
| 112 | Both | The location can have at most 100 characters. | La ubicación puede tener hasta 100 caracteres. |
| 113 | Both | The location has line breaks or other characters that can't be used. | La ubicación tiene más de un renglón o símbolos que no se pueden usar. |

### Texts of the API
- **Can reach the screen:** the messages of the fields in `errors`: `sku`, `name`, `description`, `quantity`, `cost`, `price`, `expiryDate`, `serialNumber` and `location`. In practice, today's web app gets only 84 and 85, because it checks the other rules first. All are translated anyway.
- **Never shown, but translated:** the API's copy of 78. The web app shows its own, and the two stay the same.
- **Never shown, and stay in English:** "Product not found" and "Entry not found". The web app recognizes them, so they are identifiers. The user sees 16, 54, 63, 67 or 75 to 77.
- **Never shown, and stay in English:** the default .NET texts: "Bad Request", "Not Found", "Conflict", "One or more validation errors occurred.", "An error occurred while processing your request." and "The field page must be between 1 and 2147483647.". The web app reads only the messages of the fields above. For these answers, the user sees a text of the tables, such as 9, 68 or 74.
- **Also stay:** "Healthy" and the title of the OpenAPI document. They are for developers.
- A value that the API can't read, such as text in place of a number, gives 400 without a field. The user sees 72, 73 or 74.

## Formats
Always the Argentine format, whatever the language or the time zone of the browser. `·` is a space that doesn't break the line (U+00A0), so that "$" and the number stay together.

| Value | In lists, confirmations and names |
|---|---|
| Amounts 0, 12.5, 999.99, 1250, 9999999999.99 | `$·0,00`, `$·12,50`, `$·999,99`, `$·1.250,00`, `$·9.999.999.999,99` |
| Quantity and stock 0, 999, 1000, 4000000000 | `0`, `999`, `1.000`, `4.000.000.000` |
| Page 1250 of 2000 | `Página 1.250 de 2.000` |
| Dates 2026-12-31, 2027-01-05 | `31/12/2026`, `05/01/2027` |

Argentina groups numbers with 4 digits (`1.000`). Spain doesn't, so `es` or `es-ES` would be wrong.

| In a field, when editing | Contains |
|---|---|
| Cost 12.5, 1250, 0 | `12,50`, `1250,00`, `0,00`: a comma, always 2 decimals, no "$" and no points |
| Quantity 1250 | `1250` |
| Expiry date 2027-01-05 (Q1) | `05/01/2027` |

Saving a form without changes never changes a value.

**Typing an amount** (Q2 keeps today's rules):

| Typed | Result |
|---|---|
| `1250`, `1250,5`, `1250,50`, `1250.50` | Accepted. A point before 1 or 2 decimals still works, because it is on the number pad |
| `1.250`, `1,250`, `1.250,00`, `$ 1250`, `12,555` | Rejected, with 103 or 104 |

**Typing a date** (only with the recommended answer to Q1):

| Typed | Result |
|---|---|
| `31/12/2026`, `5/1/2027`, `05-01-2027`, `05.01.2027`, `05012027` | Accepted as day, month, year. The last form is for phone keypads without "/" |
| Empty | Accepted: no expiry date |
| `31/02/2027`, `12/31/2026`, `31/12/26`, `12/2026`, `31/12/1899` | Rejected, with 109 |

## Acceptance criteria (Given / When / Then)
Jira criterion 1, everything in Spanish:
- **AC1** Given each situation in the tables of "Texts", when it happens, then the screen shows the new text exactly, with its accents, "¿" and quotes. Texts for screen readers too.
- **AC2** Given the main flows (add, edit and delete a product and a lote, more than one page, wrong fields, the API stopped), when an automated test reads every visible text, accessible name and status on each screen, then none contains an English word from a fixed list. The list has at least: the, this, product, products, entry, entries, quantity, cost, price, name, required, optional, add, edit, delete, save, saving, deleting, loading, cancel, try, again, page, of, previous, next, actions, date, location, not, was, were. The test data uses none of these words. The test fails if one text is put back in English.
- **AC3** Given the source of the web app and the API, without tests, when the texts of the "Today" columns are searched, then none is left, except COMVRA, names in code and the identifiers in "Texts of the API".
- **AC4** Given a button with a visible text and a longer name for screen readers, when the name is read, then it starts with the visible text, so that voice control works.

Jira criterion 2, messages of the API:
- **AC5** Given a repeated code or a repeated serial number, when the form is saved, then the field shows 84 or 85. After an attempt without a clear answer, 83 follows it.
- **AC6** Given a request that breaks each rule marked "Both" or "API", when it is sent to the API, then the answer has the new text, with the same status and the same key in `errors` as today. Each text marked "Both" is the same in the web app.
- **AC7** Given a missing product or lote, when the API answers, then the title is still "Product not found" or "Entry not found", and the screen shows the Spanish text.
- **AC8** Given an answer with a default .NET text (400 without a field, 404 for an unknown address, 500), when the web app gets it, then the screen shows a text of the tables, and never the text of the answer.

Jira criterion 3, everyday words:
- **AC9** Given the screens of AC2, when they are read, then they use the words of the glossary. "SKU", "inventario" and "ítem" don't appear.

Jira criterion 4, formats:
- **AC10** Given a browser in English (`en-US`), when amounts, numbers and dates are shown, then they are exactly those of "Formats". The same in German and in Argentine Spanish.
- **AC11** Given the time zones America/Los_Angeles and Asia/Tokyo, when a date is shown, edited and saved without changes, then its day never changes.
- **AC12** Given a saved lote, when it is opened to edit, then the fields contain the values of "Formats", and saving without changes keeps them. Tested with many amounts, up to the maximum.
- **AC13** Given each value of "Typing an amount", when the form is saved, then the result is the one in the table, and nothing is sent if it is rejected.
- **AC14** (Q1) Given a browser started in English, when the form of a lote opens, then the expiry date is asked and shown as day/month/year. Given each value of "Typing a date", then the result is the one in the table, and `05/01/2027` is saved as 5 January 2027.
- **AC15** Given the end-to-end tests, when they run, then the browser is in English and in a time zone that isn't UTC or Argentina, so that every run proves this criterion.

Jira criterion 5, screen readers:
- **AC16** Given the page, when it loads, then its language is `es-AR`, and no part of it declares another one.

General:
- **AC17** Given the pull request, when its checks run, then `frontend`, `backend` and `e2e` pass.

## Edge cases
- **A long text:** "Costo por unidad (obligatorio)" and `$·9.999.999.999,99` are longer than today. At 320 pixels wide, nothing is cut off or overlaps, and only the table of lotes scrolls sideways, as today.
- **An amount copied from the list** (`$ 1.250,00`) and pasted in a field is rejected, as today, and the error says how to write it.
- **A new web app with an old API:** the messages 84 and 85 would be in English. Update the API first or both together.
- **A product with a name in English** doesn't break AC2, because the test uses its own data.
- **A browser in another language can offer to translate the page.** If the user accepts, the texts are the browser's.
- **Texts that the browser draws itself:**
  - Its messages for wrong fields ("Please fill out this field.") never appear: the forms turn them off, and this must stay so.
  - The date field, its calendar and its names for screen readers are in the browser's language. See Q1.
  - The right-click menu, the spelling check, and the browser's own page when the app is off can't be changed.

## Open questions
**Answered on 2026-12-30:** the human approved both recommendations: a text field for the expiry date, always day/month/year, and today's rules for typing amounts.

1. **What do we do with the date field?** Today the browser draws it, in its own language, and ignores the language of the page. In a trial, in a browser in English, typing `05/01/2027` gave **1 May**, without any error. An owner whose computer is in English could save wrong expiry dates.
   - **Recommended: a text field, always day/month/year,** with the example of text 43 and the rules of "Typing a date". It meets criterion 4 in any browser, and it is quick to fill in from the package. Cost: new rules and tests, and the small calendar is lost. A year with 2 digits is rejected, as today.
   - Keep the browser's field and show below it the date that was understood, such as "Vence el 05/01/2027". Cost: small. The field still shows month/day in English, so criterion 4 isn't fully met.
   - Keep the browser's field as it is. Cost: none. It is right only if the browser is in Spanish, and criterion 4 must be changed in Jira. Texts 43 and AC14 are removed.
   - A calendar of our own or from a library. Cost: the highest, with a new dependency and accessibility to test.
2. **Is `1.250` now accepted as 1250?** The screen always shows `$ 1.250,00`, so people may type it that way. Recommended: **no, keep today's rules,** with an error that gives an example. Nothing is guessed, and the story changes no rules.
   - Alternative: accept points for thousands when they are in the right place (`1.250`, `1.250,00`, also with "$"). It is more comfortable, and `12.50` could still mean 12,50. Cost: more rules and tests, and someone who writes `1.250` for 1,25 would save 1250. It can be its own story, after watching a real owner use the app.

## What was checked, and what wasn't
On 2026-12-30.

**Texts.** All the source files of the web app that aren't tests, `index.html`, and the C# files with messages were read. Then a script took every text from the code (TypeScript and C#), and each one that a person can see was compared with the "Today" columns. Texts built from pieces were compared by hand. A search for `aria-`, `placeholder`, `title`, `alt` and `content:` found no others.

**Tried:**
- The formats, in Node 22.24.0 (ICU 78.3): grouping, the space after "$", and `5/1/2027` as the default date.
- The date field, in Chromium 159 on Linux, on a page with `lang="es-AR"`. Started in English, it shows `mm/dd/yyyy`; in Spanish, `dd/mm/yyyy`; in German, `dd.mm.yyyy`. The `lang` of the page or of the field changes nothing.
- **The `locale` of Playwright doesn't change the date field.** It changes `navigator.languages` only. A test of the date field in another language must start the browser in that language.

**Read in earlier stories:** the default .NET texts, in the plans and tests of CVRA-16 to CVRA-20. They weren't tried again: this computer has no .NET.

**Not checked:** Windows; Firefox, Safari and phones; how a screen reader says "$"; how Chrome on Windows chooses the date format; the documentation of the date field, because the network here blocks those sites; and the wording with a real shop owner.

## What the human checks on Windows before merging
1. Read every screen as an owner would: add, edit and delete a product and a lote, and leave fields wrong. Nothing sounds odd or is in English.
2. Set Chrome or Edge to English and open the app again. Amounts, numbers and dates are the same, also in the expiry date field.
3. Save a lote that expires on `05/01/2027`. The list says 05/01/2027, not 01/05/2027.
4. Stop the API and press "Guardar". The message is in Spanish and says what to do.
5. If you can, turn on Narrator (Ctrl + Windows + Enter). It reads the page with a Spanish voice, if Windows has one.
