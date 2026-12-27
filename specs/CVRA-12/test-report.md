# CVRA-12: test report

Run on 2026-12-27 in a fresh clone of the story branch at 3b75681, on Linux with Node 22.24.0, .NET SDK 10.0.116 and Chromium. "Stand-in" means a small server outside the repository that replaces the API.

Result: **AC5 failed**, 14 criteria passed, and AC1 passed on Linux but its Windows part is pending the human.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Linux: pass. Windows: pending the human | In the fresh clone, `npm ci` and `npm start` opened the app at `http://localhost:5173` with no other step, and it showed "Healthy" with the real API |
| AC2 | Pass | The README has every item in the criterion. All its commands were run and work, and the link to the API's README exists |
| AC3 | Pass | The build exited 0. A type error in `src/App.tsx`, then in `apiUrl.ts`, made it exit 2 |
| AC4 | Pass | The commit has only the files in the plan, and the code files match it exactly. No sample content. The browser showed the title "Convra" |
| AC5 | **Fail** | With the real API: "Checking", then "Healthy", and an empty console. With an API that takes 2.6 to 4.5 seconds: "Healthy", then "Unavailable". See Defect 1 |
| AC6 | Pass | In the browser, 503 `Unhealthy`, 200 `Degraded` and 503 `Healthy` showed "Unhealthy". Also automated |
| AC7 | Pass | In the browser, "Unavailable" with the API stopped, a reset connection, HTML, `null`, a numeric `status` and an empty 404. With no response, and with headers but a stalled body, it changed 5.0 seconds after "Checking". An answer after 6 seconds was ignored. Never blank |
| AC8 | Pass | Every state was text in the same `role="status"` element, present from "Checking" on. No screen reader was used |
| AC9 | Pass | Stand-ins on three ports showed which one got `/health`: 5080 by default, `.env.local` over the default, and the environment over both. A trailing slash and CRLF in `.env.local` made no difference |
| AC10 | Pass | An empty value, `localhost:5080` and `ftp://localhost`, each from the environment and from `.env.local`, exited 1 with an error that names `API_URL`. So did an empty environment value over a valid file |
| AC11 | Pass | Built with `API_URL=http://build-check.example`, `dist/` has no match for that address, `localhost:5080` or `API_URL`. The secret search from CVRA-10 found nothing, and found its control. `.env.example` holds only the default |
| AC12 | Pass | With the API stopped, `npm test` ended by itself with 21 tests passed. With one assertion broken, exit code 1 |
| AC13 | Pass | The tests cover every state and URL rule, and `App.test.tsx` is next to `App.tsx`. They don't cover Defect 1 |
| AC14 | Pass | 91.66% of lines, with `src/main.tsx` listed at 0% and no minimum. `git status` stayed clean |
| AC15 | Pass | The check exited 0 and changed nothing. It exited 1 for `debugger;`, an unused variable, a spacing error and CRLF |
| AC16 | Pass | The byte check from CVRA-10 found no problem in the tracked files, and found its control with a BOM and CRLF |

Edge case, port in use: a second start, and a start with port 5173 held by another program, both exited 1 with a visible error. Tested on IPv4 only; this machine has no IPv6.

## Defect 1: a slow API shows "Healthy", then "Unavailable"
To reproduce: run `npm start` with a stand-in on port 5080 that waits 3 seconds before it answers 200 `{"status":"Healthy"}`, and open the page. It showed "Healthy" at 3.1 seconds and changed to "Unavailable" at 5.1, in 3 of 3 runs. It also happened at 2.6, 4 and 4.5 seconds, but not at 2.4 or less.

Cause: in development, `StrictMode` runs the effect in `App.tsx` twice, so the page sends two requests, not the one in the plan. Chromium holds the second until the first is answered, but its 5-second limit is already running. When it expires, its "Unavailable" replaces the correct answer. The production build sends one request and isn't affected.

Fix direction, tried in the clone at 0, 3 and 4.5 seconds and with no answer: cancel the request in the effect's cleanup and ignore its result. Ignoring the first result without cancelling the request isn't enough; the page then goes straight to "Unavailable". The fix needs a test that renders the app in `StrictMode` and checks that the first request is cancelled.

## Observations
- **Console:** when the API is stopped or answers with an error status, the browser itself logs "Failed to load resource". There were no cross-origin or script errors in any state.
- **`.env.local` with the app running:** Vite applies a change without a restart. If the new value is invalid, it prints the `API_URL` error and keeps the previous address.

## Not verified
Windows and PowerShell, Node 24 and 26, browsers other than Chromium, and a real screen reader.
