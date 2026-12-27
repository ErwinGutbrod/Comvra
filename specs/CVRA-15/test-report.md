# CVRA-15: test report

**Final result: 7 of 7 criteria pass, with no defects in the workflow. The run for a pull request to `main` is checked only by reading the trigger. One cleanup task is open for the human: delete the temporary branch.**

Checked on 2026-12-27 at commit 63ceabe, by reading the results and logs of the real GitHub runs through its API. The tester started no runs and added no tests.

| Run | Pull request and commit | `frontend` | `backend` | Billed minutes |
|---|---|---|---|---|
| [52161581080](https://github.com/ErwinGutbrod/Convra/actions/runs/52161581080) | Story, [#8](https://github.com/ErwinGutbrod/Convra/pull/8), 63ceabe | Success, 17 s | Success, 76 s | 1 + 2 = 3 |
| [52161631080](https://github.com/ErwinGutbrod/Convra/actions/runs/52161631080) | Temporary, [#9](https://github.com/ErwinGutbrod/Convra/pull/9), 220281f: backend error | Cancelled, 12 s | Cancelled, 24 s | 1 + 1 = 2 |
| [52161656848](https://github.com/ErwinGutbrod/Convra/actions/runs/52161656848) | Temporary, #9, a9815b2: frontend error added | Failure, 19 s | Failure, 34 s | 1 + 1 = 2 |

The billed minutes are calculated: each job's time rounded up to a full minute. GitHub's API reported 0 for all three runs, so they are not confirmed. At 3 minutes per successful run, 2,000 minutes are enough for about 660 runs per month.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass for `develop`; `main` by review only | Both checks ran when #8 and #9 were opened, and again after a new commit in #9. The trigger lists `develop` and `main` and has no file filter |
| AC2 | Pass | The log of #8 shows the four commands passing, with 24 tests, on Node 26.15.0. In #9, `npm test` failed and the check failed |
| AC3 | Pass | The log of #8 shows the three commands passing, with SDK 10.0.405, 0 build warnings and 50 integration tests, which include the database tests (0 failed, 0 skipped). In #9, `dotnet format` failed and the check failed |
| AC4 | Pass | The second push to #9 cancelled both jobs of the first run while they were running. The second run finished |
| AC5 | Pass | The workflow uses no secrets and sets `contents: read`. The logs show the token had only `Contents: read` and `Metadata: read` |
| AC6 | Pass, through the API | In #9, both checks failed by name. `frontend` failed at `npm test` (3 failed, 21 passed), and `backend` at `dotnet format` (`Program.cs(33,1): error WHITESPACE`). `backend` finished 16 seconds after `frontend` failed. GitHub reported #9 as mergeable, with state "unstable" and not "blocked", and `develop` has no required checks |
| AC7 | Pass | The README has the same commands as the workflow, the folder for each, both links (their headings exist) and the warn-only note |

**Local commands (AC7):** the main session reported that it ran every command of the README table on Linux before the implementation, and they passed. The architect ran them too, as the plan records. The tester didn't repeat them. The application code hasn't changed since.

**Edge case, no unit tests yet:** the log says "No test is available" for the unit test project, and the check still passed.

## Not verified
- A pull request to `main`. The next release pull request is the real proof.
- A failure of each other command (`npm ci`, `npm run check`, `npm run build`, `dotnet build`, `dotnet test`). They are separate steps with nothing that ignores errors, so a failure should stop the job in the same way.
- A pull request that changes only documentation. A later commit to #8 that changed only files in `specs/` did run both checks ([52162010358](https://github.com/ErwinGutbrod/Convra/actions/runs/52162010358)).
- How the pull request page looks in the browser. Before merging, the human can check that #8 shows both checks in green and #9 shows them in red.
- The local commands on Windows.

## Defects
None in the workflow or the README.

**Cleanup:** #9 is closed without merging, but its branch `feature/CVRA-15-failing-checks` is still on GitHub. The cloud session isn't allowed to delete branches, so the human deletes it with the "Delete branch" button in #9.
