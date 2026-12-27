# CVRA-19: test report

**Final result: 20 of 20 criteria pass, without defects against the spec. Holding Enter down has a side effect, described below. The human's four checks on Windows also passed. A real screen reader wasn't tested.**

Checked on 2026-12-27 at commit 6072a62, on Linux, with the real stack: PostgreSQL in Docker, the migration, the API in Development, the Vite development server, and Chromium through Playwright.

"Tests" means the automated tests, which the tester also read against the plan's strategy. They had no gaps, so the tester added none.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | Tests. In Chromium, the confirmation opened above the list with “Cordless drill” in its title, the rule, "Delete" and "Cancel". Nothing was sent |
| AC2 | Pass | Tests. In Chromium, "Add product", "Edit" and the list's "Delete" were hidden |
| AC3 | Pass | Tests, on both sides |
| AC4 | Pass | Tests. In Chromium, the exact reason appeared for a total of 5 (two entries) and a total of 0 (one used-up entry). The entries stayed in the database |
| AC5 | Pass | Tests, with the exact body, in both environments. The real API gave the same 409 |
| AC6 | Pass | Tests. In Chromium, “Work gloves” was deleted. appeared and the list no longer had it, also after reloading the browser |
| AC7 | Pass | Tests. In Chromium, with 41 products, deleting the only one on page 3 showed "Page 2 of 2" with 20 rows and none highlighted. Deleting one on page 2 stayed there. No products left: tests only |
| AC8 | Pass | Tests |
| AC9 | Pass | Tests. In Chromium, with two tabs: the second said “Cordless drill” no longer exists., closed the confirmation and loaded the list without it |
| AC10 | Pass | Tests. The real API gave 404 for 99, 0, -1, 2147483648 and `abc`, with the planned titles |
| AC11 | Pass | Tests. In Chromium, "Cancel" sent nothing and didn't load the list |
| AC12 | Pass | Tests, for each kind of failure. In Chromium, with the API stopped, the message appeared and the product stayed. With the API started, "Delete" in the same confirmation deleted it |
| AC13 | Pass | Tests |
| AC14 | Pass | Tests. In Chromium, "Cancel" after the reason loaded the list again |
| AC15 | Pass | Tests, in both environments |
| AC16 | Pass | Tests. In Chromium, with the request delayed 1.5 seconds: a double click, Enter, another click and "Cancel" gave one DELETE. The button said "Deleting…" and the confirmation stayed open |
| AC17 | Pass | Tests: 20 rounds of two deletions, 20 of a deletion and a change, and a new entry that is committed or undone during the deletion |
| AC18 | Pass | Tests. In Chromium, with only the keyboard: Tab went from "Edit" to "Delete". Enter twice, or held down, on the list's "Delete" left the position on the title and sent nothing. "Cancel" returned to "Delete", an error kept the position on the confirmation's "Delete", and deleting went to "Add product". See the note below |
| AC19 | Pass, without a real screen reader | Tests. In Chromium's accessibility tree, the list's button is `Delete “Folding ruler”`, and the confirmation is `Delete “Folding ruler”?`, with the rule as the description of its title. After confirming, the single status had only "Deleting…" and “Folding ruler” was deleted. |
| AC20 | Pass | Run by the backend and frontend agents on the same code just before this check, and not repeated by the tester: 246 frontend tests and 200 backend tests (17 unit, 183 integration) passed. `npm run check`, `npm run build` and `dotnet format` were clean |

**Note on AC18:** if Enter is held down on the confirmation's "Delete" (tried for 1.5 seconds), the product is deleted once. Then the key repeat presses "Add product", which has the keyboard position, and tries to save the empty form. The user sees "Enter a SKU." and "Enter a name." instead of the message that the product was deleted. Nothing else is sent. Adding and editing already do the same, so this isn't new, and the spec doesn't cover it. A normal press doesn't cause it.

| Edge case | Result | Evidence |
|---|---|---|
| The list shows 0, but someone has added an entry | Pass | In Chromium, with an entry added by SQL: the reason, and the new total after "Cancel" |
| Reloading with the confirmation open | Pass | In Chromium, it closed and nothing was sent |
| No clear answer, and the first request did delete it | Pass | Tests |
| Deleted, but the list fails to load | Pass | Tests |
| The same SKU again | Pass | Tests |
| A name that looks like HTML | Pass | Tests |
| A 200-character name, 375 px wide | Pass | In Chromium, the confirmation and the final message didn't scroll sideways |
| The product changed after the list was loaded | Not tested | From the code, the name in the list is used, as the spec says |
| No clear answer, then "Cancel", and a late deletion | Not tested | Accepted in the spec. A test covers the late deletion in the API |
| Someone else has the product open or is editing it | Pass | Existing tests of CVRA-16 and CVRA-18 |

Screenshots of the real app, in the project files and not in the repository: `CVRA-19/confirm-delete.png` and `CVRA-19/has-entries.png`. The tester looked at both, and at two more at 375 px: nothing overlaps or is cut off.

## Not verified
- **A real screen reader.** Only the roles, names, descriptions and status text were checked. When the last product is deleted, listen if "There are no products yet." cuts off the message before it.
- Windows and Visual Studio by the cloud session. The human did the four checks at the end of the [spec](spec.md) on their Windows PC on 2026-12-27, and reported that all of them passed.
- Browsers other than Chromium.
- Production mode by hand. The tests cover its errors.

## Defects
None.
