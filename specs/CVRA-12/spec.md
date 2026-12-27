# CVRA-12: Scaffold the React + Vite frontend

## User story
As a user, I want a web interface that connects to the API so that I can work with inventory from the browser.

## Scope / Out of scope
In scope:
- A React, Vite and TypeScript app in `frontend/` with one page, which shows the API health status.
- How the browser reaches the API, and a setting for the API URL (see Q1).
- A test runner with component tests, following "Testing" in `docs/workflow.md`.
- One command each to start, build, test, and check lint and format, documented in `frontend/README.md`.

Out of scope:
- Inventory screens, routing, a component library and visual design: CVRA-16 or later.
- Changes to the API, including its database status: CVRA-13.
- Running the checks on pull requests, and the root README guide to them: CVRA-15.
- End-to-end tests: CVRA-21. Container images and serving the built app: CVRA-22.

Frontend-dev may change only `frontend/`. The plan must list every other file for approval: the root `README.md` (it says the web app is added in a later story), and `.gitignore` or `.editorconfig` only if the new tools need it. None was needed in the trial.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, starts with one command:
- **AC1** Given a fresh clone, a supported Node version and the documented one-time install (see Q3), when the one start command in `frontend/README.md` is run, then the app opens at the documented local address, with no `.env` file, secret or other setup step. The command works in Windows PowerShell and in Linux.
- **AC2** Given `frontend/README.md`, when a developer reads it, then it lists the supported Node versions, the install, start, build, test, coverage, check and fix commands, the settings with their defaults, and that the API must be running to see "Healthy".
- **AC3** Given the installed app, when the build command is run, then type checking and the production build succeed, and a type error makes the command fail.
- **AC4** Given the finished code, when it is inspected, then the template's sample content (counter, logos, links, styles) is gone and the page title is "Convra".

Jira criterion 2, health status:
- **AC5** Given a running API, when the page is opened, then it shows "Checking" until the answer arrives, and then "Healthy", with no cross-origin error in the browser.
- **AC6** Given an API that answers with a valid health body and any other status, such as 503 with `{"status":"Unhealthy"}`, when the page is opened, then it shows "Unhealthy".
- **AC7** Given no valid health answer (API stopped, no answer within 5 seconds, or a response that isn't the expected JSON), when the page is opened, then it shows "Unavailable". The page never stays on "Checking" and never goes blank.
- **AC8** Given any of these states, when it is shown, then it is written as text, not only as a color, and changes are announced to screen readers.

Jira criterion 3, API URL:
- **AC9** Given no configuration, when the app starts, then it uses the API at `http://localhost:5080`. Given `API_URL` set in the environment or in `frontend/.env.local`, when the app is restarted, then it uses that address, with no code change. A trailing slash makes no difference.
- **AC10** Given an `API_URL` that is empty or isn't an `http://` or `https://` address, when the app is started, then it stops with an error that names `API_URL`.
- **AC11** Given the production build, when its files are searched, then they contain no API address. All tracked files contain no credentials, and `frontend/.env.example` holds only the default address.

Jira criterion 4, test runner:
- **AC12** Given the installed app, when the one test command is run, then it runs once without waiting for changes, all tests pass, and it fails if any test fails. The API doesn't need to be running.
- **AC13** Given the tests, when they run, then they cover each state in AC5 to AC7 and the URL rules in AC9 and AC10. Component tests are next to the component, as `Name.test.tsx`.
- **AC14** Given the coverage command, when it finishes, then line coverage is reported, including source files without tests, with no minimum, and Git ignores the output files.

Jira criterion 5, lint and format:
- **AC15** Given the finished code, when the one check command is run, then it passes and changes no files. When a file has a lint error or warning, wrong formatting or a CRLF line ending, then it fails.
- **AC16** Given all tracked text files, including generated ones, when they are inspected, then they are UTF-8 without BOM, with LF, and follow `.editorconfig`.

## Edge cases
- **API down through the proxy:** Vite answers 502 with plain text, not a network error, so an HTTP response alone doesn't prove that the API answered.
- **503 responses:** the body must be read before deciding, because 503 with a valid body is "Unhealthy", not "Unavailable".
- **`Degraded`:** ASP.NET returns it with 200. It isn't "Healthy", so AC6 applies.
- **Late answers:** an answer that arrives after the 5-second limit, or after the page is closed, is ignored.
- **Port in use:** Vite moves to another port by default. The start command must instead fail with a visible error, so the documented address is always right.
- **Missing scheme:** `localhost:5080` is accepted by Vite but every request then fails with 502. AC10 catches it at the start.
- **Secrets:** Vite copies every `VITE_` variable into the public JavaScript. The API URL doesn't use that prefix, and the README warns against putting secrets in `VITE_` variables.
- **PowerShell:** Windows may block `npm` scripts through its execution policy. The README gives `npm.cmd` as the alternative, and commands don't use `&&` or inline variables.
- **Unsupported Node version:** the supported range is declared in `package.json`; npm only warns by default.
- **Generated files:** the template adds a nested `.gitignore`, sample files and its own formatting. Clean them before the first commit.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27. Facts checked on 2026-12-26 on the npm registry and in a throwaway app in the cloud session (Node 22.24.0, with a stand-in for the API).

1. **How does the browser reach the API: proxy or CORS?** Recommended: a proxy. The browser always calls `/api/...` on the app's own address, and the server behind it removes `/api` and forwards the rest, so `/api/health` reaches `/health`.
   - Locally, Vite's development server does this, with `API_URL` as the destination. It needs no API change. Checked: it works with and without a trailing slash.
   - In CVRA-22, the web server in the frontend container would apply the same rule, with its destination set when the container starts. This fits its criterion "Configuration is injected at runtime", and one image works in every environment. The Ingress (CVRA-23) and CloudFront (CVRA-26) must keep the `/api` rule too.
   - With CORS, the API needs a list of allowed addresses per environment, and the browser needs the API's full URL. Vite fixes such values at build time, so CVRA-22 would need an extra mechanism to change it at runtime.
   - Consequence: "API URL configurable" means a server-side setting, not one in the browser. The built files need a server with the `/api` rule.
2. **Which linter and formatter?** Recommended: Oxlint and Prettier, with TypeScript 7. Oxlint is what Vite's current React template uses, and Prettier reads the quote and line-length rules from `.editorconfig` (checked). The alternative, ESLint, would hold TypeScript below 6.1, because typescript-eslint 8.77.0 doesn't support the current 7.1.2.
3. **Does "one command" include installing packages?** Recommended: no. `npm ci` is run once after cloning and again when dependencies change; starting is then one command. Unlike `dotnet run`, npm doesn't install packages by itself.
4. **Which Node versions are supported?** Recommended: 22.22.2 or later in 22, 24.15 or later in 24, and 26 or later. The strictest tool, jsdom 31.3.0, sets this range, and the cloud session meets it. For a new installation on the PC, use Node 26, the newest LTS. Whether Node is installed there hasn't been checked; it is needed only for the human to run the app.
5. **When is the health status checked?** Recommended: once, when the page loads; reloading checks again. Automatic refresh and a retry button are left out because this page is a connection check, not a monitor.
6. **Which current versions are used?** Recommended: the latest stable ones, fixed by a committed `package-lock.json`: React 19.3.1, Vite 8.4.6, Vitest 5.1.2, TypeScript 7.1.2, Oxlint 1.99.0 and Prettier 3.10.3. Checked: together they install, build, lint, format and run a React Testing Library test.
7. **What does the human check?** Recommended: only that the start command works on Windows and the page shows "Healthy" with the real API. Agents check the rest in the cloud session.
