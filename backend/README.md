# Backend

The Convra API: .NET 10 projects, their tests, and database access and migrations for PostgreSQL.

| Path | Contents |
|---|---|
| `src/Convra.Api` | The API |
| `src/Convra.Api/Data` | Tables, rules and migrations |
| `tests/Convra.Api.UnitTests` | Tests of business rules and validation |
| `tests/Convra.Api.IntegrationTests` | Tests of the endpoints and the database |
| `Directory.Build.props` | Build settings shared by every project |

## Requirements

- A .NET 10 SDK, and access to nuget.org the first time you build.
- Docker with Compose, for the database and the tests, and access to Docker Hub the first time. On Windows, use Docker Desktop.

## Database

PostgreSQL 18 runs in Docker. Run these commands from the repository root; they work in PowerShell and Linux.

| Task | Command |
|---|---|
| Create `.env`, once | `cp .env.example .env`, then replace the password in `.env` |
| Start | `docker compose up -d --wait` |
| Stop, keeping the data | `docker compose down` |
| Reset, **deleting all the data** | `docker compose down -v` |

Use only letters and digits in the password, because Compose and the API read other characters differently.

**Change the port**, for example because another PostgreSQL uses 5432: edit `POSTGRES_PORT` in `.env`, writing only the number, then run the start command and restart the API.

**Change the password:** PostgreSQL reads `POSTGRES_PASSWORD` only when it creates the database, so editing `.env` is not enough. Either reset the database, or keep the data this way:

1. With the database running, run `docker compose exec database psql -U convra -c "ALTER USER convra PASSWORD 'NewPassword'"`, with your new password.
2. Put the same password in `.env` and restart the API.

After the database restarts, the first `/health` request can still answer "Unhealthy", because the API finds that its old connection is closed. The next one is correct.

### Tables

The API doesn't create or change tables. Apply the migrations yourself after you create or reset the database, and after you get code with a new migration. The database must be running. On Windows, stop the API first, because it locks the files that the command builds.

| Task | Command |
|---|---|
| Install the tool and the packages, once per clone and after their versions change | `dotnet tool restore`, then `dotnet restore backend` |
| Apply the migrations | `dotnet ef database update --project backend/src/Convra.Api` |
| Add a migration, after changing the model | `dotnet ef migrations add <Name> --project backend/src/Convra.Api`, then `dotnet format backend/Convra.slnx` |

The commands use the same settings as the API, including `.env`. The first time, the log shows a `fail:` line about `__EFMigrationsHistory`, because that table doesn't exist yet. The command worked if it ends with "Done.".

Don't change a migration that is already in develop; add another one. If you change the model without adding a migration, the tests fail with a message that says so.

## Commands

Run them from the repository root.

| Task | Command |
|---|---|
| Start | `dotnet run --project backend/src/Convra.Api` |
| Test | `dotnet test backend` |
| Test with coverage | `dotnet test backend -p:CollectCoverage=true` |
| Check lint and format | `dotnet format backend/Convra.slnx --verify-no-changes` |
| Fix format | `dotnet format backend/Convra.slnx` |

The tests need Docker running. They start their own temporary database, apply the migrations to it, and never use `.env`, the `POSTGRES_*` variables of your shell or the development data.

`Convra.Api.UnitTests` has no tests until the first business rule is added. Until then, "No test is available" and 0% coverage are expected for that project, and the command still succeeds.

### Visual Studio

You need a version that supports .NET 10 (Visual Studio 2026 or later) with the "ASP.NET and web development" workload. Open `backend/Convra.slnx` and press Run. The API starts at the same address as with the start command. No browser page opens; go to one of the addresses below.

## Endpoints

| Address | Response |
|---|---|
| `http://localhost:5080/health` | 200 `{"status":"Healthy","checks":{"database":"Healthy"}}` when the database answers a query |
| | 503 `{"status":"Unhealthy","checks":{"database":"Unhealthy"}}` after any failure, or no answer in 2 seconds |
| `http://localhost:5080/openapi/v1.json` | The OpenAPI document, in Development only |

The reason for an "Unhealthy" answer is in the API log.

## Settings

Set them as environment variables. In Development, the `POSTGRES_*` values can also come from the `.env` file in the repository root; environment variables have priority over it. Restart the API after a change.

| Variable | Default | Purpose |
|---|---|---|
| `URLS` | `http://localhost:5080` | Listening address |
| `Logging__LogLevel__Default` | `Information` | Log level |
| `ASPNETCORE_ENVIRONMENT` | `Development` with the start command and in Visual Studio, `Production` otherwise | Environment |
| `POSTGRES_PASSWORD` | None | Database password. Without it, `/health` is Unhealthy. |
| `POSTGRES_PORT` | `5432` | Database port, for Compose and the API |
| `POSTGRES_HOST` | `127.0.0.1` | Database server, API only |
| `POSTGRES_DB`, `POSTGRES_USER` | `convra` | Database and user, API only; Compose always uses `convra` |
| `ENV_FILE` | `../../../.env`, from the project folder | File read in Development. The tests use it to avoid the developer's file. |

- The defaults of `URLS` and the log level are in `src/Convra.Api/appsettings.json`.
- Use `URLS`, not `ASPNETCORE_URLS`, which has no effect here because `appsettings.json` has priority over it.
- The start command always uses Development. To run as Production, add `--no-launch-profile`.
