# CVRA-15: plan

## Approach
One workflow file, `.github/workflows/ci.yml`, with two independent jobs: `frontend` and `backend`. Each command of the spec is its own step, so the pull request shows the exact command that failed. The root README lists the same commands. No application code changes.

**Files outside the agents' folders.** Approving this plan lets backend-dev, for this story only, change these two files. frontend-dev has no tasks.

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | Create |
| `README.md` | Add the "Checks" section, and one row to "Repository layout" |

Main decisions:

| Topic | Decision | Reason |
|---|---|---|
| Runner | `ubuntu-26.04` | It is what `ubuntu-latest` means today, but it won't change without a commit. Docker is preinstalled |
| Node | 26, with `actions/setup-node` | The version our frontend README recommends. The runner's default is 24 |
| .NET | The preinstalled .NET 10 SDK, chosen with a temporary `global.json` | The runner also has .NET 11, and .NET uses the newest SDK unless `global.json` says otherwise. `setup-dotnet` alone doesn't fix this, as its README warns. The file exists only during the run and is not committed |
| Action versions | `@v7`, the major version | Fixes arrive without work. They are GitHub's own actions, and the workflow has no secrets and read-only access. A fixed commit id is stricter, but someone must update it |
| Cache | None | `npm ci` took 3 seconds here. A cache adds configuration for little gain |
| Repeated work | Keep the three `dotnet` commands exactly as in the spec | `build` and `test` reuse earlier results, so the repetition costs seconds |
| Time limits | 10 minutes for `frontend`, 15 for `backend` | GitHub's default is 6 hours, which could use much of the monthly limit if a job hangs |

If a step fails, the later steps of that job are skipped. After a format error, for example, the tests don't run until it is fixed. The other job continues.

## API contract and data changes
None. The names `frontend` and `backend` are the contract: they must not change, because they will be the required checks if blocking is added later.

## Backend / deploy tasks
For backend-dev:

1. Create `.github/workflows/ci.yml` with this content:

```yaml
name: CI

on:
  pull_request:
    branches: [develop, main]

permissions:
  contents: read

# A new push to a pull request cancels its previous run.
concurrency:
  group: ci-${{ github.event.pull_request.number }}
  cancel-in-progress: true

# Keep the job names: they are the names of the checks on the pull request.
jobs:
  frontend:
    runs-on: ubuntu-26.04
    timeout-minutes: 10
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version: 26
      - run: npm ci
      - run: npm run check
      - run: npm run build
      - run: npm test

  backend:
    runs-on: ubuntu-26.04
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      # The runner also has newer SDKs, and .NET uses the newest one unless global.json says otherwise.
      - name: Use the .NET 10 SDK
        run: |
          echo '{"sdk":{"version":"10.0.100","rollForward":"latestFeature"}}' > global.json
          dotnet --version
      - run: dotnet format backend/Convra.slnx --verify-no-changes
      - run: dotnet build backend
      - run: dotnet test backend
```

2. In `README.md`, add this row to "Repository layout", before the `.claude/` row:

```markdown
| `.github/workflows/` | Checks that run on every pull request |
```

3. In `README.md`, add this section before "Contributing":

```markdown
## Checks

Every pull request to `develop` or `main` runs two checks on GitHub: `frontend` and `backend`. A failing check is a warning: it doesn't block the merge. Fix it before merging.

To run the same checks locally, use these commands in this order:

| Check | Folder | Commands |
|---|---|---|
| `frontend` | `frontend/` | `npm ci`, `npm run check`, `npm run build`, `npm test` |
| `backend` | Repository root | `dotnet format backend/Convra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |

See the requirements in [frontend/README.md](frontend/README.md#requirements) and [backend/README.md](backend/README.md#requirements). The backend tests need Docker running.
```

4. Run every command of the table once, as the README says.

## Frontend tasks
None.

## Test strategy
No automated tests: the tester checks real runs on GitHub and saves the links in the test report.

**Story pull request.** GitHub takes the workflow from the pull request itself, so the first run happens here, before the file is in `develop`. Open this pull request before the tests, because they need it.

**Temporary pull request** (approved with the spec):
1. Create the branch `feature/CVRA-15-failing-checks` from the story branch.
2. Commit the backend error and open a draft pull request to `develop`, titled "CVRA-15: Show failing checks (do not merge)".
3. While its checks are running, push a second commit with the frontend error. The first run must be cancelled.
4. When the second run ends, save the links. Then close the pull request without merging and delete the branch. Runs stay on GitHub for a limited time, so also copy the results into the test report.

| App | Deliberate error | Step that must fail |
|---|---|---|
| Backend | In `backend/src/Convra.Api/Program.cs`, add two spaces before `app.Run();` | `dotnet format`, the first command. Build and tests are skipped |
| Frontend | In `frontend/src/health.ts`, change `timeoutMs` from 5000 to 4000 | `npm test`, with 3 failed tests. Check and build pass |

| Criterion | Evidence |
|---|---|
| AC1 | Both checks run when the story pull request opens and after a new commit. For `main`, review the trigger; the next release pull request gives the real proof |
| AC2, AC3 | Green runs on the story pull request, with every command in the log and the database tests counted as passed. The log shows .NET 10, not 11. The temporary pull request shows failures |
| AC4 | The first run of the temporary pull request is cancelled |
| AC5 | Review of the workflow file |
| AC6 | Temporary pull request: both checks are red, by name, and each shows its failed command. `frontend` finishes although `backend` failed. The merge box doesn't list the checks as required |
| AC7 | Review of the README; the commands work as written |

### Checked
In a throwaway copy on Linux:
- The backend commands pass with this `global.json` and SDK 10.0.116, including 50 integration tests, in about 30 seconds. The frontend commands pass with Node 26.15.1 in about 6 seconds.
- Both deliberate errors fail exactly the steps in the table.
- `actionlint` 1.7.9 reports only that it doesn't know the label `ubuntu-26.04`. The label is in GitHub's current [runner list](https://github.com/actions/runner-images#available-images), so the tool's list is old.

Not checked: the workflow on GitHub itself, and .NET SDK 10.0.405, the newest .NET 10 version on the runner.

## Risks
- **Monthly limit.** GitHub rounds each job up to a full minute. My estimate, not measured, is 1 minute for `frontend` and 2 to 3 for `backend`: about 500 runs per month within the free amount. The tester records the real times.
- **Slow runner.** Some health tests need an answer in less than 3 seconds. If they fail sometimes on GitHub, stop and report it; don't change the limit silently.
- **Newer SDK on the runner.** It could report format problems that the local one doesn't. The first run shows it.
- **Merge conflicts.** GitHub doesn't run the checks while a pull request has conflicts. They run after the conflicts are solved.
- **Draft pull requests.** GitHub's documentation doesn't say clearly whether the free plan allows them in private repositories. If it doesn't, use a normal pull request with the same title; the human must not merge it.
