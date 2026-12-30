# CVRA-34: plan

## What you approve

1. **No library and no text catalogue.** Each text stays next to its component, as today. Only the words change.
2. **The expiry date is a text field.** Its rules are in `format.ts` and `entryRules.ts`. There is no calendar.
3. **Every end-to-end test also looks for forgotten English,** not only a new one. It also sees texts that last a moment, such as "Guardando…".
4. **A longer list of English words than AC2 has.** The list of the spec misses five texts, such as "SKU" and "Serial number". See [Forgotten English](#forgotten-english-ac2-and-ac9).
5. **An exception to the agent limits:** `backend-dev` also changes one line of the root `README.md`, line 37, which quotes "Try again". Nothing else outside `backend/`, `deploy/` and `frontend/` changes, not even `ci.yml`.

**Small decisions that the spec leaves open:**

- **A date with mixed separators, such as `5/1-2027`, is rejected.** So is `2027-01-05`. Spaces at the ends are removed, as in the other fields.
- **The date field opens the number keypad on phones.** Some keypads have no "/", and there `05012027` works.
- **For screen readers, the error of the date is read before the example.**

There are no deviations from the wording of the spec.

## Approach

### Texts

Write each text whole, as in the spec, so that a search finds it. Only these have a variable part, besides the name of the product:

| Where | Shape | Why it works |
|---|---|---|
| `entryRules.ts` `checkAmount(name: 'costo' \| 'precio', text)` | `Escribí un ${name}.`, `El ${name} no puede ser menor que 0.` | Both words are masculine |
| `entryRules.ts` `checkText(subject, text)`, with `'El número de serie'` or `'La ubicación'` | `${subject} puede tener hasta 100 caracteres.`, `${subject} tiene más de un renglón o símbolos que no se pueden usar.` | The article is in the subject, and nothing else changes with the gender |
| `EntryRequest.cs` `[Amount("costo")]`, `[Amount("precio")]` | As `checkAmount` | Same |
| `describeEntry` | No change: the titles of the columns in lowercase, and the values | `número de serie SN-1` is right |

- **Labels:** whole texts, with "obligatorio" or "obligatoria". Don't build them.
- **Two whole texts instead of a shared ending:** 62 and 63 in `Products.tsx`, and 73 and 74 in `EntryForm.tsx`. Today they are built from pieces.
- **Limits in 97, 105 and 106:** written in the text, with their points. The numbers of the rules don't change.
- `<html lang="es-AR">` in `index.html`. No other element has `lang`.

### Formats, in `format.ts`

Nothing uses `navigator.languages` any more.

| Function | Rule |
|---|---|
| `formatWholeNumber` | One `Intl.NumberFormat('es-AR')` |
| `formatMoney` | `$`, U+00A0 written as `\u00A0`, and the number in `es-AR` with 2 decimals |
| `formatDate` | Turns `YYYY-MM-DD` into `DD/MM/YYYY` by reordering the text. Without `Date`, no time zone can change the day |
| `formatAmountToEdit` | `value.toFixed(2)` with a comma. It doesn't use `formatMoney` |
| `parseDate`, new | See below |

`PagedList` uses `formatWholeNumber` for both page numbers.

### The date field

`parseDate(text)` returns `YYYY-MM-DD`, or undefined:

1. The text is `D/M/YYYY`, with 1 or 2 digits for the day and the month, and `/`, `-` or `.`, the same one twice. Or it is exactly 8 digits, `DDMMYYYY`. Only the digits 0 to 9.
2. The year is from 1900 to 9999, as in the API.
3. The date exists. `Date.parse` isn't enough: it turns 31 February into 3 March. Convert it back with `toISOString()` and compare.

Eight digits in the order of year, month and day are never accepted by mistake: the year would be before 1900.

| Part | Change |
|---|---|
| State | What was typed, as text, in `typed.expiryDate`. When editing, it starts with `formatDate(entry.expiryDate)` |
| `checkEntry(typed)` | Trims the text. Empty gives `null`. A date gives `YYYY-MM-DD`. Anything else gives text 109, and nothing is sent |
| Removed | `isDateIncomplete`, `checkDate`, `dateInput`, `validity.badInput`, `type="date"` and `max` |
| Input | `inputMode: 'numeric'`. No `maxLength`, which would cut a pasted text without a word, and no `placeholder` |
| Example, text 43 | A `<p className="hint" id="entry-expiryDate-hint">` between the label and the input |
| `useForm.fieldProps(field, hintId?)` | `aria-describedby` has the id of the error, if any, and then `hintId`. Without both, the attribute isn't there |

What was typed stays as it is: `5/1/2027` isn't rewritten in the field.

### CSS, for 320 px

Tried in a browser. Three things break today's layout with the new texts, and `styles.css` fixes them:

| Problem | Change |
|---|---|
| "Código" is cut in two in the table of products | In the narrow layout, `.sku` is `4.75rem` wide instead of 22% |
| The highest amount is cut between digits in the panel before deleting | In the narrow layout, `.form dt` is `7.5rem` and the gap `0.5rem`. "Número de serie" then uses two lines |
| The example needs its own style | `.field .hint`: `--muted`, and a small margin below |

## API contract and data changes

Fixed here, so that both agents can work at once.

- **Only the texts in `errors` change:** 78, 84 to 95, 98 to 102 and 105 to 113, where the spec says "API" or "Both". The statuses, the keys, the order of the errors and the JSON values are the same.
- **"Product not found" and "Entry not found" don't change.** `getMissing` in `api.ts` compares them.
- **The default .NET texts, "Healthy" and "COMVRA API" don't change.**
- `expiryDate` is still `YYYY-MM-DD` or null in the JSON.
- No migration.

## Backend / deploy tasks

For `backend-dev`, in one commit: `CVRA-34: Write the messages of the API in Argentine Spanish`.

1. `ProductRequest.cs`, `EntryRequest.cs`, `EntryEndpoints.cs` and `InventoryEndpoints.cs`: the texts above.
2. The tests, with whole Spanish texts, not taken from the code:

   | File | Change |
   |---|---|
   | `ProductRequestTests.cs`, `EntryRequestTests.cs` | Expected texts. In the amounts, `{0}` becomes "costo" and "precio" |
   | `TestHelpers.cs`, which the entry tests also use | Expected texts of `errors` |
   | `AddProductTests.cs`, `EditProductTests.cs`, `DeleteProductTests.cs` | Texts 84 and 78 |

   Some of them compare `GetRawText()`, where `ó` could be written as `\u00F3`. If one fails for that reason, compare with `JsonElement.DeepEquals`, as `CheckInvalidAsync` does.
3. Check that a test covers each text, also 107 and 108, and don't touch the tests of the titles.
4. Guides: "Try again" becomes "Probar de nuevo" in `backend/README.md` 139, `deploy/README.md` 101 and the root `README.md` 37. "SKU" stays where it is the field of the API.

## Frontend tasks

For `frontend-dev`. It can work at the same time as `backend-dev`: the unit tests use the texts of the spec, not the API. Both agents share the folder, so each one commits only its own paths.

| # | Commit | Content |
|---|---|---|
| 1 | `CVRA-34: Use Argentine formats and a day/month/year date field` | `format.ts`, `entryRules.ts`, `useForm.tsx`, `EntryForm.tsx`, `PagedList.tsx`, `.hint`, and their tests |
| 2 | `CVRA-34: Write the web app in Argentine Spanish` | All the texts, `index.html`, the rest of the CSS, and the tests |
| 3 | `CVRA-34: Test the language and the formats from end to end` | `playwright.config.ts` and `e2e/` |
| 4 | `CVRA-34: Quote the new texts in the guide of the web app` | `frontend/README.md` |

After commits 1 and 2, `npm run check`, `npm run build` and `npm test` pass. The end-to-end tests pass only when both agents have finished.

**In `frontend/README.md`:** every quoted button, label and message. Also the sentence "Numbers and dates use the format of the browser's language", the rule of the expiry date, and the paragraph about commas and points. The guide stays in English.

### Existing tests that change

In the trial, 273 of the 415 unit tests failed after changing only the code. All are in these files:

| File in `src/` | Kind of change |
|---|---|
| `App.test.tsx`, `Entries.flow.test.tsx`, `DeleteEntry.test.tsx`, `DeleteProduct.test.tsx`, `EditEntry.test.tsx`, `EditProduct.test.tsx`, `ProductForm.test.tsx` | Texts, names and formats. Remove the mocks of `navigator.languages` |
| `EntryForm.test.tsx` | Also the date: type `text`, values as `31/12/2026`, no `max`, no `makeIncomplete`. `errorOf` must look for the id that ends in `-error`, because the date always has a description |
| `entryRules.test.ts` | Texts, and the date rules without the second parameter |
| `format.test.ts` | Rewritten |
| `productRules.test.ts` | Texts |

`api.test.ts` and `apiUrl.test.ts` don't need changes. In `e2e/`: `products`, `entries`, `errors` and `test.ts`. `webServer.e2e.ts` doesn't change.

**U+00A0 in tests:** Testing Library's `getByText` needs a normal space, but `getByRole` with a name needs `\u00A0`. Playwright treats both spaces as equal, also in `toHaveText`. To prove the U+00A0, compare `textContent`.

## Test strategy

### Forgotten English (AC2 and AC9)

`e2e/test.ts` replaces the `page` fixture, so every test with a page has the check:

- **What it reads:** a `MutationObserver`, installed with `page.addInitScript`, runs after each change of the page. It sends to the test (`page.exposeFunction`) the title, every text of the body, also the hidden ones and the status, and the attributes `aria-label`, `aria-description`, `aria-valuetext`, `aria-roledescription`, `title`, `alt` and `placeholder`. In this app, every accessible name comes from there.
- **When it fails:** at the end of the test, if a text has a word of the list. It names the texts. It also fails if it never saw "COMVRA", so that it can't pass by reading nothing.
- **How it compares:** whole words, ignoring case, with `\p{L}` and `\p{N}` for the limits. `\b` is wrong here: it finds "not" in "notó".
- **The list:** the words of AC2, and `sku`, `serial`, `number`, `exists`, `longer`, `earlier`, `attempt`, and `inventario` and `ítem` for AC9. A script compared it with the tables: every old text has at least one of these words, and no new text has any. Don't add "no", "a" or "total", which are also Spanish.
- **Test data:** today's data ("Drill", "Shelf A", "With a case") has none of the words. New tests use "Yerba" and "Estante A".

| Situation | Test |
|---|---|
| Add, edit and delete | `products.e2e.ts`, `entries.e2e.ts` |
| The API stopped, a slow API, 404 | `errors.e2e.ts` |
| Every field wrong, a repeated code and serial number, 21 products in 2 pages | `spanish.e2e.ts`, new |

### Texts marked "Both" (AC6)

`e2e/texts.e2e.ts`, new, sends each wrong value to the real API and gives the same value to `checkProduct` or `checkEntry`, imported from `src/`. The two texts must be equal. It has a table with the 22 texts marked "Both": 86 to 95, 98 to 102, 105, 106 and 109 to 113. It also compares 78 with the panel on the screen.

No project reads files of the other one. The unit tests of each side have the texts of the spec, and this test finds a difference between the two.

### Browser of the end-to-end tests (AC10, AC11, AC14 and AC15)

`playwright.config.ts`: `locale: 'en-US'`, as today, and `timezoneId: 'America/Los_Angeles'` instead of UTC.

**The browser doesn't need to start in another language.** That was needed only for the browser's own date field. A text field shows only what the app writes. A test checks that it isn't a date field again.

### Each criterion

| Criteria | Task | Test or check |
|---|---|---|
| AC1 | Backend 1, frontend 2 | The unit tests of each component and rule, with the whole text. The tester goes through rows 1 to 113 and names the test of each one |
| AC2 | Frontend 3 | The `page` fixture. The tester puts back three English texts, one at a time (a button, a status, an error), and each run must fail |
| AC3 | Backend 1, frontend 2 | Tester: a script searches the "Today" columns in `frontend/src`, `frontend/index.html` and `backend/src`, without tests. Texts of one word are checked by hand, because "Name" and "Delete" are also names in code |
| AC4 | Frontend 2 | `App.test.tsx`: "starts the name of every button with its visible text", with an open product that has a lote |
| AC5 | Backend 1, frontend 2 | `ProductForm.test.tsx` and `EntryForm.test.tsx`, also with text 83. `spanish.e2e.ts` with the real API |
| AC6 | Backend 1 and 2 | `ProductRequestTests`, `EntryRequestTests`, the integration tests, and `texts.e2e.ts` |
| AC7 | Backend 3, frontend 2 | The integration tests of the titles, without changes. `EditEntry`, `EditProduct`, `EntryForm`, `ProductForm` and `Entries.flow` tests |
| AC8 | Frontend 2 | `ProductForm`, `EntryForm` and `App` tests: "never shows the text of the answer", with the real .NET bodies for 400, 404 and 500 |
| AC9 | Frontend 2 and 3 | The fixture, and the exact texts of AC1 |
| AC10 | Frontend 1 and 3 | `format.test.ts`: "writes amounts, numbers and dates as in Argentina", with each value of the spec and the languages en-US, de-DE and es-AR. `spanish.e2e.ts`: "shows the same formats in German and Spanish", with `textContent` |
| AC11 | Frontend 1 and 3 | `format.test.ts`: "keeps the day in any time zone". `spanish.e2e.ts`: "keeps the expiry date after saving without changes", in Los Angeles and in Tokyo |
| AC12 | Frontend 1 | `entryRules.test.ts`: "reads back every amount to edit", with the 4,000 amounts of today's test. `EntryForm.test.tsx`: "saves the same values without changes" |
| AC13 | Frontend 1 | `EntryForm.test.tsx`: "accepts or rejects the amount …", with each value of the table and the request |
| AC14 | Frontend 1 and 3 | `EntryForm.test.tsx`: "accepts or rejects the date …", with each value. `format.test.ts`: every day from 1900 to 2100, in both directions. `entries.e2e.ts`: `05/01/2027` is saved as `2027-01-05`, and the field is of type `text` |
| AC15 | Frontend 3 | `spanish.e2e.ts`: "runs in English, outside UTC and Argentina" reads `navigator.language` and the time zone in the page |
| AC16 | Frontend 2 and 3 | `products.e2e.ts`: `html` has `lang="es-AR"`, and it is the only element with `lang` |
| AC17 | All | The three checks of the pull request |
| 320 px | Frontend 2 | `spanish.e2e.ts`: "fits in 320 pixels" checks that the page doesn't scroll sideways, in the list, the form with errors and the panel. Tester: looks at the pictures, with the highest amounts |

| Who | Command |
|---|---|
| backend-dev | `dotnet format backend/Comvra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |
| frontend-dev | In `frontend/`: `npm ci`, `npm run check`, `npm run build`, `npm test` |
| tester, after both | All of the above, and `npm run e2e` in `frontend/` |

**You check on Windows** the five points at the end of the spec.

## Risks

| Risk | What reduces it |
|---|---|
| **Deployment order.** With a new web app and an old API, 84 and 85 are in English. With an old web app and a new API, they are in Spanish in an English page | Neither breaks anything. Update the API first or both together. The full app and the cluster guide build both |
| A page that was open before the update keeps the old web app | Reload it. The server already makes the browser check for a new version |
| Someone changes a text in one side only | `texts.e2e.ts` fails |
| A new text in English has none of the listed words | Reviews. The list proves the texts of today, not of the future |
| The end-to-end job has a limit of 8 minutes, and there are more tests | They share the same started app. The tester reports the time before and after |
| Owners miss the calendar | It was accepted in Q1. The example and 8 digits without "/" make it quick |
| Firefox and Safari could group or write something else | Not tried. The formats come from a standard that they share, but only Chromium is tested |

## What I tried

On 2026-12-30, on Linux, with Node 22.24.0 and Chrome for Testing 159, in a copy outside the repository:

- **Today's tests:** 415 pass, in 13 files.
- **The formats and dates of the spec:** all as in the tables. `parseDate` was right for each of the 2,958,464 days from 1900 to 9999, with "/" and with only digits.
- **A trial of the whole web app in Spanish,** with a small false API: in English, German and Spanish, and in Los Angeles and Tokyo, the list and the form were the same, and saving without changes kept every value.
- **The English check:** it found nothing in the trial, and saw "Guardando…" and "Cargando lotes…". With "Loading entries…" put back, it found it.
- **At 320 px:** the page never scrolls sideways. The two problems above were seen, and their changes fixed them.
- **Importing `src/` from `e2e/`:** the types and the test runner accept it.

**Not tried:** the backend, because this computer has no .NET; the end-to-end tests, because Docker isn't running here; Windows, phones and screen readers.
