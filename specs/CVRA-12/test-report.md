# CVRA-12: test report

**Final result: 15 of 16 criteria pass, and there are no open defects. AC1 passes on Linux; its Windows part is pending the human.**

| Run on 2026-12-27 | Commit | Result |
|---|---|---|
| First test | 3b75681 | AC5 failed because of [Defect 1](#defect-1-fixed); the rest passed |
| Retest after the fix | f99c12c | AC5 passed. AC3 to AC8 and AC11 to AC16 were run again and passed |
| Tests added after the PR review | f99c12c plus the new tests | Two tests, for an unfinished body (AC7) and for ignoring the cancelled request. Each fails when the code it protects is broken. The check, the build and all 24 tests passed; the application code didn't change |

Results for AC1, AC2, AC9, AC10 and the port edge case are from the first test; the fix doesn't affect them. Both runs used a fresh clone on Linux with Node 22.24.0, .NET SDK 10.0.116 and Chromium. "Stand-in" means a small server outside the repository that replaces the API.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Linux: pass. Windows: pending the human | In the fresh clone, `npm ci` and `npm start` opened the app at `http://localhost:5173` with no other step, and it showed "Healthy" with the real API |
| AC2 | Pass | The README has every item in the criterion. All its commands were run and work, and the link to the API's README exists |
| AC3 | Pass | The build exited 0. It exited 2 for a type error in `src/App.tsx` and in `src/health.ts`, and in the first test in `apiUrl.ts` |
| AC4 | Pass | Only the files in the plan were added or changed, and the code files match the amended plan exactly, except for the two tests added later. No sample content. The browser showed the title "Convra" |
| AC5 | Pass, after a fix | With the real API: "Checking", then "Healthy", and an empty console. With answers after 3 and 4.5 seconds, 3 runs each, "Healthy" appeared on time and was still there after 7.5 seconds |
| AC6 | Pass | In the browser, 503 `Unhealthy`, also after 3 seconds, and 200 `Degraded` showed "Unhealthy". Also automated |
| AC7 | Pass | In the browser, "Unavailable" with the API stopped, HTML and a numeric `status`. With no response, and with headers but a stalled body, it changed 5.0 seconds after "Checking". An answer after 6 seconds was ignored. Never blank |
| AC8 | Pass | Every state was text in the same `role="status"` element, present from "Checking" on. No screen reader was used |
| AC9 | Pass | Stand-ins on three ports showed which one got `/health`: 5080 by default, `.env.local` over the default, and the environment over both. A trailing slash and CRLF in `.env.local` made no difference |
| AC10 | Pass | An empty value, `localhost:5080` and `ftp://localhost`, each from the environment and from `.env.local`, exited 1 with an error that names `API_URL`. So did an empty environment value over a valid file |
| AC11 | Pass | Built with `API_URL=http://build-check.example`, `dist/` has no match for that address, `localhost:5080` or `API_URL`. The secret search from CVRA-10 found nothing, and found its control. `.env.example` holds only the default |
| AC12 | Pass | With the API stopped, `npm test` ended by itself with 24 tests passed. With one assertion broken, exit code 1 |
| AC13 | Pass | The tests cover every state and URL rule, and Defect 1. `App.test.tsx` is next to `App.tsx` |
| AC14 | Pass | 92.85% of lines, with `src/main.tsx` listed at 0% and no minimum. `git status` stayed clean |
| AC15 | Pass | The check exited 0 and changed nothing. It exited 1 for `debugger;`, a spacing error and CRLF |
| AC16 | Pass | The byte check from CVRA-10 found no problem in the tracked files, and found its control with a BOM and CRLF |

Edge case, port in use: a second start, and a start with port 5173 held by another program, both exited 1 with a visible error. Tested on IPv4 only; this machine has no IPv6.

## Defect 1 (fixed)
**Problem, in the first test:** with a stand-in that answered 200 `{"status":"Healthy"}` after 3 seconds, the page showed "Healthy" at 3.1 seconds and changed to "Unavailable" at 5.1, in 3 of 3 runs. It also happened at 2.6, 4 and 4.5 seconds, but not at 2.4 or less.

**Cause:** in development, `StrictMode` runs the effect in `App.tsx` twice, so the page sent two requests. Chromium held the second until the first was answered, while its 5-second limit was already running. Its "Unavailable" then replaced the correct answer. The production build sends one request and wasn't affected.

**Fix, in f99c12c:** the effect's cleanup cancels the first request and ignores its result.

**Retest:** "Healthy" stayed at 2.6, 3 and 4.5 seconds, and in the production build at 3 and 4.5. The new test "keeps a slow Healthy answer in StrictMode" fails if the cleanup is removed, and if the result is ignored without cancelling the request.

## Observations
- **Console:** when the API is stopped or answers with an error status, the browser itself logs "Failed to load resource". There were no cross-origin or script errors in any state.
- **`.env.local` with the app running:** Vite applies a change without a restart. If the new value is invalid, it prints the `API_URL` error and keeps the previous address.
- **Extra request in development:** with a stalled body, the stand-in sometimes received three requests instead of two (2 of 4 runs). The extra one was closed within milliseconds and the page was correct. The cause wasn't investigated.

## Not verified
Windows and PowerShell, Node 24 and 26, browsers other than Chromium, and a real screen reader.
