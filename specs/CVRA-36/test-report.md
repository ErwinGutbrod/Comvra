# CVRA-36: test report

**Result: AC1 to AC20 pass on Linux with Chromium. AC21 is pending: there is no pull request yet, but the same checks pass locally. No defect was found in the application code. Windows, phones, other browsers and a real screen reader weren't tested.**

Checked on 2026-12-31. The code is that of commit 74ea4bb.

| Tests | Result |
|---|---|
| Backend: format, build and 534 tests (95 unit, 439 integration) | Pass. The tester's run |
| Web app: check, build and 632 unit tests | Pass. The tester's run |
| End to end: 39 tests, with the real images | Pass, in one full run by the tester. The developers hadn't run all of them at once on the final code |

**End to end, how it ran.** Not with `npm run e2e`, which downloads a browser, but with `playwright test --trace off` and the installed Chromium 159; the version of Playwright here expects another build. The images were built from the Dockerfiles and `compose.yaml` of the repository. Temporary files outside it only added the certificate and the proxy of this computer to the build.

**No tests were added.** The "full app" below is those images, with the tester's own data.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | `products.e2e.ts`. Full app: "Por unidad" is chosen, and both options are kept |
| AC2 | Pass | `products.e2e.ts`, with the keyboard: texts 6 and 7, back to the saved price, and saving. `EditProduct.test.tsx` |
| AC3 | Pass | Full app: 409 with text 8 by the form and the API, with lotes of 0 and 0,35, in both directions. Three direct writes are rejected, also the one that changes both tables |
| AC4 | Pass | `EditProductTests` and `AddEntryTests`, in both orders. Full app: 60 pairs of requests at once. The lote won 22 and the measure 38, never both |
| AC5 | Pass | Full app: missing, `null`, `""`, `"liter"` and `"Weight"`, in the 4 `POST` and `PUT`: 400 with text 17. Nothing changes |
| AC6 | Pass | `entries.e2e.ts`, "never save units as kilos when the product changed meanwhile" |
| AC7 | Pass | Full app, in the form: every value of the table and 5 more. The 13 accepted ones send the right number. The 14 rejected ones show their text and send nothing |
| AC8 | Pass | `entries.e2e.ts`. Full app: the three weights, and `1.251,600 kg` |
| AC9 | Pass | `entries.e2e.ts`. Full app: the 13 lotes of AC7, each edited and saved without changes, are identical |
| AC10 | Pass | `entries.e2e.ts`. Full app: also in the API |
| AC11 | Pass | `entries.e2e.ts` for the form. Full app: text 15 in the API, and `ck_inventory_entries_quantity_whole` in `INSERT` and `UPDATE` |
| AC12 | Pass | Full app: negative, above each maximum and `NaN` are rejected by `ck_inventory_entries_quantity`, for both measures. Also 999999.9996 by weight, which rounds to a million |
| AC13 | Pass | Full app: the list with 8 products of both kinds. Picture |
| AC14 | Pass | Full app: forms, columns, panel and names of the buttons. Pictures |
| AC15 | Pass | `spanish.e2e.ts`, "fits in" the 5 widths. The pictures were looked at, also with the highest values. See "The list" |
| AC16 | Pass | `spanish.e2e.ts`, "is a table for screen readers", with Chromium's tree. Contrast of the prices and stocks: 15.6 normal, 14.3 open, 13.4 new, also when open |
| AC17 | Pass | `products.e2e.ts`. Chromium's tree: the question is the name of the group, both options have the error and then the hint, and the price has its hint and then text 6, which is also in the status |
| AC18 | Pass | See "Migration" |
| AC19 | Pass | See "Migration" |
| AC20 | Pass | `texts.e2e.ts`: 23 texts, and text 8 in its own test |
| AC21 | Pending | There is no pull request yet. Its three checks pass locally, as above |

## Migration

With the commands of `backend/README.md`, on PostgreSQL 18, from the images of develop with 5 products and 6 lotes. They had the highest values, a price of 0, no price, a used-up lote and a serial number.

- **Forward,** with the start command and with `dotnet ef`: everything is by unit, and the other values are identical. The second run changes nothing.
- **Back, all by unit,** with Docker only and with `dotnet ef`: the values and the structure of the tables are identical to those before.
- **Back, with 2 products by weight:** both ways stop with "Nothing was changed. 2 product(s) are sold by weight…" and their codes. A full copy before and after is identical. After deleting them, it works.
- **The copy of the guide,** recovered over the new tables: the original data comes back, the old app works, and updating again works too.
- **The example data:** `INSERT 0 4`, then `INSERT 0 0`.

**Mixes of versions,** each tried with the real images. All are as the spec says:

| Mix | What happened |
|---|---|
| New tables, old API | It loads, but 0,350 kg is 0. Adding a product or a lote gives 500 |
| Old tables, new API | Nothing loads |
| New API, old web app | It loads with only units, and nothing can be saved. With a stock of 0,350, the list doesn't load |
| Old API, new web app | Nothing loads |

## The list

Looked at in 320, 640, 641, 768, 769 and 1280 pixels, with normal and with the highest values. 640 and 320 are the space that a window of 1280 has with the zoom at 200% and 400%. Nothing is cut off, overlaps or scrolls sideways, and no number is split up to the limits of AC15.

**For the human to know, not defects:**
- At 320 pixels, everyday prices from `$ 10.000,00` already put "por kilo" on a second line here, such as `$ 12.500,00`. The spec says from `$ 100.000,00`; it depends on the font. AC15 allows it.
- At 320 pixels, a stock above `999.999,999 kg`, which needs several lotes, is split: `1.001.640,8` and `99 kg`. The approved plan accepts it.
- At 320 pixels, some short codes use 2 lines, such as `JAM-02`, and a barcode uses 3. It was already so in CVRA-35.

## Limits

- **Not tested:** Windows and its PowerShell (the commands ran in Bash), phones, Firefox, Safari, Edge, the zoom of a real browser window, a real screen reader, the local cluster, and the wording with a shop owner. The human checks Windows before the merge.
- **Contrast:** calculated from the colors of the page, only in the list.
