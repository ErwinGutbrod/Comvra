# CVRA-18: test report

**Final result: 26 of 26 criteria pass, without defects in the application. The human's five checks on Windows also passed. A real screen reader wasn't tested.**

Checked on 2026-12-27 at commit 10e65c6, on Linux, with the real stack: PostgreSQL in Docker, the migration, the API in Development, the Vite development server, and Chromium through Playwright.

"Tests" means the automated tests, which the tester also read against the plan's strategy. They had no gaps, so the tester added none.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | Tests. In Chromium, "Edit" was in the open product, and the form opened above the list with “Item 05 new” in its title, "Save" and "Cancel". For a product low in the list, in a window 400 px high, the page moved up to the form |
| AC2 | Pass | Tests. In Chromium, the three values were changed with SQL after the list loaded. The form showed the new ones, with an empty description, while the list kept the old name |
| AC3 | Pass | Tests. In Chromium, with the answer delayed: "Loading product…", no fields and only "Cancel". After "Cancel", another form was open when the late answer arrived, and it didn't change |
| AC4 | Pass | Tests, for each kind of failure. In Chromium, the message appeared with the API stopped, and after about 5 seconds with the table locked. No fields were shown. With the API started, "Try again" loaded the product |
| AC5 | Pass | Tests. In Chromium, no "Edit" or "Add product" while adding or editing. After changing page and opening another product, the title and the typed text were the same |
| AC6 | Pass | Tests. In Chromium, “Item 25 zz” was saved. appeared, the form closed, and the new values were there after reloading the browser |
| AC7 | Pass | Tests. In Chromium, 45 products and a product of page 1 renamed to "Item 25 zz": "Page 2 of 3", with its row highlighted and inside the window, also at 400 px high. Without a change of place, the same page and the row highlighted |
| AC8 | Pass | Tests. In the real database, the id, the three entries, the total of 6 and the 45 products didn't change |
| AC9 | Pass | Tests. In Chromium, "Save" without changes kept the values, including CR LF in the description |
| AC10 | Pass | Tests, with the exact body of the 200. In the real API, `PUT` and the next `GET` gave the same body, with the real total, and a missing description became null |
| AC11 | Pass | Tests, on both sides. In Chromium, the three errors appeared at once and nothing was sent. The real API gave the three keys in one 400 |
| AC12 | Pass | Tests. In Chromium, `IT-5n` was changed to `it-5N` and saved |
| AC13 | Pass | Tests. In Chromium, ` it-7 ` showed the error in the SKU field, and the database didn't change. The real API gave 409 with only the key `sku` |
| AC14 | Pass | Tests. In Chromium, a SKU with a hidden line break showed the error and sent nothing. Typing one letter corrected it, and so did typing the same value again. A 300-character name, which wasn't changed, was shown whole and blocked the save |
| AC15 | Pass | Tests. In Chromium, after deleting the product with SQL: the message, no fields, and only "Cancel" |
| AC16 | Pass | Tests. In Chromium, deleted with SQL while the form was open: the message, the typed name stayed, and no product was added |
| AC17 | Pass | Tests. In Chromium, "Cancel" loaded the list again without the product, in both cases |
| AC18 | Pass | Tests. The real API gave 404 for the ids 99, 0, -1, 2147483648 and `abc`. In Chromium, a 404 with HTML or with the title "Not Found" never said "no longer exists", when reading or saving |
| AC19 | Pass | Tests, for each kind of failure. In Chromium, the message appeared with the API stopped, with a 502 in HTML, and after about 5 seconds with the table locked. That save was completed later, and saving again was safe. After starting the API, the same request was saved. "Cancel" loaded the list again |
| AC20 | Pass | Tests. In Chromium, a 400 and two kinds of 404 said that the changes were not saved. A change in a field removed its error |
| AC21 | Pass | Tests, in both environments. In the real API without the table, reading and saving gave a 500 without details, with `42P01` in the log. The 409 has no constraint name |
| AC22 | Pass | Tests. In Chromium, with the answer delayed 1.2 seconds: Enter twice, a click, typing and "Cancel" gave one PUT, "Saving…" and read-only fields. A double click also gave one |
| AC23 | Pass | Tests, including a deletion before and after it is committed. In the real API: 240 changes to one product, 8 at a time, were all 200 and never mixed; 100 rounds of two products to one new SKU were always one 200 and one 409. See the note below |
| AC24 | Pass | Tests. In Chromium, a product was edited with only the keyboard: "Edit" was the next Tab stop after the name, the position went to the title and then to SKU, and to the first wrong field after an error. Enter saved from the name and added a line in the description. "Cancel" returned to "Edit", or to "Add product" when "Edit" was no longer there. Saving went to "Add product" |
| AC25 | Pass, without a real screen reader | Tests. In Chromium's accessibility tree, "Edit" and the form are named `Edit “Item 05”`, and each field has its label with "(required)" or "(optional)", its invalid state, and its error as the description. The single status had, in order, "Loading product…", "Saving…" and “Item 05” was saved., and also the errors of AC4, AC15, AC16 and AC19 |
| AC26 | Pass | The tester ran the commands of the root README's table except `npm ci`, which the frontend agent's environment already had: 194 frontend tests and 179 backend tests (17 unit, 162 integration), 0 failed, 0 skipped, 0 build warnings. The tests of adding a product still pass. Their checks are the same; some backend helpers were moved to a shared file |

**Note on AC23:** in 30 changes and deletions sent together to the real API, every change arrived first and gave 200. The 404 comes from the automated test, which controls the order.

**Note on AC25:** as in CVRA-17, the error of a field is in the status only when the cursor was already in that field. Otherwise the cursor moves to it, and the screen reader should read the error with the field.

| Edge case | Result | Evidence |
|---|---|---|
| Someone else changes the product while the form is open | Pass | In Chromium, with two windows: the last save replaced the three values, without a warning |
| Saved, but the list fails to load | Pass | Tests. In Chromium, the confirmation stayed with the list's error, and "Try again" highlighted the product |
| Deleted between saving and loading the list | Pass | Tests. In Chromium, the confirmation stayed and the list showed what exists |
| The form shows newer values than the list | Pass | In Chromium, the list kept the old ones, and "Cancel" sent no request |
| Paging or closing the product while the form is open | Pass | Tests, and Chromium |
| A save without a clear answer, then different values | Not tested | Very rare, and accepted in the spec. The late save itself was seen in AC19 |
| A save without a clear answer, then a duplicate SKU | Pass | Tests. In Chromium, the message was the normal one |
| Hidden characters | Pass | See AC14 |
| Spaces around a name, or a blank description | Pass | In Chromium, saving removed the spaces, and the blank description became null |
| Exchanging the SKUs of two products | Pass | In the real API: 409 directly, and 200 with a temporary SKU |
| Values that aren't changed | Pass | See AC9. Two spaces inside the description were also kept |
| Invalid values for a product that doesn't exist | Pass | Tests. The real API gave 400, and 404 with valid values |
| An id that isn't a valid number, or an id or total in the body | Pass | Tests, and the real API |
| Not valid JSON, a number as the SKU, or another content type | Pass | Tests. The real API gave 400 or 415 without `errors` |
| Text that looks like HTML | Pass | In Chromium, `<img src=x onerror=alert(1)>` was saved, shown as text and didn't run |
| "Cancel" or reloading loses what was typed | Pass | "Cancel" in Chromium. Reloading with typed text wasn't tried; nothing in the code stores it |
| Window 375 px wide | Pass | The open product, the form with an error, and the list after saving a 200-character name didn't scroll sideways |

**Log:** a duplicate SKU leaves one `fail:` entry when changing a product and two when adding one, as `backend/README.md` says.

Screenshots of the real app, in the project files and not in the repository: `CVRA-18/edit-form.png` and `CVRA-18/product-saved.png`. The tester looked at both, and at three more at 375 px: nothing overlaps or is cut off.

## Not verified
- **A real screen reader.** Only the roles, names, descriptions and status text were checked.
- Windows and Visual Studio by the cloud session. The human did the five checks at the end of the [spec](spec.md) on their Windows PC on 2026-12-27, and reported that all of them passed.
- Browsers other than Chromium.
- Production mode by hand. The tests cover its errors.

## Defects
None.
