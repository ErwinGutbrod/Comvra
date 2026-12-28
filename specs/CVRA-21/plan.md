# CVRA-21: plan

## What you approve

1. **A new development package:** `@playwright/test` 1.66.1, in `frontend/`. It isn't part of the app. It adds about 20 MB to `npm ci`, and about 0.1 seconds in my measurement. The browser is a separate download, only for these tests.
2. **The tests are in `frontend/e2e/`**, not in a new root folder. One command runs them on Windows and Linux, from `frontend/`: `npm run e2e`.
3. **A third check on GitHub, named `e2e`.** I estimate 2 to 3 billed minutes per run. If a run fails, its report is kept for 7 days.
4. **One change to the app:** the condition of the wrong 404 message, in `frontend/src/api.ts` (AC15).
5. **An exception to the agent limits:** `frontend-dev` also changes four files outside `frontend/`: `.github/workflows/ci.yml`, `.gitignore`, `README.md` and `docs/workflow.md`. `backend-dev` has no work.

No acceptance criterion changes. The API, the database and `deploy/` don't change.

**Not proven yet:** I tried the design on Linux with a prototype. The behavior on Windows and the time on GitHub are checked later, on your PC and on the pull request.

## Approach

`npm run e2e` does this:

1. Downloads the browser, if this version isn't there yet.
2. Checks that Docker answers, and removes the container of an earlier run that was cut off.
3. Starts an empty `postgres:18` in a container named `convra-e2e`. Its port is free, only for this computer, and its data is only in memory.
4. Builds the API into `frontend/test-results/`, and applies the migrations with `dotnet ef database update`.
5. Starts the API and the web app on free ports, and runs the flows in Chromium.
6. Stops everything and removes the container.

| Choice | Reason |
|---|---|
| In `frontend/`, not a root folder with its own package | It needs Vite and the app's packages anyway. There is one installation, and `npm run check` and `npm run build` also check the tests |
| Files named `*.e2e.ts` | Vitest looks for `*.test.*` and `*.spec.*`, so `npm test` ignores them without a new setting |
| The API is built in its own folder, and runs from a copy made for each run | An API running in Visual Studio locks its own files, and these aren't touched. If an API of an earlier run is still alive, it only locks its old copy |
| The API runs as Production | It reads `.env` only in Development, so it can't use it. The five `POSTGRES_*` values are also set explicitly |
| The API is started with `dotnet Convra.Api.dll`, not `dotnet run` | It is one process, so stopping it on Windows leaves no child behind |
| The web app runs inside the test process, with `vite.config.ts` and `API_URL` set | There is no extra process. The environment has priority over `frontend/.env.local`. The port and the cache folder are its own, so 5173 isn't used |
| One test at a time, and no automatic repetition | One test stops the API. A test that only passes sometimes fails visibly |
| All the temporary files are in `frontend/test-results/` | Vite ignores a folder with this name, so writing there doesn't reload the development app |

**A run that is cut off:** with Ctrl+C, everything is removed. If the process is killed, the container and the API can stay. The next run removes the container and works. The API process stays until it is ended by hand or the computer restarts. The README says how to remove both.

## API contract and data changes

None. No endpoint, answer, table or migration changes.

## Backend / deploy tasks

None.

## Frontend tasks

All are for `frontend-dev`, in this order.

### 1. The 404 message

In `getPage`, replace `reply?.status === 404` with `getMissing(reply) === 'productNotFound'`. Any other 404 then becomes `error`, which already shows "The entries could not be loaded." with "Try again".

| Test file | Change |
|---|---|
| `src/App.test.tsx` | The case "was deleted" answers with the title "Product not found". This is the only existing test that fails with the fix. New case: another 404 shows the error and "Try again", which then loads the entries |
| `src/api.test.ts` | "returns notFound for 404" says "only for 404 with the title". New cases give `error`: 404 with "Not Found", with "Entry not found", with HTML, and without a body |

### 2. The tests and their environment

| File in `frontend/` | Content |
|---|---|
| `package.json`, `package-lock.json` | The package, with its exact version, and `"e2e": "playwright install --only-shell chromium && playwright test"` |
| `playwright.config.ts` | Folder `e2e`, files `*.e2e.ts`, 1 worker, 0 retries, `locale: 'en-US'`, `timezoneId: 'UTC'`. A picture and a trace, which is a recording of each step, only for a failure. Reporters `list` and `html`, which never opens by itself. On CI: `forbidOnly`, and a limit of 4 minutes, so that a blocked test still leaves a report |
| `e2e/globalSetup.ts` | Steps 2 to 4 above, and removing the container at the end, also after an error |
| `e2e/test.ts` | The `test` that the flows import. It starts and stops the API and the web app, gives the API to the test that stops it, and empties the tables before each test with `psql` in the container |
| `e2e/*.e2e.ts` | The flows, below. Each action is a `test.step` with a name, so a failure names the flow and the step |
| `tsconfig.node.json` | Also includes `e2e` |
| `.oxlintrc.json` | For `e2e/` only, turns off `react/rules-of-hooks` and `no-empty-pattern`. They misread Playwright's `use` and `{}` |
| `.prettierignore` | `test-results/` |

Details that the experiments settled:

- **Build:** set the environment variable `ArtifactsPath` to the build folder, for `dotnet build backend/src/Convra.Api` and for `dotnet ef database update --no-build`. `dotnet ef` has no option for it. It moves `bin` and also `obj`, so it doesn't conflict with the normal build.
- **Migrations tool:** run `dotnet tool restore` first. A new clone and the check on GitHub don't have `dotnet ef` yet.
- **Leftover build processes:** set `MSBUILDDISABLENODEREUSE=1` and `UseSharedCompilation=false`.
- **Environment:** `ASPNETCORE_ENVIRONMENT=Production` and the `POSTGRES_*` values are for `dotnet ef` too, not only for the API.
- **Database:** wait for `pg_isready -h 127.0.0.1`, as in `compose.yaml`. Without `-h`, the temporary server of the first start answers too early.
- **Web app:** `hmr: false` and `watch: null`, so that editing a file doesn't reload the page in a test.
- **Errors:** if Docker or .NET is missing, say which one, and what to do. If the API doesn't start, show its log.

### 3. The flows

| File | Test | Criteria |
|---|---|---|
| `products.e2e.ts` | Add, edit and delete a product, with a reload after each step | AC1 |
| `entries.e2e.ts` | Add, edit and delete an entry, with the total, and a reload after each step | AC2 |
| | A product with an entry can't be deleted, and then it can | AC3 |
| `errors.e2e.ts` | The API is stopped, and starts again | AC13 |
| | The API doesn't answer in 5 seconds | AC14 |
| | A 404 that isn't "Product not found", and a product that was really deleted | AC15 |

- **AC13 really stops the API process.** Open a product with an entry, stop the API, and then check, in this order: deleting the entry, the total and the entries after "Cancel", opening "Edit", adding an entry with a serial number, deleting the product, the list after "Cancel", and adding a product. Start the API on the same port. "Try again" loads the list, and "Save" works with what was typed.
- **AC14:** the test lets the request reach the API and never gives the answer to the page. The entry is really added, so the test also checks that it appears in the list next to the warning.
- **AC15:** the test sends the request for the entries to a wrong address of the real API, whose 404 has the title "Not Found".
- Find elements by their role and name, or by the ids that [CVRA-20](../CVRA-20/docs.md) gives for entries.

### 4. The check on GitHub

A third job in `ci.yml`, after `backend`. The other two don't change.

| Item | Value |
|---|---|
| Name, runner, limit | `e2e`, `ubuntu-26.04`, `timeout-minutes: 6` |
| Steps | Checkout and Node 26, as in `frontend`. The .NET 10 SDK, as in `backend`. `npm ci` and `npm run e2e`, in `frontend/`. Then the report |
| Report | `actions/upload-artifact@v7`, only `if: failure()`, with `frontend/test-results/report/`, `retention-days: 7` |
| Permissions | Still only `contents: read`, and no secrets. Uploading a report needs no other permission |
| Cache | None, as in the other jobs. It would save only a few seconds |
| System packages for Chromium | Not installed. The runner already has Chrome, which needs the same ones. If Chromium doesn't start, add `npx playwright install-deps chromium` |

**Estimated time:** 1.5 to 2.5 minutes, so 2 or 3 billed minutes. The parts are: preparation 20 s, browser and database image 25 s, build and migrations 45 s, tests 30 s. The test report gives the real time (AC9).

### 5. Documentation

| File | Change |
|---|---|
| `frontend/README.md` | A section "End-to-end tests": what they need (Node, .NET 10, Docker), `npm run e2e`, one file with `npm run e2e products`, how to open the report with `npx playwright show-report test-results/report`, the report from GitHub, how to clean up after a run that was cut off, and that two runs at once aren't supported |
| `README.md` | "Checks": three checks, and the row `e2e`, `frontend/`, `npm ci`, `npm run e2e` |
| `docs/workflow.md` | "Full flows" row: Playwright, `frontend/e2e/`, as `name.e2e.ts` |
| `.gitignore` | `/frontend/test-results/`. oxlint also uses it |

## Test strategy

**Messages and their tests (AC16).** I compared the spec's table with the existing tests. Only one is missing: the entries after another 404, which task 1 adds.

| Screen | No clear answer | No longer exists | Rejected |
|---|---|---|---|
| Products | `App`: "shows an error for…, and tries again" | The same test, "status 404" | `api`: `getPage`, "status 400" |
| Entries | `App`: "keeps the product list usable when only the entries fail" | `App`: "was deleted", corrected. **New: another 404** | `api`: `getPage`, "status 400" |
| Total | `Entries.flow`: "keeps the message when the total fails, and tries again" | `Entries.flow`: "says that the product no longer exists" | `api`: `getProduct`, "404 with another title" |
| Opening "Edit" | `EditProduct`, `EditEntry`: "shows an error for…" | `EditProduct`: "says that the product no longer exists". `EditEntry`: "says what is missing for…" | `EditProduct`, `EditEntry`: "404 with another title" |
| Saving a product | `ProductForm`: "says that the result is unknown for…", for adding and for editing | `ProductForm`: "keeps what was typed when the product no longer exists" | `ProductForm`: "shows a duplicate in the SKU field…", "says that nothing was saved…", "says that the changes were not saved for…" |
| Saving an entry | `EntryForm`: "warns that saving again can add it twice for…", "explains a repeated serial number after an unknown result…", "can save again after…" | `EntryForm`: "keeps what was typed when… no longer exists" | `EntryForm`: "shows a repeated serial number…", "says that nothing was saved for…", "says that the changes were not saved for another rejection" |
| Deleting | `DeleteProduct`, `DeleteEntry`: "shows an error for…" | `App`, `Entries.flow`: "says that the … no longer exists" | `DeleteProduct`, `DeleteEntry`: "shows an error for…" |

**The tester also checks:**

- Three runs in a row, and each file alone (AC5). A run with the computer in another language.
- A step broken on purpose, not committed: the output, the picture and the report (AC4).
- With development data, API and web app running, and with wrong values in `.env.local` and `POSTGRES_*`: a dump of the data is the same before and after, and the files of the normal build don't change (AC10, AC11).
- Without Docker, without .NET, with Ctrl+C, and after a killed run: the message, what stays, and that the next run works (AC12).
- The existing commands of "Checks" still pass (AC17).

In the cloud session, the site that has the browser is blocked. The tester runs `npx playwright test` with `PLAYWRIGHT_BROWSERS_PATH` set to a temporary folder, with a link from the expected version to the installed Chromium. The configuration needs nothing special for this.

**The human checks on Windows**, with the API open in Visual Studio, as in the spec.

## Risks

| Risk | What reduces it |
|---|---|
| **Windows isn't tested yet:** file locks, stopping the API, Ctrl+C | The design has no scripts or process trees, and doesn't write in the normal build folders. The check on your PC is before the merge |
| The check needs more than 3 billed minutes | The pull request shows it before the merge. You decide, as AC9 says |
| Docker Hub, nuget.org, npm or the browser's site doesn't answer | The check fails with correct code. Run it again |
| A change of names or texts on a screen breaks a flow | This is intended. The step says where |
| The tests use Vite, not the built files | Approved in Q3. Review it after CVRA-22 |

**What I tried**, in a copy outside the repository, with four short versions of the flows:

- They passed three times in a row, in about 20 seconds per run with everything downloaded.
- A development database, API and web app were running on 5432, 5080 and 5173. Their data and build files stayed identical.
- The wrong 404 message appeared with the real API, and the fix corrected it in the browser. With the correction in `App.test.tsx`, all 410 existing tests pass.
- Ctrl+C, a killed run, and missing Docker, .NET or browser behave as described above. The prototype used one fixed folder for the copy of the API: the copy for each run is a later improvement, for Windows, that I didn't try.
- Playwright's documentation and its package both list Ubuntu 26.04.
