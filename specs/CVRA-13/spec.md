# CVRA-13: Run PostgreSQL locally with Docker Compose

## User story
As a developer, I want PostgreSQL running locally so that I can develop against the same engine used later in AWS.

## Scope / Out of scope
In scope:
- A Docker Compose file that runs PostgreSQL, with data that persists.
- Local credentials kept out of Git, used by both Compose and the API.
- A database connectivity check in the API's `/health`.
- Integration tests against a real PostgreSQL, and the documentation of all of this.

Out of scope:
- Tables, EF Core, migrations and sample data: CVRA-14.
- Running the checks on pull requests: CVRA-15. Container images for the API and web app: CVRA-22.
- Kubernetes probes and a separate liveness address: CVRA-23. The AWS database: later AWS stories.
- Changes to the web app's code. It already reads only `status` and treats 503 with a valid body as "Unhealthy".

The plan must list every file outside `backend/` for approval, because backend-dev may change only `backend/` and `deploy/`. Expected: `compose.yaml`, `.env.example` and `README.md` in the root, and one sentence in `frontend/README.md`, which says that only the API is needed to see "Healthy". `.gitignore` already ignores `.env` and allows `.env.example`.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, Docker Compose starts PostgreSQL:
- **AC1** Given Docker running and a `.env` file made as the README says, when `docker compose up -d --wait` is run from the repository root, then it returns once PostgreSQL accepts connections. The command works in Windows PowerShell and in Linux.
- **AC2** Given the running database, when it is inspected, then its major version is 18, pinned in `compose.yaml`. It listens only on `127.0.0.1`, on port 5432 by default, and one setting changes the port for both Compose and the API.

Jira criterion 2, data persists:
- **AC3** Given a saved row, when the database is restarted, or stopped with `docker compose down` and started again, then the row is still there. Only the documented reset, `docker compose down -v`, deletes the data.

Jira criterion 3, credentials are not committed:
- **AC4** Given the tracked files and every commit on this branch, when they are searched, then they contain no real credential. `.env` is ignored by Git, and `.env.example` holds only an obvious placeholder password.
- **AC5** Given no password, or an empty one, when Compose is started, then it stops with a message that names `POSTGRES_PASSWORD` and says to copy `.env.example`.
- **AC6** Given the root `.env`, when the API starts in Development, with the start command or in Visual Studio, then it connects with those values and needs no second copy of the password. Environment variables have priority over `.env`. Outside Development, the API doesn't read `.env`.

Jira criterion 4, health check reports the database:
- **AC7** Given a reachable database and correct credentials, when `GET /health` is called, then it returns 200 with `{"status":"Healthy","checks":{"database":"Healthy"}}`.
- **AC8** Given a database that is stopped, unreachable or not configured, or that rejects the credentials, when the API is started and `GET /health` is called, then the API still starts and returns 503 with both values "Unhealthy". It answers within 3 seconds, even when the database host never replies.
- **AC9** Given a running API, when the database stops and later starts again, then `/health` changes to "Unhealthy" and back to "Healthy" without restarting the API.
- **AC10** Given a failed check, when the response and the log are read, then the response has only the fields in AC7, with no host, user or error text. The API log gives the reason, and never the password.

Tests and documentation:
- **AC11** Given Docker running, when `dotnet test backend` is run, then all tests pass and cover AC6 to AC10 where they can be automated. The tests use a temporary database of the same major version, and never read the developer's `.env` or touch the development data. The build, lint and format checks, and the frontend checks, still pass.
- **AC12** Given the READMEs, when a developer reads them, then they explain the requirements, how to create `.env`, the start, stop and reset commands, each setting with its default, how to change the password or port, the `/health` answers, and that tests need Docker.

## Edge cases
- **Password changed later:** PostgreSQL uses `POSTGRES_PASSWORD` only when the volume is first created. After that, a new value in `.env` makes the login fail. The README gives two ways out: reset, which deletes the data, or `ALTER USER`.
- **`$` in the password:** Compose expands it in `.env`, but the API doesn't, so the two would use different passwords. The README and `.env.example` say to use only letters and digits.
- **Port in use:** a PostgreSQL installed on the PC may already use 5432. The README says to change the port setting.
- **PostgreSQL 18 volume path:** the volume must be mounted at `/var/lib/postgresql`, not at `/var/lib/postgresql/data` as in older images. AC3 must be tested by removing the container, not only by restarting it.
- **Host that never replies:** the default connection timeout could be longer than the web app's 5-second limit, and the page would show "Unavailable" instead of "Unhealthy". The API needs its own shorter limit.
- **Tests run in Development by default:** without care, they would read the developer's `.env` and connect to the development database. AC11 forbids this.
- **Existing tests:** they expect `/health` to return 200 without a database, so they must change.
- **Next major version:** data written by 18 can't be opened directly by a later major version, so changing it needs its own story.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27. Facts checked on 2026-12-27 in the cloud session (Docker 29.10.2, Compose 5.8.1, .NET SDK 10.0.116).

1. **Which PostgreSQL version?** Recommended: 18, with the image `postgres:18`, currently 18.7. The major version is fixed and minor updates are allowed. It has the longest support that AWS lists for RDS, until 28 February 2031. Version 19 has a Docker image, but the AWS release calendar doesn't mention it.
2. **Where do the local credentials live?** Recommended: one `.env` in the repository root, ignored by Git and copied from a committed `.env.example`. Compose reads it, and so does the API, in Development only. Checked: .NET's standard INI configuration provider reads a simple `.env` correctly.
   - Alternative: .NET user-secrets, which is the standard tool, but the password is then stored twice and the copies can differ.
3. **Where does the Compose file live?** Recommended: `compose.yaml` in the root, so the command is short and needs no path. CVRA-22 can extend it.
4. **What does `/health` do without the database?** Recommended: return 503 and name the failed check, as in AC8. The API still starts.
   - Consequence: the web page shows "Unhealthy" until the database is started.
   - Consequence: CVRA-23 must not use `/health` as the liveness probe, because Kubernetes would restart the API whenever the database is down. A separate liveness address belongs there.
5. **Which database do the integration tests use?** Recommended: Testcontainers, which starts a temporary database for each run. Checked: version 4.17.0 started `postgres:18` and connected with Npgsql 10.0.4 in about 8 seconds, including the build.
   - Consequence: `dotnet test backend` needs Docker running.
   - Alternative: the Compose database, but it mixes test and development data.
6. **What does the human check?** Recommended: before merging, on the Windows PC, start the database, the API and the web app, and see "Healthy" on the page. This needs Docker Desktop; whether it is installed isn't known. Agents check the rest in the cloud session.
