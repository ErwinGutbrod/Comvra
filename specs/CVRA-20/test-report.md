# CVRA-20: test report

**Final result: 41 of 41 criteria pass, without defects against the spec. AC41 rests on the developers' run of the test suites, which the tester didn't repeat. The human's six checks on Windows also passed, on 2026-12-28. A real screen reader wasn't tested.**

Checked on 2026-12-28 at commit a84be63, on Linux, with the real stack: PostgreSQL 18 in Docker, the migration, the API in Development, the Vite development server, and Chromium through Playwright.

"Tests" means the automated tests, which the tester read against the plan's strategy but didn't run. They had no gaps, so the tester added none. Everything after "In Chromium" or "The real API" was run by the tester.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | Tests. In Chromium, an empty form opened above the list, with the product in its title, for a product without entries and one with 45 |
| AC2 | Pass | Tests. In Chromium, an entry with every field was saved only in its product, and was the same after reloading the browser |
| AC3 | Pass | Tests. In Chromium, 0, 0 and 0 were accepted, and the other fields showed "-" |
| AC4 | Pass | Tests. The real API gave 201 with the entry, without `Location` |
| AC5 | Pass | Tests. In Chromium, a cost changed with SQL appeared in the form. With the API stopped: "The entry could not be loaded.", and "Try again" worked. An entry deleted with SQL: "This entry no longer exists." |
| AC6 | Pass | Tests. In Chromium, removing the date of an entry and changing its quantity saved both |
| AC7 | Pass | Tests, with 20 changes at once. In Chromium, with two tabs, the last save stayed, with both of its values |
| AC8 | Pass | Tests. The real API gave 200, removed the missing optional fields, and gave 400 for the missing required ones |
| AC9 | Pass | Tests. In Chromium, the confirmation showed the six values and the rule, and nothing was sent |
| AC10 | Pass | Tests. In Chromium, only that entry was deleted, and the message named the product |
| AC11 | Pass | Tests. In Chromium, with two tabs, the second said that the entry no longer exists |
| AC12 | Pass | Tests. In Chromium, the product said that it has no entries, its total was 0, and then it was deleted |
| AC13 | Pass | Tests. In Chromium, with 45 entries, the total counted all the pages, the product stayed open, and the list of products wasn't requested |
| AC14 | Pass | Tests. In Chromium, a new entry appeared highlighted on page 2 of 3, and without its date on page 3. Deleting on page 2 stayed there. Deleting the only entry of page 3 went to page 2 of 2. Neither highlighted a row |
| AC15 | Pass | Tests. In Chromium, with both requests failing, the message stayed, no old total was shown, and each "Try again" worked |
| AC16 | Pass | Tests. In Chromium, -1 and -0,01 gave the error without a request |
| AC17 | Pass | Tests. In Chromium, six errors at once, with what was typed. The real API gave the six keys |
| AC18 | Pass | Tests. In Chromium, every accepted text of the table was saved in `es-AR`, and every rejected one was rejected in `es-AR` and `en-US` |
| AC19 | Pass | Tests. In Chromium, `1.000`, `1,000`, `2,5` and values above the maximums gave their errors |
| AC20 | Pass | Tests. In Chromium in `es-AR`, the form showed `1234,50` and `9999999999,99`, and saving them unchanged left the same row in the database |
| AC21 | Pass | Tests. In Chromium, a partial date, 02/30, the years 27 and 1899, and a date with one part removed gave the error without a request. A partial date also did in `es-AR` |
| AC22 | Pass | Tests. In Chromium, changing either field removed the error |
| AC23 | Pass | Tests. In Chromium, `sN-9` was rejected because of `Sn-9`, also when the other entry has quantity 0. The same number in another product, and changing only its case, were accepted |
| AC24 | Pass | Tests. The real API gave 400 for `"5"`, 2.5, 3000000000, a cost of `"5"` and `31/12/2026`, and saved nothing |
| AC25 | Pass | Tests. The real API gave the planned 404 titles for the four requests, and 400 before 404 |
| AC26 | Pass | Tests. In Chromium, with the entry and then the product deleted with SQL, the form said which one no longer exists. After editing, what was typed stayed. When deleting, the confirmation closed with its message |
| AC27 | Pass | Tests. In Chromium, with the API stopped: the warning had the keyboard position, Enter again sent nothing, and the entries and the total were requested. With an answer lost after saving, the entry appeared by itself |
| AC28 | Pass | Tests. In Chromium, after a lost answer, saving again gave the real 409 with the added text, and the entry was there once |
| AC29 | Pass | Tests. In Chromium, a change and a deletion held by a lock in the database gave their message after 5 seconds. Both were still done when the lock ended, and trying again worked |
| AC30 | Pass | Tests. In Chromium, with a simulated 400 without fields, both messages appeared |
| AC31 | Pass | Tests. In Chromium, "Cancel" after an error loaded the entries and the total again |
| AC32 | Pass | Tests, with each of the six forms. In Chromium, changing page and opening another product kept the form and its product |
| AC33 | Pass | Tests. In Chromium, with the product closed or on another page, the message was above the list, which stayed as it was |
| AC34 | Pass | Tests. In Chromium, with the request delayed 1.2 seconds: a double click, Enter and "Cancel" gave one POST, and one DELETE |
| AC35 | Pass | Tests: 20 rounds of each case. The real API: 40 rounds of each, with only the allowed answers and never 500 |
| AC36 | Pass | Tests, in both environments. The real API, without its table, gave four 500 without details, and the reason was in the log |
| AC37 | Pass | Tests. In Chromium, with only the keyboard: adding, editing, deleting and "Cancel" moved the position as the spec says |
| AC38 | Pass | Tests. In Chromium, 600 px high, the message was visible for a product near the end of the page, with 1 and with 20 entries, and also with the product closed |
| AC39 | Pass, without a real screen reader | Tests. In Chromium's accessibility tree, each field has its label and error, each button says its product or entry, and the title of the confirmation has the values and the rule as its description |
| AC40 | Pass | In Chromium at 375 px, with a name of 200 characters without spaces: the form with errors, the confirmation, the table with its buttons, and the error of the total didn't make the page scroll sideways |
| AC41 | Pass, not repeated by the tester | Reported by the backend and frontend agents on the same code: 55 unit and 311 integration tests in the backend, 409 tests in the frontend, and build, lint and format clean |

**Note on AC37:** if Enter is held down on the confirmation's "Delete" (tried for 1.4 seconds), the entry is deleted once. Then the key repeat presses "Add entry" and tries to save the empty form, so the user sees its errors instead of the message. Nothing else is sent. Products already do the same (see the [CVRA-19 report](../CVRA-19/test-report.md)). A normal press doesn't cause it.

| Other checks | Result | Evidence |
|---|---|---|
| Products after moving their code to shared files | Pass | In Chromium: adding, a repeated SKU, editing, deleting, "Cancel", and a deletion blocked by entries |
| `fail:` lines in the log, as in `backend/README.md` | Pass | Repeated serial number: two when adding, one when changing. Missing product when adding: two. Repeated SKU: two and one. Blocked deletion: one |
| The API stopped, and the entry saved again later (step 6 of the human's list) | Pass | In Chromium, the entry was there once |
| An incomplete date that the user then deletes | Pass, as the plan says | In Chromium, the error stays until the next "Save", which works |
| A text that looks like HTML | Pass | In Chromium, `<b>Shelf</b>` was shown as written |
| An entry that breaks the rules, added with SQL | Pass | Tests |
| Reloading the browser with a form open; exchanging two serial numbers at the same instant | Not tested | The second is a known limit in the spec |

Screenshots of the real app, in the project files and not in the repository: `CVRA-20/entry-form-errors.png`, `CVRA-20/entry-added.png` and `CVRA-20/confirm-delete-entry.png`. The tester looked at them, and at four more at 375 px: nothing overlaps or is cut off.

## Not verified
- **A real screen reader.** Only the roles, names, descriptions and status text were checked.
- Windows, by the tester. The human did the checks at the end of the [spec](spec.md) there, and also added, changed and deleted a product. All passed.
- Browsers other than Chromium.
- Production mode by hand. The tests cover its errors.

## Defects
None.
