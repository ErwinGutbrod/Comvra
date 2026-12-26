# Backend

The Convra API: .NET 10 projects, their tests, and database access and migrations for PostgreSQL.

| Path | Contents |
|---|---|
| `src/Convra.Api` | The API |
| `tests/Convra.Api.UnitTests` | Tests of business rules and validation |
| `tests/Convra.Api.IntegrationTests` | Tests of the endpoints |
| `Directory.Build.props` | Build settings shared by every project |

## Requirements

A .NET 10 SDK, and access to nuget.org the first time you build.

## Commands

Run them from the repository root.

| Task | Command |
|---|---|
| Start | `dotnet run --project backend/src/Convra.Api` |
| Test | `dotnet test backend` |
| Test with coverage | `dotnet test backend -p:CollectCoverage=true` |
| Check lint and format | `dotnet format backend/Convra.slnx --verify-no-changes` |
| Fix format | `dotnet format backend/Convra.slnx` |

`Convra.Api.UnitTests` has no tests until the first business rule is added. Until then, "No test is available" and 0% coverage are expected for that project, and the command still succeeds.

### Visual Studio

You need a version that supports .NET 10 (Visual Studio 2026 or later) with the "ASP.NET and web development" workload. Open `backend/Convra.slnx` and press Run. The API starts at the same address as with the start command. No browser page opens; go to one of the addresses below.

## Endpoints

| Address | Response |
|---|---|
| `http://localhost:5080/health` | `{"status":"Healthy"}` when the API is running |
| `http://localhost:5080/openapi/v1.json` | The OpenAPI document, in Development only |

## Settings

Defaults are in `src/Convra.Api/appsettings.json`. An environment variable overrides them without changing a file.

| Variable | Default | Purpose |
|---|---|---|
| `URLS` | `http://localhost:5080` | Listening address |
| `Logging__LogLevel__Default` | `Information` | Log level |
| `ASPNETCORE_ENVIRONMENT` | `Development` with the start command and in Visual Studio, `Production` otherwise | Environment |

- Use `URLS`, not `ASPNETCORE_URLS`, which has no effect here because `appsettings.json` has priority over it.
- The start command always uses Development. To run as Production, add `--no-launch-profile`.
