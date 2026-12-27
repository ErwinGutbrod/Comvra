# CVRA-17: test report

**Final result: 24 of 24 criteria pass, without defects in the application. One minor inaccuracy in the plan. The human's five checks on Windows also passed. A real screen reader wasn't tested.**

Checked on 2026-12-27 at commit 3003faf, on Linux, with the real stack: PostgreSQL in Docker, the migration, the API in Development, the Vite development server, and Chromium through Playwright.

"Tests" means the automated tests, which the tester also read against the plan's strategy. They had no gaps, so the tester added none.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | Tests. In Chromium, the form opened empty above the list, with "Save" and "Cancel". A product was opened in the list while the form was open |
| AC2 | Pass | Tests. In Chromium, the form closed, “Alpha drill” was added. appeared, and the row had total 0 |
| AC3 | Pass | Tests. In Chromium, 45 products and "Item 25 wireless" saved from page 1: "Page 2 of 3", its row highlighted and inside the window. In a window 400 px high, the page scrolled until the new row was visible |
| AC4 | Pass | Tests. With a migrated empty database, "Add product" was there with "There are no products yet."; the table replaced it after the first save |
| AC5 | Pass | Tests, with five kinds of white space and a blank description. In Chromium, `  ITEM-25a ` was saved as `ITEM-25a` |
| AC6 | Pass | Tests, with the exact body of the 201 |
| AC7 | Pass | Tests, for the three forms of the SKU. In Chromium, ` abc-1 ` showed the error in the SKU field, and the database still had one product |
| AC8 | Pass | Tests: 20 requests at once gave one 201, nineteen 409 and one product |
| AC9 | Pass | Tests. The real API, through the web app's address, gave 409 with only the key `sku` |
| AC10 | Pass | Tests. In Chromium, both errors appeared at once and no request was sent |
| AC11 | Pass | Tests, on both sides. In Chromium, 50, 200 and 1,000 characters were saved whole. With 201, the name showed its maximum, kept the 201 characters and sent nothing |
| AC12 | Pass | Tests, for missing, null, blank, too long and forbidden characters, without rows saved. The real API gave the three keys in one 400 |
| AC13 | Pass | Tests, for 400 and 409, in both environments, and for the texts of the API next to their fields |
| AC14 | Pass | Tests. In Chromium, with the answer delayed 2 seconds: a double click, another click, Enter twice, typing and "Cancel" gave one POST. The button said "Saving…", the fields were read-only and the form stayed open |
| AC15 | Pass | Tests. In Chromium, a save worked after a duplicate, after empty fields and after the API was stopped |
| AC16 | Pass | Tests. In Chromium, a duplicate kept the three values, and changing the SKU removed only its error |
| AC17 | Pass | Tests, for each kind of failure. In Chromium, the message appeared with the API stopped, and after about 5 seconds with the table locked |
| AC18 | Pass | Tests. With the table locked in the real database, the first save timed out and was completed later. The second showed "…Your earlier attempt may have saved it.", and there was one product |
| AC19 | Pass | Tests. In that same case, "Cancel" requested the list again |
| AC20 | Pass | Tests. The real API gave a 400 or 415 without `errors` for malformed JSON, a number as the SKU and another content type |
| AC21 | Pass | Tests, in both environments: without tables, only `type`, `title`, `status` and `traceId`, with `42P01` in the log. The real 409 has no constraint name |
| AC22 | Pass | Tests. In Chromium, a product was added with only the keyboard: the cursor started in SKU, went to the first wrong field, and ended in "Add product", also after "Cancel". Enter in the description added a line and sent nothing |
| AC23 | Pass, without a real screen reader | Tests. In Chromium's accessibility tree, each field has its label with "(required)" or "(optional)", its invalid state, and its error as the description. The single status had "Saving…", then the confirmation, and the general errors. See the note below |
| AC24 | Pass | Every command in the root README's table passed: 134 frontend tests and 140 backend tests (17 unit, 123 integration), 0 failed, 0 skipped, 0 build warnings |

**Note on AC23:** the error of a field is in the status only when the cursor was already in that field. Otherwise the cursor moves to it, and the screen reader should read the error with the field. This is the plan's design, and only a real screen reader can confirm that it sounds right.

| Edge case | Result | Evidence |
|---|---|---|
| Saved, but the list fails to load | Pass | Tests. In Chromium, the confirmation stayed next to "The products could not be loaded.", and "Try again" went to the new product |
| The data changes before the list loads | Pass | Tests: the product was deleted meanwhile |
| An open product | Pass | Tests. In Chromium, it stayed open with the form, and closed when the list loaded again |
| The list is loading or failed | Pass | Tests |
| An answer after the 5 seconds | Pass | Tests, and the locked table of AC18: one product, not two |
| Same name, different SKU | Pass | Tests, including the order by SKU |
| Characters that can't be used | Pass | Tests, on both sides. The real API gave 400 for NUL |
| Emoji | Pass | Tests, on both sides. In Chromium, 25 emoji and one letter exceeded the 50 |
| Unusual letters | Pass | Tests, with Spanish, Greek and German letters |
| Text that looks like HTML | Pass | Tests. In Chromium, `<img src=x onerror=alert(1)>` was shown as text and didn't run |
| Not valid JSON, or a number as the SKU | Pass | See AC20 |
| Products over the maximums, added with SQL | Pass | In Chromium, a product with an 80-character SKU and a 304-character name was shown whole |
| "Cancel" loses what was typed | Pass | Tests: the form opens empty again. Reloading the page wasn't tried; nothing in the code stores what was typed |
| Window 375 px wide | Pass | The list, the form with errors, and the list after saving a 197-character name didn't scroll sideways |

Screenshots of the real app, in the project files and not in the repository: `CVRA-17/form-errors.png` and `CVRA-17/product-added.png`. The tester looked at both, and at two more at 375 px: nothing overlaps or is cut off, and the errors and the new row are easy to see.

## Not verified
- **A real screen reader.** Only the roles, names, descriptions and status text were checked.
- Browsers other than Chromium.
- Production mode by hand. The tests cover its errors.

The cloud session couldn't check Windows or Visual Studio. The human did the five checks at the end of the [spec](spec.md) on their Windows PC on 2026-12-27, and reported that all of them passed.

## Defects
No defects in the application.

**Minor, in the plan's risks:** it says that a line break pasted inside a SKU is removed, so `AB` + line break + `C` becomes `ABC`. In Chromium it becomes `AB C`, with a space. The user sees it before saving, and the spec isn't affected. If the documentation describes this case, it must say that a space replaces the line break.

## After the review

The review of PR #11 found three small problems in the frontend, none blocking. They were fixed with three new tests. The whole frontend suite then passed again, with 137 tests, as did lint, format check and build. The backend did not change.
