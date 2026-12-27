# CVRA-13: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Convra now has a local PostgreSQL database, and the API reports whether it can use it. There are no tables or inventory features yet (CVRA-14).

- Docker Compose starts PostgreSQL 18. It listens only on `127.0.0.1`, on port 5432 by default.
- The data is kept when the database is restarted, or stopped with `docker compose down`. Only the reset, `docker compose down -v`, deletes it.
- The password lives in one `.env` file in the repository root, which Git ignores. Compose and the API both read it. Without a password, Compose stops with an error that says what to do.
- The API starts even when the database is missing, and recovers without a restart when the database returns.

`GET /health` now depends on the database:

| Case | Response |
|---|---|
| The database answers a query | 200 `{"status":"Healthy","checks":{"database":"Healthy"}}` |
| Any failure, or no answer in 2 seconds | 503 `{"status":"Unhealthy","checks":{"database":"Unhealthy"}}` |

The response never says why the check failed; the API log does. The web app's code didn't change: its page shows "Unhealthy" while the database is stopped.

## Technical details

| Path | What it is |
|---|---|
| `compose.yaml` | The database, its volume and its readiness check |
| `.env.example` | Template for `.env`, with a placeholder password |
| `backend/src/Convra.Api/EnvFile.cs` | Reads the root `.env`, in Development only |
| `backend/src/Convra.Api/Database.cs` | Creates the `NpgsqlDataSource` from the settings, and has the health check |
| `backend/tests/Convra.Api.IntegrationTests/DatabaseFixture.cs` | Temporary PostgreSQL 18 for the tests, started with Testcontainers |
| `backend/tests/Convra.Api.IntegrationTests/ApiFactory.cs` | Starts the API for a test, without the developer's `.env` |

The health check has its own 2-second limit, because the web app waits only 5 seconds and Npgsql can take much longer to give up.

### Settings

The API builds its connection from the `POSTGRES_*` settings; there is no connection string to configure. Only `POSTGRES_PASSWORD` has no default. Compose uses only the password and the port from the same `.env`. Environment variables have priority over `.env`, and outside Development the API doesn't read the file.

The full list, with defaults, is in the Settings section of `backend/README.md`.

### Rules for later stories

| Story | Rule |
|---|---|
| All, including CVRA-26 and the AWS database | Use PostgreSQL 18 in every environment. A new major version can't open the old data directly, so changing it needs its own story |
| All | Configure the database only with the `POSTGRES_*` settings. Don't add a separate connection string |
| All backend stories | Start the API in tests with `ApiFactory`, never with `WebApplicationFactory` directly, and put the test class in the `ApiCollection` collection. Otherwise the tests could use the development database |
| CVRA-14 | Give EF Core the existing `NpgsqlDataSource` instead of creating another connection |
| CVRA-15 | Backend tests need a runner with Docker and access to Docker Hub |
| CVRA-23 | Don't use `/health` as the liveness probe: Kubernetes would restart the API whenever the database is down. Add a separate liveness address |
| CVRA-23 | Don't name a Service `postgres`, or set `enableServiceLinks: false`. Otherwise Kubernetes sets `POSTGRES_PORT` to a `tcp://...` value, which the API can't use |

## User guide

For developers. The commands are in [backend/README.md](../../backend/README.md), so they aren't repeated here.

**Requirements:** Docker with Compose, for the database and the backend tests. On Windows, use Docker Desktop.

To see "Healthy" on the page:

1. Create `.env` from `.env.example`, once, and replace the password. Use only letters and digits.
2. Start the database.
3. Start the API, then the web app.
4. Open `http://localhost:5173`.

| Problem | What to do |
|---|---|
| Compose says that `POSTGRES_PASSWORD` is missing | Create `.env`, or set the password in it. Every Compose command needs it, including `down` |
| Port 5432 is in use | Change `POSTGRES_PORT` in `.env`, writing only the number. Start the database again and restart the API |
| The page shows "Unhealthy" | Check that the database is running, then read the reason in the API log |
| The log says that password authentication failed | The password in `.env` changed after the database was created. Follow "Change the password" in `backend/README.md` |
| `/health` is "Unhealthy" just after the database restarts | Try again. The first request can find an old, closed connection |
| The API stops at startup with an error about `.env` | Fix the line that the error shows |
| The backend tests can't start their database | Start Docker |

## Known limits

- **Windows checks are pending the human:** creating `.env` and starting the database in PowerShell with Docker Desktop, starting the API in Visual Studio, and seeing "Healthy" and then "Unhealthy" on the page. Record the result here when publishing.
- **Not tested:** a network that silently drops the connection.
- If a line in `.env` is invalid, the API prints it in the developer's console. If that line is the password without `=`, the password is shown.
- Two PCs can have different minor versions of PostgreSQL 18, until they run `docker compose pull`.
- Nothing runs these checks on pull requests yet (CVRA-15).

## Publishing map

Pages in the Confluence space "Convra", checked on 2026-12-27. Publish only after the merge, and link CVRA-13 and PR #6. In Confluence, link to `backend/README.md` on develop in GitHub.

| Page | ID | Action |
|---|---|---|
| CVRA-13: Local PostgreSQL | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md` |
| Repository guide | 557089 | Update: add "Run the local database" with the User guide section. Under "Run and check the API", say that the tests need Docker. Under "Run and check the web app", add the database to the steps to see "Healthy", and add a row for "Unhealthy" |
| Architecture | 65942 | Update: it says that the API has no database. Add a Database section with the rules for later stories, and add the two root files to the layout |
| CVRA-11: .NET 10 API skeleton | 163893 | Update: it says that the API needs no database or secret, and that `/health` returns only `status` and says nothing about a database. Note that CVRA-13 changed this, and link the new page |
| CVRA-12: React and Vite frontend | 753665 | Update: note that "Healthy" now also needs the database, and that a stopped database shows "Unhealthy" |
| Release notes | 229573 | Update: add CVRA-13 as merged into develop, not yet released |
| CVRA-10: Repository structure and standards | 196777 | No change: the ignore rules already cover `.env` and allow `.env.example` |
| Development | 163862 | No change: it sends readers to the Repository guide |
| User guide | 131092 | No change: it is for using Convra, and there are no inventory features yet |
| Operations | 458771 | No change: nothing is deployed yet |
| Agent development workflow | 458753 | No change: the workflow is the same |
