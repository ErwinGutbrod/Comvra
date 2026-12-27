# CVRA-13: test report

**Final result: 12 of 12 criteria pass on Linux, and there are no open defects. The Windows parts of AC1 and AC6 are pending the human.**

Run on 2026-12-27 at commit 0a2dd24, in a fresh clone on Linux with Docker 29.10.2, Compose 5.8.1, .NET SDK 10.0.116, Node 22 and Chrome. The README steps were followed as written. No tests were added.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Linux: pass. Windows: pending the human | After `cp .env.example .env` and a new password, `docker compose up -d --wait` returned 0 in about 2 seconds, with the image already downloaded. A login over TCP worked at once |
| AC2 | Pass | `SHOW server_version` gave 18.7, from `postgres:18`. The only listener was `127.0.0.1:5432`. With `POSTGRES_PORT=55432` in `.env`, Compose listened on `127.0.0.1:55432` and the restarted API was "Healthy" |
| AC3 | Pass | A saved row was still there after `restart`, after `stop` and start, and after `down` (container removed) and start. After `down -v` and start, its table was gone |
| AC4 | Pass | The secret search from CVRA-10, on the tracked files and on `git log -p develop..HEAD`, found only the placeholder, variable names and code. It found its control. Git ignores `.env`, and no commit contains one |
| AC5 | Pass | Without `.env`, and with an empty password, `docker compose up` exited 1: "required variable POSTGRES_PASSWORD is missing a value: copy .env.example to .env and set the password" |
| AC6 | Start command: pass. Visual Studio: pending the human | The API connected with only the root `.env`, started from the root and from another folder. A wrong password in the environment won over a correct `.env`. In Production, with `--no-launch-profile`, `.env` was not read. Also automated |
| AC7 | Pass | `curl` returned 200 with the exact JSON. Also automated |
| AC8 | Pass | The API started and returned 503 with both values "Unhealthy" in every case: database stopped, wrong password, no `.env`, unknown host, unreachable address, and a host that accepts the connection but never replies. The last took 2.0 to 2.1 seconds, the others under 0.4. Also automated |
| AC9 | Pass | Without restarting the API, `/health` changed to "Unhealthy" and back to "Healthy" with `stop` and start, and with `down` and start. Also automated, with a paused database |
| AC10 | Pass | Every failed answer had only the two fields. The log gave the reason, for example `28P01: password authentication failed`, `Failed to connect to 127.0.0.1:5432` or `POSTGRES_PASSWORD is not set`. The passwords in use were not in those logs. See the first observation for a startup error |
| AC11 | Pass | `dotnet test backend` passed all 13 tests with an invalid line in the root `.env`; the same line stops the API and Compose, so the tests don't read it. The saved development row was unchanged, and no test container was left. The build had no warnings, and the format check passed. In `frontend/`, `npm run check`, `npm test` (24 tests) and `npm run build` passed |
| AC12 | Pass | The READMEs have every item in the criterion. The start, stop, reset, port and password steps were run and work. After `ALTER USER`, login over TCP worked with the new password and failed with the old one, the row was still there and the restarted API was "Healthy". Editing only `.env` made the login fail, as the README says |

**Web app:** with `npm start`, `/api/health` returned the same 200 and 503 answers as the API. In Chrome, the page showed "Healthy", and "Unhealthy" with the database stopped.

**Edge cases:** with port 5432 held by another program, Compose failed with "address already in use", and changing the port solved it. A test password with `$` was changed by Compose, which confirms the README's advice to use only letters and digits.

## Defects
None.

## Change after the review
The review of PR #6 found that `POSTGRES_*` variables set in the developer's shell made tests fail, and could point one at the development database. `DatabaseFixture` now clears them for the test process. With all five variables set to wrong values, all 13 tests pass; the build has no warnings and the format check passes. Two notes were also added to say that `POSTGRES_PORT` takes only the number.

## Observations
Both are already accepted in the plan.
- **Invalid line in `.env`:** the API stops at startup and prints the whole line, on the developer's own console. If the line is the password without `=`, the password is shown.
- **First answer after a database restart:** if nobody called `/health` while the database was down, the first answer was "Unhealthy" and the next "Healthy". The README says so.

## Pending the human, before the merge
On Windows, with Docker Desktop:
1. In PowerShell, create `.env` and start the database as in `backend/README.md`.
2. Start the API in Visual Studio and the web app with `npm start`, and see "Healthy".
3. Stop the database, reload the page, and see "Unhealthy".

## Not verified
Windows, PowerShell, Visual Studio and Docker Desktop; a first start that downloads the image; a network that silently drops the connection (the silent host tested accepts it first); the coverage command.
