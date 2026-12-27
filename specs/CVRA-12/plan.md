# CVRA-12: plan

> **Amended on 2026-12-27, after the plan was approved.** The tester found that, with the development server, an API that took about 2.6 to 5 seconds showed "Healthy" and then "Unavailable" (Defect 1 in `test-report.md`). The code for `src/health.ts` and `src/App.tsx` in task 6 now cancels the first of the two requests that `StrictMode` causes, and `src/App.test.tsx` has a test for it. The related notes and the AC5 check changed too. The behavior in the spec, the API contract and the file list are the same. After the PR review, two more tests were added to `src/App.test.tsx`; they are not in the code block below.

## Approach
A small app written by hand instead of from the Vite template, so there is no sample code to remove (AC4). There is no router, state library, component library or styling. Where contents are given in a code block below, use them exactly.

The browser always calls `/api/health` on the app's own address. Vite's development server forwards it to the API, and `API_URL` sets the destination. The page itself never knows the API address.

The code below was tried in a throwaway copy on Node 22.24.0 with a stand-in for the API: a fresh clone installs, builds, passes 22 tests and passes the check. Every state was seen in Chrome, and the amended code was tried in Chromium with answers after 0, 3 and 4.5 seconds and with no answer. The real API, Windows and Node 24 and 26 were not tried.

Approving this plan lets frontend-dev, for this story only, also change the root `README.md` as described in task 8. No other file outside `frontend/` changes: `.gitignore`, `.editorconfig`, `docs/workflow.md`, `backend/` and `deploy/` stay as they are.

## API contract and data changes
| Step | Request |
|---|---|
| Browser to the app | `GET /api/health` on `http://localhost:5173`, once per page load. In development, `StrictMode` starts a second request and the first is cancelled. |
| Development server to the API | `GET /health` on `API_URL`. The rule covers every path under `/api/` and removes only that prefix. |

The API doesn't change. A **valid health body** is a JSON object whose `status` is text. The page reads the body whatever the HTTP status is, then applies the first row that matches:

| Answer | Page shows |
|---|---|
| None yet, for up to 5 seconds | Checking |
| No complete answer within 5 seconds, or the request fails | Unavailable |
| Not JSON, or not a valid health body, with any HTTP status. Examples: Vite's 502 when the API is stopped, an HTML page, or an error whose `status` is a number. | Unavailable |
| 2xx with `{"status":"Healthy"}`, matching upper and lower case | Healthy |
| Any other valid health body. Examples: 503 `Unhealthy`, 200 `Degraded`. | Unhealthy |

The 5 seconds cover the whole answer, including the body. `Healthy` with an error status is contradictory and the API never sends it; it shows "Unhealthy".

Settings:

| Variable | Default | Rules |
|---|---|---|
| `API_URL` | `http://localhost:5080` | Read when the app starts. The environment has priority over `frontend/.env.local`, which has priority over the default. A value that is empty, or isn't a valid `http://` or `https://` address, stops the start command with an error that names `API_URL`. An empty value never falls back to the default. |

The build and the tests don't read `API_URL`, so a wrong value can't break them and the build can't contain it. No data changes.

## Backend / deploy tasks
None. backend-dev is not needed.

## Frontend tasks
All tasks go to frontend-dev, in this order. Save every file as UTF-8 without BOM, with LF and a final newline. Do not add a nested `.gitignore`; the root one already covers `node_modules/`, `dist/`, `coverage/` and `.env.local`.

| # | Files in `frontend/`, unless stated | Action | For |
|---|---|---|---|
| 1 | `package.json`, `package-lock.json` | Create | AC1, AC3, AC12, AC14, AC15 |
| 2 | `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` | Create | AC3 |
| 3 | `.oxlintrc.json`, `.prettierignore` | Create | AC15 |
| 4 | `apiUrl.ts`, `apiUrl.test.ts`, `.env.example` | Create | AC9, AC10, AC11, AC13 |
| 5 | `vite.config.ts`, `vitest.config.ts` | Create | AC1, AC9, AC10, AC12, AC14 |
| 6 | `index.html`, `src/main.tsx`, `src/health.ts`, `src/App.tsx`, `src/App.test.tsx` | Create | AC4 to AC8, AC13 |
| 7 | `README.md` | Replace | AC2 |
| 8 | Root `README.md` | Edit one paragraph | AC1 |
| 9 | - | Run the final checks | All |

### 1. `package.json`
```json
{
  "name": "convra-frontend",
  "private": true,
  "type": "module",
  "engines": {
    "node": "^22.22.2 || ^24.15.0 || >=26.0.0"
  },
  "scripts": {
    "start": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run",
    "coverage": "vitest run --coverage",
    "check": "oxlint --deny-warnings && prettier --check .",
    "fix": "oxlint --fix && prettier --write ."
  },
  "dependencies": {
    "react": "19.3.1",
    "react-dom": "19.3.1"
  },
  "devDependencies": {
    "@testing-library/dom": "10.4.2",
    "@testing-library/react": "16.3.3",
    "@types/node": "22.20.8",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "@vitejs/plugin-react": "6.4.0",
    "@vitest/coverage-v8": "5.1.2",
    "jsdom": "31.3.0",
    "oxlint": "1.99.0",
    "prettier": "3.10.3",
    "typescript": "7.1.2",
    "vite": "8.4.6",
    "vitest": "5.1.2"
  }
}
```

Run `npm install` in `frontend/` once to create `package-lock.json`, and commit it. Start without a `node_modules` folder, so that npm records the packages for every operating system. Then `grep win32-x64 package-lock.json` must list Oxlint, Rolldown, TypeScript and Lightning CSS, and every `resolved` address must start with `https://registry.npmjs.org/`.

`&&` is safe inside these scripts because npm runs them with `cmd` on Windows, not PowerShell.

### 2. TypeScript settings
There are two projects, so that code for the browser can't use Node functions by mistake.

`tsconfig.json`

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
```

`tsconfig.app.json`

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023", "DOM"],
    "types": ["vite/client"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "moduleDetection": "force",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

`tsconfig.node.json`

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "types": ["node"],
    "module": "nodenext",
    "moduleDetection": "force",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["*.ts"]
}
```

### 3. Lint and format
`.oxlintrc.json`

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

`.prettierignore`

```text
dist/
coverage/
```

Prettier needs no other settings: it reads the quotes and line length from the root `.editorconfig`.

### 4. API address
`apiUrl.ts`

```ts
import { loadEnv } from 'vite';

const defaultApiUrl = 'http://localhost:5080';

/** Reads API_URL from the environment, then from the .env files in the directory. */
export function readApiUrl(mode: string, directory: string): string {
  const value = loadEnv(mode, directory, 'API_URL').API_URL ?? defaultApiUrl;
  if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) {
    throw new Error(
      `API_URL must be an http:// or https:// address, for example ${defaultApiUrl}. ` +
        'Fix or remove it in the environment or in frontend/.env.local.',
    );
  }
  return new URL(value).href;
}
```

`apiUrl.test.ts`

```ts
// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readApiUrl } from './apiUrl.ts';

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'convra-'));
  vi.stubEnv('API_URL', undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true });
});

const read = () => readApiUrl('development', directory);
const writeEnvLocal = (text: string) => writeFileSync(join(directory, '.env.local'), text);

describe('readApiUrl', () => {
  it('uses the local API by default', () => {
    expect(read()).toBe('http://localhost:5080/');
  });

  it('reads .env.local', () => {
    writeEnvLocal('API_URL=http://localhost:6000\n');
    expect(read()).toBe('http://localhost:6000/');
  });

  it('prefers the environment over .env.local', () => {
    writeEnvLocal('API_URL=http://localhost:6000\n');
    vi.stubEnv('API_URL', 'https://api.example.com');
    expect(read()).toBe('https://api.example.com/');
  });

  it('gives the same address with a trailing slash', () => {
    vi.stubEnv('API_URL', 'http://localhost:6000/');
    expect(read()).toBe('http://localhost:6000/');
  });

  it.each(['', 'localhost:5080', 'ftp://localhost', 'http://', 'not a url'])(
    'rejects "%s"',
    (value) => {
      vi.stubEnv('API_URL', value);
      expect(read).toThrow('API_URL');
    },
  );

  it('rejects an empty value in .env.local', () => {
    writeEnvLocal('API_URL=\n');
    expect(read).toThrow('API_URL');
  });
});
```

`.env.example`

```text
# The API that the development server forwards /api requests to.
# To change it, copy this file to .env.local and edit the copy.
API_URL=http://localhost:5080
```

### 5. Vite and Vitest
`vite.config.ts`

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readApiUrl } from './apiUrl.ts';

export default defineConfig(({ command, mode }) => ({
  plugins: [react()],
  // Only the development server needs the API address; the build must not depend on it.
  server:
    command === 'serve'
      ? {
          port: 5173,
          strictPort: true,
          proxy: {
            '^/api/': {
              target: readApiUrl(mode, import.meta.dirname),
              changeOrigin: true,
              rewrite: (path) => path.replace(/^\/api/, ''),
            },
          },
        }
      : undefined,
}));
```

`vitest.config.ts`

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts, so that tests don't read API_URL.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // React Testing Library needs it to clean up after each test. Tests still import what they use.
    globals: true,
    coverage: {
      include: ['src/**/*.{ts,tsx}', 'apiUrl.ts'],
      reporter: ['text', 'html'],
    },
  },
});
```

`coverage.include` is what makes files without tests appear in the report.

### 6. The page
`index.html`. The empty icon avoids a 404 for `favicon.ico` in the browser console.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <title>Convra</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/main.tsx`

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`src/health.ts`

```ts
export type Health = 'Healthy' | 'Unhealthy' | 'Unavailable';

const timeoutMs = 5000;

export async function getHealth(signal: AbortSignal): Promise<Health> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const response = await fetch('/api/health', {
      signal: AbortSignal.any([signal, timeout.signal]),
    });
    // Read the body whatever the HTTP status is: 503 can carry a valid answer.
    const body: unknown = await response.json();
    if (!isHealthBody(body)) {
      return 'Unavailable';
    }
    return response.ok && body.status === 'Healthy' ? 'Healthy' : 'Unhealthy';
  } catch {
    return 'Unavailable';
  } finally {
    clearTimeout(timer);
  }
}

function isHealthBody(body: unknown): body is { status: string } {
  return (
    typeof body === 'object' && body !== null && 'status' in body && typeof body.status === 'string'
  );
}
```

`src/App.tsx`. `role="status"` makes screen readers announce changes. The effect's cleanup cancels the request and ignores its result, both when the page is closed and when `StrictMode` runs the effect again. Ignoring the result isn't enough: Chromium holds the second request until the first ends, while the second's 5 seconds are already running.

```tsx
import { useEffect, useState } from 'react';
import { getHealth, type Health } from './health.ts';

export function App() {
  const [health, setHealth] = useState<Health | 'Checking'>('Checking');

  useEffect(() => {
    const controller = new AbortController();
    void getHealth(controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setHealth(result);
      }
    });
    // StrictMode runs this effect twice. Left running, the first request would hold up the second.
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Convra</h1>
      <p role="status">API status: {health}</p>
    </main>
  );
}
```

`src/App.test.tsx`

```tsx
import { act, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const shownStatus = () => screen.getByRole('status').textContent;

describe('App', () => {
  it('shows Checking, then Healthy', async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<App />);
    expect(shownStatus()).toBe('API status: Checking');

    await act(async () => answer(json({ status: 'Healthy' })));

    expect(shownStatus()).toBe('API status: Healthy');
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/health', expect.anything());
  });

  it.each([
    ['503 Unhealthy', () => json({ status: 'Unhealthy' }, 503), 'Unhealthy'],
    ['200 Degraded', () => json({ status: 'Degraded' }), 'Unhealthy'],
    ['503 Healthy', () => json({ status: 'Healthy' }, 503), 'Unhealthy'],
    ['502 plain text', () => new Response('', { status: 502 }), 'Unavailable'],
    ['200 HTML', () => new Response('<!doctype html>'), 'Unavailable'],
    ['200 null', () => json(null), 'Unavailable'],
    ['200 without status', () => json({}), 'Unavailable'],
    ['500 problem details', () => json({ status: 500 }, 500), 'Unavailable'],
  ])('maps %s', async (_, response, expected) => {
    fetchMock.mockResolvedValue(response());
    render(<App />);
    await screen.findByText(`API status: ${expected}`);
  });

  it('shows Unavailable when the request fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<App />);
    await screen.findByText('API status: Unavailable');
  });

  it('shows Unavailable after 5 seconds without an answer', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason));
        }),
    );
    render(<App />);

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(shownStatus()).toBe('API status: Checking');

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(shownStatus()).toBe('API status: Unavailable');
  });

  it('keeps a slow Healthy answer in StrictMode', async () => {
    vi.useFakeTimers();
    // Like Chromium, start a request only when the previous one to the same address has ended.
    let previous: Promise<unknown> = Promise.resolve();
    fetchMock.mockImplementation((_, init) => {
      const signal = init!.signal!;
      const answer = previous.then(
        () =>
          new Promise<Response>((resolve, reject) => {
            signal.throwIfAborted();
            signal.addEventListener('abort', () => reject(signal.reason));
            setTimeout(() => resolve(json({ status: 'Healthy' })), 3000);
          }),
      );
      previous = answer.catch(() => {});
      return answer;
    });
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(shownStatus()).toBe('API status: Healthy');

    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(shownStatus()).toBe('API status: Healthy');
  });
});
```

In development, React's `StrictMode` runs effects twice, so the browser can list two `/api/health` requests per page load, the first one cancelled, and the API can receive both. This is expected and doesn't happen in the build. Keep `StrictMode`.

The last test imitates how Chromium queues the requests. It fails if the cleanup is removed, or if it ignores the result without cancelling the request.

### 7. `README.md`
Replace it with the following, in this order:

- What the folder holds, and that API code belongs in `backend/`.
- **Requirements:** Node 22.22.2 or later in 22, 24.15 or later in 24, or 26 or later. For a new installation, use Node 26.
- **Commands**, run from the `frontend/` folder, with this table:

| Task | Command |
|---|---|
| Install, once after cloning and when dependencies change | `npm ci` |
| Start | `npm start` |
| Build into `dist/` | `npm run build` |
| Test | `npm test` |
| Test with coverage; the full report is `coverage/index.html` | `npm run coverage` |
| Check lint and format | `npm run check` |
| Fix lint and format | `npm run fix` |

- The app opens at `http://localhost:5173`. The start command doesn't open a browser. If the port is in use, it stops with an error.
- If PowerShell blocks `npm`, use `npm.cmd` instead, for example `npm.cmd start`.
- **API status:** the meaning of Checking, Healthy, Unhealthy and Unavailable, one line each. The API must be running to see "Healthy"; link to `../backend/README.md`. Reload the page to check again.
- **Settings:** the `API_URL` row above. To change it, run `cp .env.example .env.local`, which works in PowerShell and Linux, edit the copy and restart.
- How requests travel: the browser calls `/api/...`, and the development server removes `/api` and forwards the rest to `API_URL`. The built files need a server with the same rule, which CVRA-22 adds.
- Never put secrets in variables that start with `VITE_`: Vite copies them into the public JavaScript.

### 8. Root `README.md`
Replace the paragraph that starts "The API runs locally" with:

```markdown
The API and the web app run locally. See [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md) for the commands.
```

### 9. Final checks
In `frontend/`, run `npm run fix`, then `npm run check`, `npm run build`, `npm test` and `npm run coverage`. All must succeed, and `git status` must list only the files in this plan.

## Test strategy
The tester uses a fresh clone, and the real API for AC1, AC5 and AC9. .NET isn't installed in the cloud session; `apt-get update && apt-get install -y dotnet-sdk-10.0` adds it. For answers the real API can't give, use a small stand-in server outside the repository.

| Criteria | Check |
|---|---|
| AC1 | Run `npm ci` and `npm start`, and open `http://localhost:5173`. The human repeats this in PowerShell with the real API and sees "Healthy". |
| AC2 | Read the README against task 7, and run every command in it. |
| AC3 | Run the build. Add a type error in `src/App.tsx`, then in `apiUrl.ts`; each must make it fail. |
| AC4 | Compare the tracked files with this plan. The page title must be "Convra". |
| AC5 | In a browser, with the API running: "Checking", then "Healthy", with no error in the console. Add a delay with the stand-in if "Checking" is too short to see. With answers after 3 and 4.5 seconds, "Healthy" must appear and still be there after 7 seconds. |
| AC6 | Automated tests. In a browser, with a stand-in that answers 503 `{"status":"Unhealthy"}`. |
| AC7 | Automated tests. In a browser: API stopped, no answer at all, and headers without the rest of the body. The last two must change after about 5 seconds. |
| AC8 | Confirm that each state is text inside the same `role="status"` element, which is present from "Checking" on. |
| AC9 | Automated tests. Run stand-ins on two ports and confirm which one receives `/health`: with nothing set, with `.env.local` only, with both set, and with a trailing slash. |
| AC10 | Automated tests. Start with an empty value, `localhost:5080` and `ftp://localhost`, from the environment and from `.env.local`. Each must exit with an error code and name `API_URL`. |
| AC11 | Build with `API_URL=http://build-check.example`, then search `dist/` for `build-check.example`, `localhost:5080` and `API_URL`: no matches. Rerun the secret search from CVRA-10's plan (AC5) and read `.env.example`. |
| AC12 | Run `npm test` with the API stopped; it must end by itself. Break one assertion and confirm a non-zero exit code. |
| AC13 | Compare the test names with AC5 to AC7, AC9 and AC10. |
| AC14 | Run the coverage command: `src/main.tsx` must appear with 0% and `git status` must stay clean. An AI agent's terminal hides files with 100%; to see them all, unset `AI_AGENT` and `CLAUDECODE`, or open the HTML report. |
| AC15 | Run the check, and confirm it changes nothing. It must fail for each of: a `debugger;` line (a warning), a spacing error and CRLF. |
| AC16 | Rerun the byte check from CVRA-10's plan (AC8), which also finds a BOM. `npm run check` doesn't detect one. |
| Edge case | Start the app twice, then start it with port 5173 taken by another program. Both must fail with a visible error. |

## Risks
- **Windows is checked only by the human.** The lock file includes the Windows packages, but nothing was run there.
- **The `/api` rule must be repeated in CVRA-22, CVRA-23 and CVRA-26.** Without it, the built app shows "Unavailable".
- **An `https://` API with a self-signed certificate is refused** and shows "Unavailable". The local API uses HTTP, so this doesn't matter yet.
- **A BOM passes `npm run check`.** The tester checks it now, and it could be automated in CVRA-15.
- **Package versions are fixed**, so updates are manual.
