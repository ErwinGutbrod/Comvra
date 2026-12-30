# CVRA-34: test report

**Result: AC1 to AC16 pass on Linux. AC17 passes on GitHub, in PR #19. No problem was found in the application code. Windows, phones, other browsers and a real screen reader weren't tested.**

Checked on 2026-12-30, on Linux with Chromium. The application code is that of commit 2d0d4d1.

| Tests | Result |
|---|---|
| Backend: format, build, 55 unit and 313 integration tests | Pass. Developer's run at 7911234. `backend/` hasn't changed since, so the tester didn't repeat it |
| Frontend: check, build and 487 unit tests | Pass |
| End to end: 22 tests | Pass |

**Added by the tester:**

- `spanish.e2e.ts`, "says that a product or a lote no longer exists": texts 54, 63, 67 and 75 to 77 with the answers of the real API. Before, only unit tests with invented answers had them.
- `EntryForm.test.tsx`, one more amount: `$ 1.250,00` as copied from the list is rejected.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | See "Rows 1 to 113" |
| AC2 | Pass | Every end-to-end test with a page looks for the words. See "English put back" |
| AC3 | Pass | A script searched the 111 "Today" texts in the source without tests. The only matches are "Name", "Quantity", "Cost", "Price" and "Location" in the generated files of the migration, which are names in code. COMVRA stays |
| AC4 | Pass | `App.test.tsx`: "starts the name of every button with its visible text" |
| AC5 | Pass | `spanish.e2e.ts`: "says that a code or a serial number is repeated", with 84 and 85, and then with 83. Also in `ProductForm.test.tsx` and `EntryForm.test.tsx` |
| AC6 | Pass | `ProductRequestTests`, `EntryRequestTests` and the integration tests have each text, with its status and key. `texts.e2e.ts` compares the 22 texts marked "Both", and 78, between the real API and the web app |
| AC7 | Pass | The integration tests still expect "Product not found" and "Entry not found". The new end-to-end test shows the Spanish texts |
| AC8 | Pass | "never shows the text of the answer" in `App`, `ProductForm` and `EntryForm`, with the .NET bodies for 400, 404 and 500. `errors.e2e.ts` gets a real 404 of .NET |
| AC9 | Pass | The words are in the list of AC2, and the pictures were read |
| AC10 | Pass | `format.test.ts` has every value of "Formats". `spanish.e2e.ts`: "shows the same formats in" English, German and Spanish, also with the space that doesn't break |
| AC11 | Pass | `spanish.e2e.ts`: "keeps the expiry date after saving without changes", in Los Angeles and in Tokyo |
| AC12 | Pass | `entryRules.test.ts`: "reads back every amount to edit", with about 4,000 amounts up to the maximum. `EntryForm.test.tsx`: "saves the same values without changes" |
| AC13 | Pass | `EntryForm.test.tsx`: "accepts or rejects the amount", with each value of the table |
| AC14 | Pass | `EntryForm.test.tsx`: "accepts or rejects the date", with each value of the table. `entries.e2e.ts`: the field is of type `text`, and `05/01/2027` is saved as `2027-01-05` |
| AC15 | Pass | `spanish.e2e.ts`: "runs in English, outside UTC and Argentina" |
| AC16 | Pass | `products.e2e.ts`: `html` has `lang="es-AR"`, and no other element has `lang` |
| AC17 | Pass | `frontend`, `backend` and `e2e` passed on GitHub on commit `ebeccd9` of PR #19 |

## Rows 1 to 113

A script compared each "New" text of the spec with the source and with the tests. Texts with a variable part (12, 23, 24, 99 to 108 and 110 to 113) were compared by hand in the source. Every row has a test with the text of the spec.

| Rows | Tests |
|---|---|
| 1 | `products.e2e.ts` |
| 2 to 13 | `App.test.tsx` |
| 14, 15 | `Entries.flow.test.tsx` |
| 16 | `App`, `Entries.flow`, `EditProduct` and `EditEntry` tests |
| 17 to 22, 25 to 35 | `App.test.tsx`. The titles of the lote form are also in `EntryForm.test.tsx` |
| 23, 24 | `Entries.flow.test.tsx`: "names each entry", with the six values, and another test with empty ones |
| 36 to 38 | `ProductForm.test.tsx` |
| 39 to 45 | `EntryForm.test.tsx` |
| 46 to 48 | `ProductForm.test.tsx`, `EntryForm.test.tsx` |
| 49, 52 to 54 | `EditEntry.test.tsx` |
| 50, 51 | `EditProduct.test.tsx` |
| 55, 57, 81, 82 | `DeleteEntry.test.tsx` |
| 56, 58, 78 to 80 | `DeleteProduct.test.tsx`. The API's 78 is in `DeleteProductTests.cs` |
| 59 | `DeleteProduct.test.tsx`, `DeleteEntry.test.tsx` |
| 60 to 62 | `App.test.tsx` |
| 63 | `App.test.tsx`, `Entries.flow.test.tsx` |
| 64 to 67 | `Entries.flow.test.tsx` |
| 68, 72, 75 | `ProductForm.test.tsx` |
| 69, 73, 83 | `ProductForm.test.tsx`, `EntryForm.test.tsx` |
| 70, 71, 74, 76, 77 | `EntryForm.test.tsx` |
| 84 | `AddProductTests.cs`, `EditProductTests.cs`, `spanish.e2e.ts` |
| 85 | The integration tests of lotes (`TestHelpers.cs`), `spanish.e2e.ts` |
| 86 to 93 | `productRules.test.ts`, `ProductRequestTests.cs` |
| 94, 95, 98 to 102, 105, 106, 109 to 111, 113 | `entryRules.test.ts`, and `EntryRequestTests.cs` or the integration tests |
| 96, 97, 103, 104 | `entryRules.test.ts` |
| 107, 108 | The integration tests of lotes (`TestHelpers.cs`) |
| 112 | `EntryForm.test.tsx`, `EntryRequestTests.cs` |

## English put back (AC2)

One at a time, in a place where no other check of the test reads that text. Each run failed only because of the English check, which named the text. Each change was then removed.

| Kind | Text | Test that failed |
|---|---|---|
| Button | "Add entry", as the visible text | "delete a product only after its entries" |
| Error | "Write the costo with only digits, and a comma or a point before at most 2 decimals." | "fits in 320 pixels" |
| Status | "Loading entries…" | Tried by the developer, not repeated |

## Edge cases and pictures

Pictures of the list, the form with errors, the panel before deleting and a confirmation were looked at, at 1280 and 320 pixels. The Spanish reads well, and nothing overlaps.

- **At 320 pixels,** the page doesn't scroll sideways, and only the table of lotes does. The highest amount stays in one line in the panel.
- **Known limit, decided on purpose:** at 320 pixels, a stock above 99.999.999 uses two lines in its cell.
- **Also at 320 pixels, a long word in a product name is split,** such as "Galletita-s". It isn't new: `develop` splits the same words, and its column is narrower (89 pixels, now 100). At 360 and 390 pixels, the words that were tried aren't split.

## Time of the end-to-end tests

| | Tests | Time of the tests | Whole command |
|---|---|---|---|
| `develop` | 9 | 21 s | 77 s, building its images again |
| This branch | 22 | 30 s | 51 s, with the images already built |

The new tests add about 9 seconds. The limit of the job is 8 minutes.

## Limits

- **Not tested:** Windows, phones, Firefox, Safari, Edge, a browser with its own menus in another language, and a real screen reader. The names for screen readers were only read by the tests. The human checks Windows before the merge.
- **Not tested:** the wording with a real shop owner.
- **`npm run e2e` as one command wasn't used.** The network here refuses the browser download, so the same tests ran with an installed Chromium and local copies of the base images.
