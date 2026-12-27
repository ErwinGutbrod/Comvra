# CVRA-15: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Every pull request to `develop` or `main` now runs two checks on GitHub, `frontend` and `backend`. Each one checks lint and format, builds the app and runs its tests.

- Both checks run when the pull request is opened and after each push, whatever files changed.
- **A failing check is only a warning.** The pull request shows it as failed, by name, but the merge button still works. GitHub's free plan can't block merges in a private repository.
- The checks are independent: if one fails, the other still finishes.
- Inside a check, the first command that fails stops the rest. After a format error, for example, the tests don't run until it is fixed.
- A new push cancels the run in progress and starts a new one.
- The checks don't run after a merge, and they don't deploy anything.

Convra itself works as before.

## Technical details

| Path | What it is |
|---|---|
| `.github/workflows/ci.yml` | The workflow, with one job for each check |
| `README.md` | The new "Checks" section, with the same commands to run locally |

| Check | Commands, in order | Time limit |
|---|---|---|
| `frontend` | `npm ci`, `npm run check`, `npm run build`, `npm test` | 10 minutes |
| `backend` | `dotnet format backend/Convra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` | 15 minutes |

- Both run on `ubuntu-26.04`. The frontend uses Node 26.
- The backend uses the newest .NET 10 SDK on the runner. The runner also has .NET 11, so the workflow writes a temporary `global.json` that selects .NET 10. The file isn't in the repository.
- The database tests use the runner's Docker to start their temporary PostgreSQL.
- The workflow uses no secrets and can only read the repository.

### Rules for later stories

| Story | Rule |
|---|---|
| All | Don't rename the jobs `frontend` and `backend`. Their names are the names of the checks |
| All | Don't add path filters to the workflow. Once the checks are required, a skipped workflow would block the merge |
| Any that adds or changes a lint, build or test command | Change it in `ci.yml` and in the "Checks" section of the root README, so that both stay the same |
| Any that changes the .NET or Node version | Change it in `ci.yml` too: `node-version`, or the version in the `global.json` step |
| Any that needs a secret or write access, such as a deployment | Use a separate workflow. This one runs the code of the pull request, so keep it without secrets and read-only |

### Block the merge later

This needs a paid GitHub plan or a public repository. In the repository settings, protect `develop` and `main`, and require the checks `frontend` and `backend`. The workflow doesn't change. Then update the README, which says that a failing check doesn't block.

## User guide

For developers. The commands and the folder for each one are in the [Checks section](../../README.md#checks) of the root README. Run them before you push to find problems early.

When a check fails:

1. On the pull request, open the details of the failed check. The step marked as failed is the command that failed, and its log shows the reason.
2. Run the same command locally.
3. Fix the problem and push. The checks run again by themselves.
4. Merge only when both checks pass.

| Problem | What to do |
|---|---|
| `npm run check` fails | In `frontend/`, run `npm run fix`. Fix by hand what it can't |
| `dotnet format` fails | Run `dotnet format backend/Convra.slnx`. Fix by hand what it can't |
| The log shows that Docker Hub or a package server didn't answer | The code may be correct. Run the failed check again from its page on GitHub |
| A run is shown as cancelled | Nothing, if you pushed again: look at the newest run |
| The checks don't start | Solve any merge conflicts first. If there are none, check whether the monthly limit is used up |
| It fails only on GitHub | Compare the .NET or Node version with yours. The checks may use a newer .NET 10 SDK |

## Known limits

- **Monthly limit:** GitHub Free includes about 2,000 minutes per month for private repositories. A run took 17 seconds for `frontend` and 76 for `backend`. GitHub rounds each check up to a full minute, so that is 3 minutes per run, or about 660 runs per month. Without a payment method, the checks stop when the limit is reached, until the next billing cycle. The local commands still work.
- **Not tested:** a pull request to `main`. The first release will show it.
- Two pull requests can pass separately and fail together. The next pull request shows the problem.
- Compiler warnings don't fail the `backend` check. Lint warnings do fail `frontend`.
- Coverage isn't reported on the pull request.

## Publishing map

All 14 pages of the Confluence space "Convra" were read on 2026-12-27. Publish only after the merge, and link CVRA-15 and PR #8. In Confluence, link to the root `README.md` on develop in GitHub.

Reading a page as Markdown leaves out some dates. Keep them when updating the pages for CVRA-12, CVRA-13 and CVRA-14, and the Release notes.

| Page | ID | Action |
|---|---|---|
| CVRA-15: CI pipeline | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md` |
| Repository guide | 557089 | Update. Add the section "Checks on pull requests" after "Run and check the web app", with the User guide section. Add `.github/workflows/` to "Where things go". "Nothing in the repository enforces these rules automatically" is still true, because it is about branch names, commits and pull requests |
| Architecture | 65942 | Update. In "Repository layout", add `.github/workflows/` and name CVRA-15 with PR #8. Add a short "Checks on pull requests" section with the rules for later stories, and link the new page. In "Database", the CVRA-15 row is done: change its story to "Any that changes the checks" and keep the rule |
| CVRA-11: .NET 10 API skeleton | 163893 | Update. In Known limits, replace "Nothing runs these checks on pull requests yet (CVRA-15)" with "Since CVRA-15, these checks run on every pull request", and link the new page |
| CVRA-12: React and Vite frontend | 753665 | Update. The same change. Also, "Not tested: Node 24 and 26" is outdated: CVRA-15 runs the lint, build and tests with Node 26. Node 24 is still not tested |
| CVRA-13: Local PostgreSQL | 753699 | Update. The same change to "Nothing runs these checks on pull requests yet". Mark the CVRA-15 row of the rules as done |
| CVRA-14: Product and inventory data model | 360559 | Update. The same change to "Nothing runs the tests on pull requests yet (CVRA-15)" |
| Release notes | 229573 | Update: add CVRA-15 first under "Merged into develop, not yet released" |
| CVRA-10: Repository structure and standards | 196777 | No change: "this story adds no linter, build or CI check" is about CVRA-10 and is still true |
| Agent development workflow | 458753 | No change: the phases and rules are the same, and the human still merges |
| Development | 163862 | No change: it sends readers to the Repository guide |
| Features | 196754 | No change to its text: it only gets the new child page |
| User guide | 131092 | No change: it is for using Convra |
| Operations | 458771 | No change: nothing is deployed yet |
| Convra (space home) | 65882 | No change: it has only the template text |
