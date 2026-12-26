# CVRA-11: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Convra now has an API that runs locally. It has no inventory features, database or sign-in yet.

- One command starts it at `http://localhost:5080`. It needs no database, secret or certificate.
- `GET /health` returns 200 and `{"status":"Healthy"}` while the API is running. It says nothing about a database.
- `GET /openapi/v1.json` returns the OpenAPI document in Development only, and 404 in any other environment. It lists no paths until inventory endpoints exist.
- If the port is in use, the API stops with an "address already in use" error.

## Technical details

| Path | What it is |
|---|---|
| `backend/Convra.slnx` | Solution with the API and both test projects |
| `backend/Directory.Build.props` | Shared settings: .NET 10, nullable types, and C# style rules reported in the build |
| `backend/src/Convra.Api` | The API |
| `backend/tests/Convra.Api.UnitTests` | Business rules and validation. Empty until the first business rule |
| `backend/tests/Convra.Api.IntegrationTests` | Endpoint tests: health, OpenAPI in both environments, and the address setting |

Tests use xUnit v3 through the `xunit.v3.mtp-off` package, because plain `xunit.v3` doesn't work with `dotnet test` on .NET 10 without switching test platform. Coverage uses coverlet and leaves out generated code.

The testing standards are in the Testing section of `docs/workflow.md`.

### Settings

| Variable | Default | Purpose |
|---|---|---|
| `URLS` | `http://localhost:5080` | Listening address |
| `Logging__LogLevel__Default` | `Information` | Log level |
| `ASPNETCORE_ENVIRONMENT` | `Development` with the start command and in Visual Studio, `Production` otherwise | Environment |

## User guide

For developers. Commands run from the repository root and need a .NET 10 SDK.

| Task | Command |
|---|---|
| Start | `dotnet run --project backend/src/Convra.Api` |
| Test | `dotnet test backend` |
| Test with coverage | `dotnet test backend -p:CollectCoverage=true` |
| Check lint and format | `dotnet format backend/Convra.slnx --verify-no-changes` |
| Fix format | `dotnet format backend/Convra.slnx` |

In Visual Studio 2026, open `backend/Convra.slnx` and press Run. No browser page opens; go to `http://localhost:5080/health`.

## Known limits

- `ASPNETCORE_URLS` has no effect, because `appsettings.json` has priority over it. Use `URLS`, including in the container (CVRA-22).
- The start command always uses Development. Add `--no-launch-profile` to run as Production.
- "No test is available" and 0% coverage are expected for `Convra.Api.UnitTests` for now.
- The lint command checks C# files only.
- Nothing runs these checks on pull requests yet (CVRA-15).

## Publishing map

Pages in the Confluence space "Convra", checked on 2026-12-26. Publish only after the merge, and link CVRA-11 and PR #4.

| Page | ID | Action |
|---|---|---|
| CVRA-11: .NET 10 API skeleton | none | **Create** under Features (196754): Behavior, Technical details, Known limits and a test summary |
| Repository guide | 557089 | Update: add the User guide section, and correct any statement that there is no application code |
| Architecture | 65942 | Update: the layout says there is no application code; add the API and its settings |
| Agent development workflow | 458753 | Update: link to the Testing section |
| Release notes | 229573 | Update: add CVRA-11 as merged into develop, not yet released |
| Operations | 458771 | No change: nothing is deployed yet |
