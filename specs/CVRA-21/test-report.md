# CVRA-21: test report

**Result so far: 12 of 17 criteria pass, 1 passes except for its GitHub part (AC4), and 4 wait for the pull request (AC6 to AC9). No defects found. Windows wasn't tested: AC10 to AC12 passed on Linux, and the human checks them on Windows.**

Checked on 2026-12-28 at commit 63074c6, on Linux, in a copy outside the repository. No tests were added, because none were missing.

"Developer's run" means results at the same commit that the tester didn't repeat. "Development app" means PostgreSQL on 5432, the API in Development on 5080 and `npm start` on 5173, with three products and one entry.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | `products.e2e.ts` passed. It checks the message and the exact cells of the list after each step, and again after reloading. The description is checked in the open product |
| AC2 | Pass | `entries.e2e.ts` passed. It checks the message, the six values and the total after each step, and again after reloading |
| AC3 | Pass | `entries.e2e.ts` passed. It checks the complete reason, that the product is still there after reloading, and that it can be deleted after its entry |
| AC4 | Pass locally. GitHub: pending | With two messages of the app changed on purpose, both entry flows failed with exit code 1. The output said "add, edit and delete an entry › edit the entry". The picture showed the wrong message. The report, opened from a copy in another folder, had the picture and the trace, with the failed step in red |
| AC5 | Pass | Each file passed alone. All six passed with the computer in Spanish and the time zone of Buenos Aires. Three runs in a row: developer's run |
| AC6 | Pending the pull request | To prove it: the check `e2e` appears next to `frontend` and `backend`. In `ci.yml`, the other two jobs didn't change, there is no filter by file and no secret, and the permission is still `contents: read` |
| AC7 | Pending the pull request | To prove it: the log of the check. Locally, each run created an empty `postgres:18` with its data in memory, and ran `dotnet ef database update` before the API started |
| AC8 | Pending the pull request | To prove it: a run that fails, shown as failed without blocking the merge. A run that passes doesn't prove it |
| AC9 | Pending the pull request | To prove it: the measured time of the check. The limit in `ci.yml` is 6 minutes |
| AC10 | Pass on Linux | The `POSTGRES_*` variables had the address and the real password of the development database, `.env` too, and `.env.local` had the address of the development API. After runs that passed and failed, a dump of the database was identical |
| AC11 | Pass on Linux. Windows: the human | The same runs, with the development app running. It still answered with its products, it didn't restart, and the files of its normal build had the same content and dates |
| AC12 | Pass on Linux | See "Runs that end early" |
| AC13 | Pass | `errors.e2e.ts` passed. It really stops the API process, checks each message and what was typed, and then "Try again" and "Save" work |
| AC14 | Pass | `errors.e2e.ts` passed. It checks the complete warning, and that the entry was really added |
| AC15 | Pass | `errors.e2e.ts` passed, for both cases. With the old condition put back in `api.ts`, it failed in the step "load the entries from a wrong address" |
| AC16 | Pass | See "Messages" |
| AC17 | Pass | The commands in "Checks" are the ones in `ci.yml`, and the "Full flows" row is filled in. These documented commands worked: opening the report, and cleaning up on Linux. `npm run e2e` is in "Limits". `npm ci`, `npm run check`, `npm run build` and `npm test` (415 tests) pass. Backend commands: no backend file changed, so they weren't repeated |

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

- **Windows:** file locks, Visual Studio, Ctrl+C and the PowerShell cleanup command weren't tested.
- **`npm run e2e` as one command wasn't run.** The site that has the browser is blocked in this environment, so `npx playwright test` was used, with a Chromium of another build than the one that Playwright 1.66.1 downloads. The pull request proves the complete command.
- **AC4 and AC8 on GitHub need a run that fails.** If no run fails by itself, someone must break a step on purpose, or the human accepts them from the configuration.
- **Not checked in a browser with the API stopped:** saving changes of a product or an entry. The component tests check those messages.
- **The 5 seconds of AC14:** the browser test accepts up to 10. The exact time is checked by the component tests.
