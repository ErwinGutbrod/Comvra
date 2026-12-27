# CVRA-12: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Convra now has a web app that runs locally. It has one page, which shows whether the API is working. It has no inventory screens, navigation or visual design yet.

- One command starts it at `http://localhost:5173`, after a one-time package install. It needs no `.env` file or secret.
- The page checks the API once, when it loads. Reload it to check again.
- The status is shown as text and marked up so that screen readers announce changes.
- If port 5173 is in use, the app stops with an error instead of moving to another port.

| Page shows | Meaning |
|---|---|
| Checking | Waiting for the answer, for up to 5 seconds |
| Healthy | The API answered with a success code and `{"status":"Healthy"}` |
| Unhealthy | The API gave a valid health answer with any other status, such as 503 `Unhealthy` or 200 `Degraded` |
| Unavailable | No complete answer within 5 seconds, the request failed, or the answer wasn't a valid health answer. The usual cause is that the API is stopped |

A valid health answer is a JSON object whose `status` is text.

## Technical details

| Path in `frontend/` | What it is |
|---|---|
| `src/App.tsx` | The page |
| `src/health.ts` | Calls `/api/health`, applies the 5-second limit and decides the status |
| `src/main.tsx`, `index.html` | Entry point and HTML page |
| `apiUrl.ts` | Reads and validates `API_URL` |
| `vite.config.ts` | Development server: port and `/api` rule |
| `vitest.config.ts` | Tests and coverage. Separate, so that tests don't read `API_URL` |
| `.oxlintrc.json`, `.prettierignore` | Lint rules, and folders the formatter skips |
| `tsconfig.app.json`, `tsconfig.node.json` | Separate TypeScript settings for browser code and for configuration files |

The app uses React, Vite and TypeScript. Vitest and React Testing Library run the tests, Oxlint checks the code, and Prettier formats it with the quote and line-length rules in `.editorconfig`. Package versions are fixed in `package.json` and `package-lock.json`.

Tests are next to the code they cover. They don't need the API. The testing standards are in the Testing section of `docs/workflow.md`.

In development, React's `StrictMode` makes the page send the health request twice and cancel the first. This is expected, and the production build sends one request.

### The `/api` rule

The browser never calls the API directly. It calls `/api/...` on the web app's own address, and the server there removes `/api` and forwards the rest to the API:

`/api/health` on the web app -> `/health` on the API

Because the browser sees a single address, the API needs no CORS settings. The built files contain no API address, so the same build can work in every environment.

Locally, Vite's development server applies the rule. `npm run build` produces only static files, so whatever serves them must apply it too. Without it, the page shows "Unavailable". These stories must keep the rule:

| Story | Where the rule applies |
|---|---|
| CVRA-22 | The web server in the frontend container, with the API address set when the container starts |
| CVRA-23 | The Kubernetes Ingress |
| CVRA-26 | CloudFront |

Removing the prefix must happen only once on the way to the API. API endpoints are defined without `/api`.

### Settings

| Variable | Default | Purpose |
|---|---|---|
| `API_URL` | `http://localhost:5080` | Where the development server forwards `/api` requests |

- The environment has priority over `frontend/.env.local`, which has priority over the default.
- An empty value, or one that isn't a valid `http://` or `https://` address, stops the start command with an error that names `API_URL`.
- The build and the tests don't use it.
- Never put secrets in variables that start with `VITE_`: Vite can copy them into the public JavaScript.

## User guide

For developers. Commands run from the `frontend/` folder.

**Requirements:** Node 22.22.2 or later in 22, 24.15 or later in 24, or 26 or later. For a new installation, use Node 26.

| Task | Command |
|---|---|
| Install, once after cloning and when dependencies change | `npm ci` |
| Start | `npm start` |
| Build into `dist/` | `npm run build` |
| Test | `npm test` |
| Test with coverage; the full report is `coverage/index.html` | `npm run coverage` |
| Check lint and format | `npm run check` |
| Fix lint and format | `npm run fix` |

To see "Healthy":

1. Start the API from the repository root: `dotnet run --project backend/src/Convra.Api`.
2. In another terminal, go to `frontend/` and run `npm start`.
3. Open `http://localhost:5173`. The start command doesn't open a browser.

To use another API address, run `cp .env.example .env.local`, edit the copy and restart the app.

| Problem | What to do |
|---|---|
| The page shows "Unavailable" | Check that the API is running and that `API_URL` is right, then reload the page |
| The app stops with an error about `API_URL` | Fix or remove the value in the environment or in `frontend/.env.local` |
| The app stops because port 5173 is in use | Close the other program, or the other copy of the app |
| PowerShell blocks `npm` | Use `npm.cmd` instead, for example `npm.cmd start` |

## Known limits

- **Not tested by the agents:** Windows and PowerShell, Node 24 and 26, browsers other than Chromium, and a real screen reader. The human checks the start command on Windows before the merge; record the result here when publishing.
- An `https://` API with a self-signed certificate is refused, and the page shows "Unavailable".
- `npm run check` doesn't detect a byte order mark (BOM).
- When the API is stopped or answers with an error code, the browser console also shows "Failed to load resource". This is expected.
- Nothing runs these checks on pull requests yet (CVRA-15).

## Publishing map

Pages in the Confluence space "Convra", checked on 2026-12-27. Publish only after the merge, and link CVRA-12 and PR #5.

| Page | ID | Action |
|---|---|---|
| CVRA-12: React and Vite frontend | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md` |
| Repository guide | 557089 | Update: add "Run and check the web app" with the User guide section, and correct the statement that the TypeScript formatter isn't set up yet |
| Architecture | 65942 | Update: the layout says `frontend/` has no application code; add the web app and the `/api` rule with its three stories |
| CVRA-10: Repository structure and standards | 196777 | Update: the known limit that TypeScript rules aren't confirmed; Prettier now applies them |
| Release notes | 229573 | Update: add CVRA-12 as merged into develop, not yet released |
| User guide | 131092 | No change: it is for using Convra, and there are no inventory features yet |
| Operations | 458771 | No change: nothing is deployed yet |
| Agent development workflow | 458753 | No change: the workflow is the same |
