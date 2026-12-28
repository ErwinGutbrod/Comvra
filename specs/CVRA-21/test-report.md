# CVRA-21: test report

**Result: all 17 criteria pass, and no defects were found. AC10 to AC12 were tested in detail on Linux, and the human's check on Windows passed on 2026-12-28.**

Checked on 2026-12-28 at commit 63074c6, on Linux, in a copy outside the repository. No tests were added, because none were missing. The checks on GitHub were read on the same day, on [PR #15](https://github.com/ErwinGutbrod/Convra/pull/15).

"Developer's run" means results at the same commit that the tester didn't repeat. "Development app" means PostgreSQL on 5432, the API in Development on 5080 and `npm start` on 5173, with three products and one entry.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | `products.e2e.ts` passed. It checks the message and the exact cells of the list after each step, and again after reloading. The description is checked in the open product |
| AC2 | Pass | `entries.e2e.ts` passed. It checks the message, the six values and the total after each step, and again after reloading |
| AC3 | Pass | `entries.e2e.ts` passed. It checks the complete reason, that the product is still there after reloading, and that it can be deleted after its entry |
| AC4 | Pass | With two messages of the app changed on purpose, both entry flows failed with exit code 1. The output said "add, edit and delete an entry › edit the entry". The picture showed the wrong message. The report, opened from a copy in another folder, had the picture and the trace, with the failed step in red. On GitHub, see "The run that failed" |
| AC5 | Pass | Each file passed alone. All six passed with the computer in Spanish and the time zone of Buenos Aires. Three runs in a row: developer's run |
| AC6 | Pass | On PR #15, `e2e` ran next to `frontend` and `backend`, when it was opened and after a push. The other two jobs didn't change. There is no filter by file and no secret, and the permission is still `contents: read` |
| AC7 | Pass | The log of the first run shows the new `postgres:18`, then the build and the migrations, then 6 tests passed. The database is only in memory |
| AC8 | Pass | See "The run that failed". GitHub showed `e2e` as failed, and still reported the pull request as mergeable, with state "unstable" and not "blocked" |
| AC9 | Pass | See "Time on GitHub": 2 billed minutes, with a limit of 6 minutes for the job |
| AC10 | Pass on Linux | The `POSTGRES_*` variables had the address and the real password of the development database, `.env` too, and `.env.local` had the address of the development API. After runs that passed and failed, a dump of the database was identical |
| AC11 | Pass. Windows: the human's check | The same runs, with the development app running. It still answered with its products, it didn't restart, and the files of its normal build had the same content and dates |
| AC12 | Pass on Linux | See "Runs that end early" |
| AC13 | Pass | `errors.e2e.ts` passed. It really stops the API process, checks each message and what was typed, and then "Try again" and "Save" work |
| AC14 | Pass | `errors.e2e.ts` passed. It checks the complete warning, and that the entry was really added |
| AC15 | Pass | `errors.e2e.ts` passed, for both cases. With the old condition put back in `api.ts`, it failed in the step "load the entries from a wrong address" |
| AC16 | Pass | See "Messages" |
| AC17 | Pass | The commands in "Checks" are the ones in `ci.yml`, and the "Full flows" row is filled in. These documented commands worked: opening the report, and cleaning up on Linux. `npm run e2e` is in "Limits". `npm ci`, `npm run check`, `npm run build` and `npm test` (415 tests) pass. Backend commands: no backend file changed, so they weren't repeated |

## Time on GitHub (AC9)

First run of PR #15, at commit e482934. All the checks passed.

| Check | Time | Billed minutes |
|---|---|---|
| `frontend` | 33 s | 1 |
| `backend` | 2 min 11 s | 3 |
| `e2e` | 1 min 15 s | 2 |

In `e2e`, the database image took about 15 seconds, the build and the migrations 22, and the tests 19.

## The run that failed (AC4 and AC8)

The spec asks for a step broken without committing it, and that was done locally. GitHub can only run what is pushed, so commit 96373d6 broke one expected message on purpose, and the next commit restored it. In [that run](https://github.com/ErwinGutbrod/Convra/actions/runs/52221941874):

- `e2e` failed in 1 min 37 s. The log named "add, edit and delete a product › edit the product", with the expected message and the line. The other 5 tests passed.
- The report `e2e-report` was uploaded, with 28 files, and is kept until 2027-01-04. It wasn't opened, because this environment can't reach the site that stores it. The report made locally was opened.

## Runs that end early (AC12)

| Case | Result |
|---|---|
| Passed or failed | No container, API or web app of the tests stayed |
| Docker not installed, or stopped | "Docker is needed. Install it, start it and run the tests again.", with the reason |
| .NET not installed | "The .NET 10 SDK is needed. Install it and run the tests again." |
| Ctrl+C, during the build and during a test | Everything was removed in about 2 seconds |
| Run killed | The database and the API stayed, as the README says. The next run removed the database and passed. The README commands removed the rest |
| Two runs at once, which isn't supported | Both failed with an error. The development data didn't change |

## Messages (AC16)

The tester changed the 30 texts of the spec's table that are in the web app, one at a time, and ran `npm test` each time. **At least one test failed for every text**, and they include the ones in the plan's table. The two texts about a repeated SKU and serial number come from the API: its integration tests check them, and the form tests check that they are shown.

## Limits

- **Windows:** the human followed the steps of the spec and reported that the tests work as expected. `npm ci` first failed with `EPERM`, because running programs locked its files, and worked after closing them. Ctrl+C, a killed run and the PowerShell cleanup command weren't reported.
- **`npm run e2e` as one command** was proven only on GitHub. The site that has the browser is blocked in the environment of the tester, so locally `npx playwright test` was used, with another build of Chromium.
- **The report downloaded from GitHub** was not opened.
- **Not checked in a browser with the API stopped:** saving changes of a product or an entry. The component tests check those messages.
- **The 5 seconds of AC14:** the browser test accepts up to 10. The exact time is checked by the component tests.
