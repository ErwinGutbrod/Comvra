# CVRA-21: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Six end-to-end tests now use Convra as a person does: a real browser, the web app, the API and PostgreSQL, all running together. They run on every pull request to `develop` or `main`, in a third check named `e2e`, and on a developer's computer with one command.

| File in `frontend/e2e/` | What it tests |
|---|---|
| `products.e2e.ts` | Add, edit and delete a product |
| `entries.e2e.ts` | Add, edit and delete an entry, with the product's total |
| `entries.e2e.ts` | A product with an entry can't be deleted. After deleting the entry, it can |
| `errors.e2e.ts` | The API stops: the messages are correct, the form keeps what was typed, and all works when the API starts again |
| `errors.e2e.ts` | The API doesn't answer in 5 seconds while adding an entry without a serial number: the form warns that saving again can add it twice |
| `errors.e2e.ts` | A 404 says that a product was deleted only when it is true |

- The first three check the result again after reloading the page.
- Each run uses its own empty database, API and web app, and removes them at the end. It doesn't use the development data, `.env` or `.env.local`, and the development app can keep running.
- As with the other two checks, a failure is only a warning: it doesn't block the merge.

**One message changed.** The entries of a product said "This product no longer exists." for any 404, also one from a wrong address. Now they say it only when the API answers that the product doesn't exist. For any other 404 they say "The entries could not be loaded.", with "Try again". The rest of Convra works as before.

## Technical details

| Path | What changed |
|---|---|
| `frontend/e2e/globalSetup.ts` | New. Starts the database, builds the API and applies the migrations, once per run |
| `frontend/e2e/test.ts` | New. Starts the API and the web app, empties the tables before each test, and has what the flows share |
| `frontend/e2e/*.e2e.ts` | New. The flows. Each action is a named step |
| `frontend/playwright.config.ts` | New. The settings of the tests |
| `frontend/package.json` | The script `e2e`, and the development package `@playwright/test` 1.66.1 |
| `frontend/src/api.ts` | `getPage` returns `notFound` only for a 404 with the title "Product not found" |
| `frontend/tsconfig.node.json`, `.oxlintrc.json`, `.prettierignore`, root `.gitignore` | Include `e2e/` in the type check, turn off two lint rules there, and ignore `test-results/` |
| `.github/workflows/ci.yml` | The job `e2e`. `frontend` and `backend` didn't change |

The API, the database and `deploy/` didn't change, and there is no migration.

### How a run works

`npm run e2e` downloads Chromium if this version isn't there yet, and starts the tests:

1. It checks Docker and .NET, and removes the container of an earlier run that was cut off.
2. It starts `postgres:18` in the container `convra-e2e`, on a free port of this computer, with a random password and its data only in memory.
3. It builds the API in `frontend/test-results/`, applies the migrations with `dotnet ef database update`, and copies the API to a folder for this run. The files of the normal build aren't touched, because a running API locks them on Windows.
4. It starts the API and Vite's development server on free ports. The API runs as Production, so it doesn't read `.env`. The tests set `API_URL`, which has priority over `.env.local`.
5. It runs one test at a time, without repeating a test that fails.
6. It stops the API and the web app. When the main process ends, also after an error or Ctrl+C, it removes the container.

| Setting | Value |
|---|---|
| Browser | Chromium, with the language `en-US` and the time zone UTC |
| Time limits | 60 seconds per test, and 10 per check, because the app waits 5 for the API. On GitHub, also 4 minutes for all the tests |
| After a failure | A picture and a trace, which is a recording of each step, in `test-results/report/` |

### The check on GitHub

| Item | Value |
|---|---|
| Commands | In `frontend/`: `npm ci`, `npm run e2e` |
| Runs on | `ubuntu-26.04`, with Node 26 and the .NET 10 SDK. Chromium starts without extra system packages |
| Time limit | 6 minutes |
| Report | `e2e-report`, only after a failure, kept for 7 days |
| Permissions | As before: no secrets, and it can only read the repository |

### Rules for later stories

| Story | Rule |
|---|---|
| All | Don't rename the job `e2e`: it is the name of the check. The commands in `ci.yml` and in "Checks" of the root README stay the same |
| All that change a text, a label or a name on a screen | Run `npm run e2e`, and correct the flows that use it. They find elements by their visible texts and names |
| All that add or change a main flow | Add it in `frontend/e2e/`, as `name.e2e.ts`. Import `test` from `./test.ts`, not from Playwright, and put each action in a `test.step`. Leave the rules of each field to the other tests |
| All that write an end-to-end test | Don't depend on another test: the tables are empty at the start. If a test stops the API, start it again in the same test. A test that only passes sometimes is a defect: don't add repetitions |
| All that add a table | Add it to the `TRUNCATE` in `test.ts` |
| All that add a setting that the API requires | Set it in `globalSetup.ts`. The tests run the API as Production, without `.env` |
| All that read a list with `getPage` | Only "Product not found" gives `notFound`. For another title, change `api.ts` |
| Any that changes the .NET or Node version | Change it in the job `e2e` too: `node-version` and the `global.json` step. For .NET, also the error text in `globalSetup.ts` |
| Any that changes the PostgreSQL version | Change the image in `globalSetup.ts` too, and check the folder in `--tmpfs` |
| Any that renames or moves `Convra.Api`, or changes the `POSTGRES_*` settings | Change `globalSetup.ts` and `test.ts`. The clean-up commands in `frontend/README.md` also have the API's name |
| Any that updates `@playwright/test` | The browser changes with it, and the next `npm run e2e` downloads it |
| CVRA-22 | Decide whether the tests use the built app instead of the development server. They use the development server because nothing served the built files with the `/api` rule yet |
| CVRA-25 | The tests apply the migrations with `dotnet ef`, so they don't test the migration Job or bundle |
| CVRA-26 | The tests always use their own database, API and web app. They can't check a deployed environment, and must not be pointed at one: they empty the tables |

To block the merge later, require `e2e` too, next to `frontend` and `backend`; see [CVRA-15](../CVRA-15/docs.md#block-the-merge-later).

## User guide

For developers. Nothing changes for the people who use Convra.

You need Node, the .NET 10 SDK, and Docker running. In `frontend/`, after `npm ci`:

| Task | Command |
|---|---|
| Run all the tests | `npm run e2e` |
| Run one file | `npm run e2e products` |
| Open the report of the last run | `npx playwright show-report test-results/report` |

The first run is slower, because it downloads the browser and the database image.

When the check `e2e` fails on a pull request:

1. Open the details of the check. The log names the test and the step.
2. On the page of the run, download `e2e-report` from "Artifacts", and extract it into a new folder.
3. Run `npx playwright show-report` in `frontend/`, with the path of that folder. The report has the picture and the trace.
4. If a text changed on purpose, correct the flow. If not, correct the app.

| Problem | What to do |
|---|---|
| "Docker is needed." or "The .NET 10 SDK is needed." | Install or start it, and run the tests again |
| On Windows, `npm ci` fails with `EPERM` | A running web app locks its files. Stop it, and run `npm ci` again |
| "The API didn't start." | Read the API's log, below the message |
| The log shows that Docker Hub or a package or browser server didn't answer | The code may be correct. Run the check again from its page on GitHub |
| A run was cut off, for example by closing the window | Run the tests again: it works. To remove what stayed, see [End-to-end tests](../../frontend/README.md#end-to-end-tests) |
| Two runs at once on the same computer fail | It isn't supported. Run one at a time. The development data isn't touched |

## Known limits

- **Windows** was checked by the human on 2026-12-28, and the tests worked as expected. Not tried there: Ctrl+C, a run that is killed, and the PowerShell clean-up command.
- **The report of a failed run on GitHub** was uploaded in a test, but not downloaded and opened. The same report made locally opens correctly.
- **Monthly limit:** a run now uses 6 billed minutes, so the 2,000 free minutes are enough for about 330 runs per month. Measured on the first run of PR #15:

  | Check | Time | Billed minutes |
  |---|---|---|
  | `frontend` | 33 seconds | 1 |
  | `backend` | 2 minutes 11 seconds | 3 |
  | `e2e` | 1 minute 15 seconds | 2 |

  In `e2e`, the database image took about 15 seconds, the build and the migrations 22, and the tests 19. CVRA-15 measured 76 seconds for `backend`, which was 2 billed minutes. This story didn't change that check.
- Only Chromium is tested. A problem that happens only in Firefox or Safari isn't found.
- The tests use the development server. A problem that exists only in the built files isn't found, although `frontend` checks that they build.
- If a run is killed, its API stays running until it is ended by hand or the computer restarts.
- The flows don't save changes of an existing product or entry while the API is stopped. The component tests check those messages.

## Test counts

End-to-end: 6 tests. Frontend: 415 tests. The backend didn't change.

## Publishing map

On 2026-12-28, the pages marked "Read" were read. Publish only after the merge, and link CVRA-21 and PR #15. In Confluence, link to the READMEs on develop in GitHub.

**Edit as HTML, and keep the dates:** CVRA-10, CVRA-12, CVRA-15, CVRA-16, CVRA-20 and the Release notes. Reading them as Markdown drops their dates. Architecture and the Repository guide lose nothing.

No page says that there are no end-to-end tests, or that something is "defined in CVRA-21". That text was only in `docs/workflow.md`, which this story corrects.

| Page | ID | Action |
|---|---|---|
| CVRA-21: End-to-end tests | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary from the final `test-report.md` |
| Architecture | 65942 | Read. Update; see below |
| Repository guide | 557089 | Read. Update; see below |
| CVRA-15: CI pipeline | 1081392 | Read. Update, HTML; see below |
| CVRA-20: Manage stock entries | 1048734 | Read. Update, HTML: the two rules for CVRA-21 are done. Link the new page |
| CVRA-16: Inventory list | 1212418 | Read. Update, HTML; see below |
| CVRA-12: React and Vite frontend | 753665 | Read. Update, HTML; see below |
| CVRA-10: Repository structure and standards | 196777 | Read. Update, HTML: in "Ignore rules", add `frontend/test-results/`, since CVRA-21, to "Node and Vite" |
| Release notes | 229573 | Read. Update, HTML: add CVRA-21 first under "Merged into develop, not yet released" |
| CVRA-18: Edit a product | 1376257 | Read. No change: "the web app says "no longer exists" only for a 404 with the title "Product not found"" wasn't true for the list of entries, and now it is |
| CVRA-11, CVRA-13, CVRA-14, CVRA-17, CVRA-19 | 163893, 753699, 360559, 360620, 1343511 | Read. No change: "Since CVRA-15, these checks run on every pull request" is still true |
| User guide | 131092 | Read. No change: it is for using Convra, and what to do for each message is the same |
| Agent development workflow | 458753 | Read. No change: it only links to the testing standards |
| Development | 163862 | Read. No change: it sends readers to the Repository guide |
| Features, Operations, Convra (space home) | 196754, 458771, 65882 | Not opened: the search shows only their short introductions. Features only gets the new child page |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with "CVRA-20 (PR #14) added managing the entries of a product." | Add CVRA-21 with PR #15 |
| Database, rules | "Backend tests need a runner with Docker and access to Docker Hub" | Also the end-to-end tests |
| Web app | "with its tests next to the code" | Add: and the end-to-end tests in `frontend/e2e/` |
| Rules for endpoints and screens | The two rows for CVRA-21 | Done. Remove them |
| Rules for endpoints and screens | - | Add the rules of this document about tests, tables, settings, versions, names and `getPage`, and those for CVRA-22, CVRA-25 and CVRA-26 |
| Checks on pull requests | "runs two checks on GitHub, `frontend` and `backend`, each with lint and format, build and tests" | Three checks. `e2e` tests the whole app in a browser. Link the new page |
| Checks on pull requests | "Don't rename the jobs `frontend` and `backend`." | Add `e2e` |
| Checks on pull requests | "Change it in `ci.yml` too: `node-version`, or the version in the `global.json` step" | Each is now in two jobs |

**Repository guide (557089):**

| Section | Outdated text | Change |
|---|---|---|
| Where things go | "Web app code and its tests" | Add a row: end-to-end tests, in `frontend/e2e/` |
| Run and check the web app | The table of commands | Add `npm run e2e`, which needs Docker and the .NET 10 SDK |
| After "Run and check the web app" | - | Add "Run the end-to-end tests", with the User guide section of this document |
| Checks on pull requests | "runs two checks on GitHub, `frontend` and `backend`" | Three, with `e2e` |
| Checks on pull requests | "Merge only when both checks pass." | When the three checks pass |
| Checks on pull requests | "The log shows that Docker Hub or a package server didn't answer" | Add the browser's server |
| Checks on pull requests | - | For a failure of `e2e`, link the new section, which says how to open the report |

**CVRA-15: CI pipeline (1081392):** add a "Changed by CVRA-21" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "now runs two checks on GitHub, `frontend` and `backend`. Each one checks lint and format, builds the app and runs its tests." | Since CVRA-21, a third check, `e2e`, tests the whole app in a browser |
| Behavior | "Both checks run when the pull request is opened", and "if one fails, the other still finishes" | All the checks, and the others |
| Technical details | The table of checks, and "Both run on `ubuntu-26.04`." | Add `e2e`, with its commands and 6 minutes. It uses Node 26 and .NET 10 |
| Technical details | "The database tests use the runner's Docker" | Also `e2e` |
| Rules for later stories | "Don't rename the jobs `frontend` and `backend`.", and the row about the .NET or Node version | Add `e2e` |
| Block the merge later | "require the checks `frontend` and `backend`" | Add `e2e` |
| Known limits | "A run took 17 seconds for `frontend` and 76 for `backend`. […] so that is 3 minutes per run, or about 660 runs per month." | **Now wrong.** Since CVRA-21, 6 minutes per run, or about 330 runs per month, with the times of this document |

Its test summary is about CVRA-15 and stays.

**CVRA-16: Inventory list (1212418):** add a "Changed by CVRA-21" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "An error appears when the request fails, the answer isn't valid, or there is no complete answer in 5 seconds." | Add: since CVRA-21, also for the entries after a 404 that isn't "Product not found". Before, they said "This product no longer exists." |

**CVRA-12: React and Vite frontend (753665):**

| Section | Outdated text | Change |
|---|---|---|
| Technical details | "Tests are next to the code they cover. They don't need the API." | Add: since CVRA-21, the end-to-end tests are in `e2e/`, and start their own API. Link the new page |
| Technical details | "Separate TypeScript settings for browser code and for configuration files" | Since CVRA-21, the second one also covers `e2e/` |
| Settings | "The build and the tests don't use it.", about `API_URL` | Add: the end-to-end tests set their own value |

The test counts in the pages of earlier stories are from those stories and stay.
