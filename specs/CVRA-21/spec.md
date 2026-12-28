# CVRA-21: Add end-to-end tests and error handling checks

## User story
As a developer, I want end-to-end tests of the inventory flows so that changes do not break them.

## Scope / Out of scope
In scope:
- Automated tests that use Convra as a person does: a real browser, the web app, the API and PostgreSQL, all running together.
- A check on GitHub that runs them on every pull request, and one documented way to run them locally.
- A review of what the user sees when the API fails. It found one wrong message, which this story corrects (Q4).
- The "Full flows" row of the Testing table in `docs/workflow.md`, which was left for this story, and the READMEs.

Out of scope:
- Load testing, which the ticket excludes.
- Repeating in the browser every rule that the existing tests check, such as each wrong value of a field.
- Other changes to screens, messages or endpoints. No migration is expected.
- Blocking a merge when a check fails. The GitHub plan doesn't allow it (CVRA-15).
- Container images and the server for the built app (CVRA-22).

**What the user sees now when the API fails.** This comes from reading the code. "No clear answer" means that the API is stopped, gives a 5xx, takes more than 5 seconds, or answers something unexpected.

| Screen | No clear answer | It no longer exists (404) | Rejected (another 4xx) |
|---|---|---|---|
| List of products | "The products could not be loaded.", with "Try again" | Doesn't apply: shown as "could not be loaded" | As no clear answer |
| Entries | "The entries could not be loaded.", with "Try again" | "This product no longer exists." **Any 404 shows it: see below** | As no clear answer |
| Total, after a change in an entry | "The total could not be loaded.", with "Try again" | "This product no longer exists." | As no clear answer |
| Opening "Edit" | "The product (or entry) could not be loaded.", with "Try again" | "This product (or entry) no longer exists." | As no clear answer |
| Saving a product | It may or may not have been saved, and saving again is safe | It no longer exists, so the changes can't be saved | The error in its field, such as a repeated SKU, or "was not saved" |
| Saving an entry | It may or may not have been saved, and whether saving again can add it twice | Which of the two no longer exists, so the values can't be saved | The error in its field, such as a repeated serial number, or "was not saved" |
| Deleting a product or an entry | It may or may not have been deleted, and it can be tried again | It no longer exists | It has entries (products only), or "was not deleted" |

After a failed save, the form keeps what was typed. These messages are clear, except one:

- **The gap:** the entries say "This product no longer exists." for any 404, also when it comes from something other than Convra's API, such as a wrong address in the server in front. The product can still exist, and there is no "Try again". Every other screen checks that the answer is really about the product. The cause is in `getPage`, in `frontend/src/api.ts`.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q4). "The tests" means the new end-to-end tests.

Jira criterion 1, an automated flow for products and entries:
- **AC1** Given an empty database with its tables, when the product flow runs, then it adds a product, edits it and deletes it through the screen. After each step it checks the message and the list, and that the result is the same after reloading the page.
- **AC2** Given a product, when the entry flow runs, then it adds an entry, edits it and deletes it through the screen. After each step it checks the message, the values in the list and the product's total, and that they are the same after reloading the page.
- **AC3** Given a product with an entry, when the flow tries to delete the product, then it checks that the screen refuses and says why. After deleting the entry, it checks that the product can be deleted.
- **AC4** Given a change that breaks one of these steps, when the tests run, then they fail, and the output names the flow and the step. A picture or a recording of the screen at that moment can be opened, also from the page of the run on GitHub. The tester proves it by breaking a step on purpose, without committing it.
- **AC5** Given the same code, when the tests run three times in a row, or one flow runs alone, then the result is the same. It doesn't depend on data from an earlier run, or on the language of the computer.

Jira criterion 2, the flow runs in CI against a clean database:
- **AC6** Given a pull request to `develop` or `main`, when it is opened or gets a push, then the tests run in a new check with its own name (Q1), whatever files changed. The checks `frontend` and `backend` keep their names and commands. The workflow still has no secrets and only reads the repository.
- **AC7** Given that check, when it starts, then it creates a new, empty PostgreSQL 18 database, and applies the migrations with a command before the API starts. The API still doesn't apply them by itself. Nothing in the database is kept for the next run.
- **AC8** Given a flow that fails, when the check ends, then it is shown as failed on the pull request. It is only a warning, as the other two are.
- **AC9** Given the check on this story's pull request, when it ends, then the test report gives its measured time. The new check uses at most 3 billed minutes, and has a time limit so that a blocked run can't use many more. If it needs more than 3, the human decides before merging.

The same tests on a developer's computer:
- **AC10** Given a development database with data, when the tests run, pass or fail, then its data is exactly the same afterwards. The tests use their own temporary database, and ignore `.env`, `frontend/.env.local` and the `POSTGRES_*` variables.
- **AC11** Given the development database, API and web app running, on any ports, when the tests run on Windows or Linux, then they work, and the development app keeps running and isn't used by the tests. This includes an API started from Visual Studio.
- **AC12** Given a run that ended, passed or failed, when it is finished, then its database, API and web app are stopped and removed. If something needed is missing, such as Docker, the run stops with an error that says what.

Jira criterion 3, API failures show a clear message:
- **AC13** Given the web app open and the API then stopped, when the tests load the products, open a product, and try to save and delete, then they check the messages of the table above. The form keeps what was typed. After the API starts again, "Try again" loads the list, and saving works.
- **AC14** Given an API that doesn't answer within 5 seconds, when the tests add an entry without a serial number, then they check the warning that it may or may not have been added and that saving again can add it twice.
- **AC15** Given a 404 that isn't the API's "Product not found", when the entries are loaded, then the screen says "The entries could not be loaded.", with "Try again". When the product was really deleted, it still says "This product no longer exists." (Q4)
- **AC16** Given the table above, when the tester compares it with all the automated tests, then every message in it has at least one test, of any kind. Missing ones are added.

All criteria:
- **AC17** Given the finished story, when a developer reads the README files and `docs/workflow.md`, then they say what the tests need, how to run them on Windows and Linux, and how to see why one failed. The "Checks" section has the same commands as `ci.yml`, and the "Full flows" row gives the tool and the location. The existing test, build and check commands still pass.

## Edge cases
- **Files in use on Windows:** a running API locks the files that a normal build replaces. AC11 needs the plan to avoid it. If that isn't possible, the plan must say so for approval.
- **Two runs at once on the same computer:** not supported. The second one can stop with an error, but must not touch the development data.
- **A run stopped by hand or by closing the window:** something temporary can stay behind. The documentation says how to remove it, and the next run still works.
- **Docker Hub or a package server doesn't answer:** the check fails although the code is correct. It is run again from GitHub, as with the other checks.
- **A test that only passes sometimes:** it is treated as a defect. A run that passes only after repeating a test must say so.
- **The first run on a computer:** it is slower, because it downloads the browser and the database image.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-28.

1. **Is it a new check, or part of an existing one?** Recommended: a new, separate check, next to `frontend` and `backend`.
   - Consequence: the pull request shows at once whether a flow is broken, and the checks run at the same time. **Estimate, not measured:** it adds 2 to 3 billed minutes to the current 3, so a run costs 5 to 6. The 2,000 free minutes are then enough for about 330 to 400 runs per month, instead of about 660.
   - Alternative: add the tests to `backend`, which already has .NET and Docker. It would add about 1 to 2 minutes (also an estimate), because the API is built only once. But the check takes longer, mixes two kinds of failure, and doesn't run the flows if a backend test fails.
2. **Which browsers?** Recommended: only Chromium, the base of Chrome and Edge.
   - Consequence: it is the fastest, and the earlier stories were checked with it. A problem that happens only in Firefox or Safari isn't found.
   - Alternative: also Firefox and WebKit, the base of Safari. It finds those problems, but needs more downloads and about three times the test time, and probably 1 to 3 more billed minutes per run (an estimate). They can be added later.
3. **Do the tests use the development server or the built app?** Recommended: the development server, the one that `npm start` uses.
   - Consequence: it already sends `/api` to the API, so nothing new is needed. A problem that exists only in the built files isn't found, although `frontend` still checks that they build.
   - Alternative: the built app, which is closer to what users will get. It needs a server with the `/api` rule, which CVRA-22 adds, so this story would make a temporary one. It is better to change to it after CVRA-22.
4. **Is the wrong message about a 404 corrected in this story?** Recommended: yes (AC15).
   - Consequence: it is a small change in the web app, and one existing test needs a correction, because its simulated 404 doesn't have the title that the API sends. After it, no screen says that something was deleted without being sure.
   - Alternative: leave it and write it down as a known limit. This story would then change no application code, but a wrong server setting, for example in the Kubernetes stories, could look like deleted products.

**What the human checks before merging:**
1. On the pull request, see the three checks, and the time of the new one.
2. On the Windows PC, with the database, the API in Visual Studio and the web app running, run the documented command. The tests pass, the development app still works, and its products are the same.
3. Open Docker Desktop: the development database is there, and nothing from the tests is left.
