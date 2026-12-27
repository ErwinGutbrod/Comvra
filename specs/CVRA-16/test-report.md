# CVRA-16: test report

**Final result: 20 of 20 criteria pass. One minor observation, which doesn't block the merge. Windows and a real screen reader still need a check by the human.**

Checked on 2026-12-27 at commit 9b067cd, on Linux, with the real stack: PostgreSQL in Docker, the migration, the API in Development, the Vite development server, and Chromium through Playwright.

"Tests" means the automated tests, which the tester also read against the plan's strategy. The tester added one, for an edge case without a test: all the products are deleted while the user pages.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | Tests. In Chromium, the example product shows DEMO-1, its name and 141 (100 + 40 + 1) |
| AC2 | Pass | Tests. In Chromium, a product without entries and one with a single entry of 0 both show 0 |
| AC3 | Pass | Tests. Two entries of 2,000,000,000 show 4,000,000,000 in Chromium |
| AC4 | Pass | Tests, including the order by SKU and a database with the C locale. Chromium shows Apple, banana, cherry |
| AC5 | Pass | Tests. In Chromium, 45 products in 3 pages gave 45 different names, with the buttons disabled at both ends. No controls with 12 products; exactly 20 is covered by a test |
| AC6 | Pass | Tests, for both endpoints and environments. Through the web app's address: page 9 gave 200 without items and the total 12; `page=0`, `page=abc` and `pageSize=101` gave 400; an unknown product gave 404 |
| AC7 | Pass | Tests. In Chromium, the description and the six fields appear under the row, with "-" for empty ones |
| AC8 | Pass | Tests. In Chromium, selecting another product, the same one, or another page closed the open one |
| AC9 | Pass | Tests. In Chromium, 45 entries in 3 pages, each once: soonest first, and the 9 without a date last |
| AC10 | Pass | Tests. December 31 and 2 decimals in Chromium in all four: en-US in Los Angeles (12/31/2026, 1,234.50), es-AR in Buenos Aires (31/12/2026, 1.234,50), de-DE in Kiritimati and en-GB in Tokyo |
| AC11 | Pass | Tests. The example thermometer shows "This product has no entries." |
| AC12 | Pass | Tests. A migrated database without products shows "There are no products yet." and no table |
| AC13 | Pass | Tests. Both loading messages were seen in Chromium with slowed answers |
| AC14 | Pass | Tests, for each kind of failure. In Chromium, with the API stopped, the database stopped, and the database paused (error after about 5 seconds), the error appeared and one "Try again" recovered. With the API stopped and the list open, only the entries failed |
| AC15 | Pass | Tests, in both environments. Without tables, the real answer had only `type`, `title`, `status` and `traceId`, and the log had `42P01: relation "products" does not exist` |
| AC16 | Pass | Tests. With the first answer delayed 1.5 seconds in Chromium, only the second product's entries were shown, and page 3 stayed after skipping page 2 |
| AC17 | Pass, without a real screen reader | Tests. In Chromium, products, paging and "Try again" worked with Tab, Enter and Space, with a visible 2 px outline. The accessibility tree has the headers, the expanded state and the status, which received the loading and error messages |
| AC18 | Pass | Tests. No "API status" text in Chromium, and `/api/health` gave the same "Healthy" answer as before |
| AC19 | Pass on Linux | The command, copied from the README by a script, printed `INSERT 0 3` and then `INSERT 0 0`. The list showed both products. PowerShell: see below |
| AC20 | Pass | Every command in the root README's table passed: 61 frontend tests and 79 backend tests, 0 failed, 0 skipped, 0 build warnings. With the added test, `npm run check` passes and there are 62 frontend tests |

| Edge case | Result | Evidence |
|---|---|---|
| Migrations not applied | Pass | The page showed the error while `/api/health` said "Healthy" |
| The page no longer exists | Pass | In Chromium, it went to the only page left. The added test covers no products left |
| The selected product was deleted | Pass | "This product no longer exists.", and the list stayed |
| Long texts and HTML | Pass | A 320-character name, a 125-character SKU and a 300-character location wrapped, and the total stayed visible. HTML was shown as text and didn't run |
| Window 375 px wide | Pass | The page didn't overflow. The entries scrolled sideways, also with the arrow keys |
| Expired entries | Pass | An entry from 2020 was shown and counted |

Screenshots of the real app, in the project files and not in the repository: `CVRA-16/list-with-open-product.png` and `CVRA-16/error.png`.

## Not verified
- **Windows**, including the example data command in PowerShell. It isn't installed here. The architect ran the command in PowerShell 7 on Linux, but nobody has run it in Windows PowerShell 5.1.
- **A real screen reader.** Only the roles, states and status text were checked.
- Browsers other than Chromium.
- Production mode by hand. The tests cover its errors.

The human does the three checks at the end of the [spec](spec.md) on Windows.

## Defects
No blocking defects.

**Minor, observation:** after the database restarts while the API keeps running, the first load can show the error although the database is ready. To reproduce: open the list, run `docker compose restart database`, wait until it is healthy, and reload. One "Try again" recovers. Resolved in the documentation: `backend/README.md` now says to press "Try again".

**Minor, found in the review and fixed:** the focus outline of the buttons in the entries section was partly cut off. It is now drawn inside the button; checked in Chromium.

**Found by the human on Windows, and fixed:** opening the thermometer made Visual Studio pause on an exception. After Continue, the page was correct. The exception's text wasn't recorded, so the cause is the most likely one, not a confirmed one: in development, React's StrictMode requests each list twice and cancels the first request. The API then stopped its query with a cancellation exception, on which Visual Studio can pause. On Linux, the API log showed these cancellations in the same steps.

The queries no longer stop when the browser cancels. The same steps now log no cancellation or exception. Two new test cases fail with the old code and pass with the new one, and all 81 backend tests pass.

## Windows check by the human
On 2026-12-27, the human reported that the thermometer shows "This product has no entries." and that "Try again" works. Visual Studio with the fix hasn't been checked.
