# CVRA-22: test report

**Result: the 24 criteria pass, and no defect blocks the story. The human checked the Windows part of AC4, AC9, AC10 and AC22 on 2026-12-28, and everything worked as expected. The tester made two small observations about AC16, and both were corrected afterwards.**

Checked on 2026-12-28 at commit 6a87fb5, on Linux with Docker, in a copy outside the repository. No tests were added: each deliberate break of the web server that was tried made the end-to-end tests fail.

"Developer's run" means results on the same files that the tester didn't repeat. "Development app" means the API with `dotnet run` on 5080 and `npm start` on 5173. The commands are the ones in the root README.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | The three images built with `--no-cache` in 37 seconds, with the base images already there. Only `docker` and `git` were in the `PATH`. Both Dockerfiles have build stages and separate final stages |
| AC2 | Pass | With `.env` in the root and `.env` and `.env.local` in six folders that are built, a marker password wasn't in the files, layers, settings or history of the three images. No source code, SDK, Node, `node_modules` or tests were found. The web image has only the page, one script and one style sheet of Convra. The API image has its debug symbols (`.pdb`), which aren't source code |
| AC3 | Pass | `docker top`: the API runs as 1654, and both nginx processes as 101. The images set 1654, 1654 and 101. `id` in the migrations image gives 1654 |
| AC4 | Pass, also on Windows (human) | With no database, the start command ended with code 0 in 8 seconds, after the build. The API gave an empty list. A browser, opened after a product was added and deleted, showed "There are no products yet." |
| AC5 | Pass | The product and entry flows passed in a browser against the images. No file of `frontend/src`, `backend/src` or the backend tests changed in this story. The screens weren't compared side by side with `npm start` |
| AC6 | Pass | After stop and start, a dump of the database was identical. Stop left no container. Only the reset removed the data |
| AC7 | Pass | See "Migrations" |
| AC8 | Pass | The API image alone, with an empty database: "Healthy", `/products` gives 500, and the database still has 0 tables |
| AC9 | Pass, also on Windows (human) | With and without `-d --wait`, only `database` started. `down` and `down -v` ended with code 0 |
| AC10 | Pass, also on Windows with Visual Studio (human) | The start command ran with the development app running. The database didn't restart, and 8080, 5173 and 5080 gave the same list, also after a change |
| AC11 | Pass | `webServer.e2e.ts`. By hand: `POST`, `PUT`, `DELETE`, and errors 400, 404, 409, 415 and 503. For eight addresses, such as `%2F`, `%26` and `//`, the API gave the same answer directly and through the web app. Only the trace id changed |
| AC12 | Pass | See "The API or the database stops" |
| AC13 | Pass | See "Requests sent once" |
| AC14 | Pass | 404 for `/other`, `/assets`, `/assets/`, `/assets/old.js`, `/api`, `/.env` and `/50x.html`. `/api/nope` gives the API's own 404 |
| AC15 | Pass | In one browser, a title was changed, the start command was run and the page was reloaded normally: the new title appeared, with a new script |
| AC16 | Pass | Two containers of the same image, with two addresses, each reached its own. No address, `api:8080`, `https://api`, `http://api:8080/` and `http://api:99999` stopped the container with code 1 and a message that names `API_URL`. See "Observations" |
| AC17 | Pass | The same image used another host, user, database and password. Without a password it started, and `/health` was "Unhealthy", also with a complete `.env` file placed in the container |
| AC18 | Pass | With `POSTGRES_PORT=15432`, the app worked, and `psql` connected on 15432. The API's container had 5432 |
| AC19 | Pass | The app opened on 18090, and on 8080 without the line `WEB_PORT`. Without `.env`, or with an empty password, the command stopped with "copy .env.example to .env and set the password" |
| AC20 | Pass | Only the ports of `web` and `database` are published, both on `127.0.0.1`. The other addresses of the computer didn't answer |
| AC21 | Pass, also on GitHub | The 9 tests passed against the images. See "Breaking the web server". In `ci.yml`, the three names and the permission didn't change, and there are no secrets |
| AC22 | Pass, also on Windows (human) | See "End-to-end runs" |
| AC23 | Pass | First run of PR #16, at commit 844e7ab: `e2e` took 2 minutes 3 seconds, which is 3 billed minutes. `frontend` took 40 seconds (1) and `backend` 2 minutes 7 seconds (3), so a run costs 7 |
| AC24 | Pass | See "READMEs and checks" |

## Migrations (AC7)

| Case | Result |
|---|---|
| Nothing to apply | "The database is already up to date." The dump was identical |
| A new migration | It was applied, and finished 0.4 seconds before the API started. The product was still there |
| A migration that fails | The start command ended with code 1. The new API was created but not started, and the dump was identical. The README's log command showed the reason. Until it is fixed, the web app has no API, as the plan says |
| The migration fixed | The start command worked again |

## The API or the database stops (AC12)

All in one browser, without restarting the web app. The list showed its error after about 3.4 seconds, and saving showed the CVRA-21 warning.

| Case | Result |
|---|---|
| The same API container, stopped and started | "Try again" and "Save" worked. Deleting while it was stopped also showed its warning |
| The same container, killed and started | The same |
| Container removed and created again, with another address | The same |
| Database stopped and started | The list showed its error, and the first "Try again" worked |

**After a plain `docker compose down` and then the start command,** the first request sometimes gives 500: 4 times in 9 rounds. **The next request worked every time**, also after 30 requests at once had opened up to 12 connections. The API's log says that the database had closed the connection. The root README is right: "If the list then shows an error, press 'Try again'."

## Requests sent once (AC13)

A fake API with two addresses counted the requests. It answered, closed the connection, reset it, gave 503 or didn't answer. All 38 `POST`, `PUT` and `DELETE` requests arrived exactly once. As a control, with retries allowed in nginx, 28 of the 38 arrived twice, so the check detects the problem.

## Breaking the web server (AC21)

Each change was made only in the copy.

| Change | Result |
|---|---|
| `/api` removed twice | `webServer.e2e.ts` failed |
| Parameters lost | `webServer.e2e.ts` failed |
| `/api` not removed | The run failed before the tests: "web is unhealthy" |
| The default limit of nginx for the body | `webServer.e2e.ts` failed |
| The page instead of a 404 | `webServer.e2e.ts` failed |
| `no-cache` removed | `webServer.e2e.ts` failed |
| nginx keeps the API's old address | `errors.e2e.ts` failed |

## End-to-end runs (AC22)

The full app and the development app were running. The shell, `.env` and `.env.local` had the development values. After all the runs, the dump, the containers, the images and the answers of the three addresses were the same as before.

| Case | Result |
|---|---|
| Passed or failed | No container, volume, network or image of the tests stayed |
| Ctrl+C during the build, the start and a test | The same, in 11, 1 and 1 seconds |
| Killed | Everything stayed. The next run, of `webServer.e2e.ts` only, removed it and passed. The README's command also removed it, with and without `.env` |
| Without `.env` | `webServer.e2e.ts` passed |
| Without Docker | "Docker is needed. Install it, start it and run the tests again." |

## READMEs and checks (AC24)

- **Commands of the root README:** start, stop, stop without the database, reset and the three logs worked as written. A changed password and a busy port gave the errors that it describes, and its solutions worked.
- **Checks:** `dotnet test backend` passed (55 and 311 tests). `npm run check`, `npm run build`, `npm test` (415 tests), `dotnet build` and the format check: developer's run.
- **Line endings:** in a clone with `core.autocrlf=true`, the shell script keeps LF.

## Observations

Neither affected the full app, because `compose.yaml` sets the address. **Both were corrected after this test**, in `frontend/nginx/10-check-api-url.sh`. The developer then rebuilt the image and ran it with 12 wrong values, which all stopped the container with a message that names `API_URL`, and 5 correct ones, which all started.

1. **`API_URL=http://api:0`** was accepted, although port 0 isn't valid. The container started.
2. **An `API_URL` with a line break** stopped the container, but with an error of nginx that didn't name `API_URL`.

## Limits

- **Windows and Visual Studio** were checked only by the human, with the steps given for PR #16. Not tried there: Ctrl+C and a killed run of the end-to-end tests, a failing migration, and the reset.
- **`npm run e2e` as one command** wasn't run, because the site of the browser is blocked here. `npx playwright test` was used, with another build of Chromium.
- **`build --pull` and `docker image prune`** weren't run, because the base images here are special copies for this environment.
