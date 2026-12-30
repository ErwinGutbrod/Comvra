# CVRA-35: test report

**Result: AC1 to AC14 pass on Linux with Chromium. AC15 is pending: the pull request doesn't exist yet. No defect was found in the application code. Windows, phones, other browsers and a real screen reader weren't tested.**

Checked on 2026-12-30. The code is that of commit 2608f44.

| Tests | Result |
|---|---|
| Backend: format, build and 421 tests | Pass. The developers' run on this code, not repeated |
| Web app: check, build and 534 unit tests | Pass. The developers' run on this code, not repeated |
| End to end: 31 tests, with the real images | Pass. The tester's run. The developers ran 28 of them, without the images |

**End to end, how it ran.** Not with `npm run e2e`, which downloads a browser, but with `playwright test --trace off` and the installed Chromium 159; the version of Playwright here expects a newer build. The images were built from the Dockerfiles and `compose.yaml` of the repository. Temporary files outside it only added the certificate and the proxy of this computer to the build.

**No tests were added.** The "full app" below is those images, with the tester's own data.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | `products.e2e.ts`. Full app: `1250,50` shows `$ 1.250,50`, and empty shows "Sin precio" |
| AC2 | Pass | `spanish.e2e.ts`, "keeps the price after saving without changes". Full app, one product in a row: 0, removed, `1250,50`, 0 and the maximum, each saved again without changes. 0 stays 0, and is never sent as `null` |
| AC3 | Pass | Full app: the 16 values of the table, and `-0,01`, in the form. The accepted ones send one request with the right value. The rejected ones show text 6, 7 or 8 and send nothing |
| AC4 | Pass | Full app: `POST` and `PUT` without `price` give 400 with text 13, and both tables stay identical. `null` is saved |
| AC5 | Pass | `spanish.e2e.ts`, in 3 languages of the browser. Pictures |
| AC6 | Pass | `spanish.e2e.ts`, "fits in" 320, 641, 768 and 1280 pixels. See "The list" |
| AC7 | Pass | `spanish.e2e.ts`, "is a table for screen readers", with Chromium's tree. Contrast of "Sin precio": 15.6 normal, 14.3 open, 13.4 new, also when open |
| AC8 | Pass | Chromium's tree: the name is the label, and the description is the error and then the hint. `inputmode` is `decimal` |
| AC9 | Pass | `entries.e2e.ts`, "change the price of a product with 3 entries once" |
| AC10 | Pass | Full app: no price in the table, form, buttons or panel of a lote. A sent price is ignored, also `"basura"` and -5. The column isn't in the database |
| AC11 | Pass | See "Migration" |
| AC12 | Pass | See "Migration" |
| AC13 | Pass | Full app: -0,01 is rejected by the form and the API with text 6, and by the database in `INSERT` and `UPDATE` with `ck_products_price`. Nothing changes |
| AC14 | Pass | `texts.e2e.ts` |
| AC15 | Pending | Needs the checks of the pull request. The same commands passed here, as above |

## Migration

With the real migration image on PostgreSQL 18, and 11 products with 21 lotes. Besides the 6 cases of the rule's table:

| The product has | Its price |
|---|---|
| A lote with the maximum price | 9999999999.99 |
| Lotes at 0.01 and then 0, both with stock | 0.01 |
| Lotes at 300 and then 0 with stock, and a newer used-up one at 310 | 300 |
| Lotes inserted in the opposite order of their ids | That of the highest id |

- **Forward:** every price is right, and the other values are identical. Running it again changes nothing.
- **Back:** one price was first changed to 0 and another removed. Each lote got the price of its product, or 0. The columns, constraints and indexes are the same as before the migration.
- **The guide:** the query, the copy and its recovery work, and the original prices of the lotes came back exactly. These ran in Bash, not PowerShell.

## The list

Tried at 320, 641, 768, 769 and 1280 pixels with a name of 200 letters, a code of 50, the highest price and a stock of 4.294.967.294, closed, open and new. Nothing scrolls sideways, is cut off or overlaps. At 320 pixels, only that stock uses two lines, as the spec allows. The pictures were looked at.

**For the human to know, not a defect:** in two lines, the code has 76 pixels. A code such as `AZ-1000` uses 2 lines, and a barcode of 13 digits uses 3. Up to 640 pixels it was already so. From 641 to 768 it is new, because the approved plan uses two lines there too; from 769 on, the barcode fits in one.

## `webServer.e2e.ts`

"leave a large body to the API" sends a product without `price`, and **doesn't need a change.** The API answers 400 with the error of the description and also text 13. The test looks for the first, which proves that nginx let the 2 MB through.

## Limits

- **Not tested:** Windows and its PowerShell, phones, Firefox, Safari, Edge, a real screen reader, and the wording with a shop owner. The human checks Windows before the merge.
- **Not tested:** an old version together with a new one. Only the API's part was: a save without `price` is rejected.
