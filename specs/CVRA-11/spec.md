# CVRA-11: Scaffold the .NET 10 API

## User story
As a developer, I want a running .NET 10 API skeleton so that features can be added to it.

## Scope / Out of scope
In scope:
- A .NET 10 Web API with a health endpoint and an OpenAPI document, in `backend/src/`.
- Two xUnit projects in `backend/tests/`: `Convra.Api.UnitTests` and `Convra.Api.IntegrationTests`.
- One command each to start the API, run the tests, and check lint and format.
- A "Testing" section in `docs/workflow.md`.

Out of scope:
- Inventory endpoints; authentication.
- Frontend code, tests and tools, and how the browser reaches the API (CORS or a proxy): CVRA-12.
- PostgreSQL and the health check's database status: CVRA-13.
- Running the checks on pull requests, and the root README guide to them: CVRA-15.
- Container images: CVRA-22.

Backend-dev may normally change only `backend/` and `deploy/`. The plan must list every other file for approval: `docs/workflow.md` (Testing), `README.md` (it says the applications don't exist yet), and `.gitignore` or `.editorconfig` only if the new tools need it.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, starts with one command:
- **AC1** Given a fresh clone, a .NET 10 SDK and access to NuGet, when the one command in `backend/README.md` is run, then the API starts and answers at the documented local address, with no database, secret, certificate or other setup step.
- **AC2** Given the same clone on Windows, when the solution is opened in a Visual Studio version that supports .NET 10 and Run is pressed, then the API starts at the same address as in AC1, with no terminal commands. `backend/README.md` explains this too.

Jira criterion 2, health and OpenAPI:
- **AC3** Given the running API, when `GET /health` is called without credentials, then it returns 200 and a JSON body with an overall status of healthy. It makes no claim about a database.
- **AC4** Given the API in Development, when its documented OpenAPI address is requested, then it returns a valid OpenAPI document naming the Convra API. In Production the same address returns 404 (see Q2).
- **AC5** Given the finished code, when its endpoints are listed, then the template's sample endpoint (weather forecast) is gone.

Jira criterion 3, configuration:
- **AC6** Given a setting with a default in the settings file, such as the log level or listening address, when an environment variable gives another value, then the API uses that value with no code or file change. `backend/README.md` lists the settings and their defaults.
- **AC7** Given all tracked files, when they are searched for credentials, then none are found.

Jira criterion 4, tests:
- **AC8** Given a fresh clone, when the one documented test command is run, then both test projects build, all tests pass, and the command fails if any test fails.
- **AC9** Given `Convra.Api.IntegrationTests`, when it runs, then it covers AC3, AC4 (both environments) and AC6 through HTTP requests to the API, without a separately started server or a fixed port.
- **AC10** Given a test run with coverage, when it finishes, then line coverage is reported, no minimum is enforced, and Git ignores the output files.

Jira criterion 5, lint and format:
- **AC11** Given the finished code, when the one documented lint and format command is run, then it passes and changes no files. When a C# file has wrong formatting, a CRLF line ending, a BOM, or a naming violation, then it fails.
- **AC12** Given every .NET project, when it is built, then `EnforceCodeStyleInBuild` is true and there are no warnings. When an interface without `I` or a private field without `_` is added, then the build reports IDE1006.
- **AC13** Given all tracked text files, including generated `.csproj`, solution and JSON files, when they are inspected, then CVRA-10's AC8 still holds: UTF-8 without BOM, LF, and the `.editorconfig` rules.

Testing standards:
- **AC14** Given `docs/workflow.md`, when someone reads its "Testing" section, then it states:
  - Backend: xUnit, with the API in `backend/src/` and tests in `backend/tests/`. `Convra.Api.UnitTests` covers business rules and validation. `Convra.Api.IntegrationTests` covers endpoints, and the database from CVRA-13 on.
  - Frontend, applied from CVRA-12: Vitest with React Testing Library, with tests next to the component as `Name.test.tsx`. Full flows are covered by CVRA-21.
  - Every acceptance criterion about application behavior that can be automated gets a test (see Q4), and every bug fix gets a test that would have caught the bug.
  - Coverage is reported, with no minimum for now.

## Edge cases
- **Invalid configuration:** no setting is required yet, so the API adds no validation of its own. CVRA-13 adds the first required setting, the database connection, and should define what happens when it is missing.
- **Port in use:** the start command must fail with a visible error, not appear to be running.
- **SDK versions:** any 10.0 SDK must work, because the user's machine and the agents' machine may have different 10.0 releases.
- **Local HTTPS:** a new machine has no trusted development certificate, so AC1 must not depend on one.
- **Empty OpenAPI document:** it may list no paths until inventory endpoints exist. AC4 allows this.
- **Generated files:** templates may add a BOM, CRLF, a nested `.gitignore` or sample code. Format and clean them before the first commit.

## Open questions
Answered; approved by the human on 2026-12-26. Facts checked on 2026-12-26.
1. **Where can the agents build and test the API?** In the cloud session. SDK 10.0.116 installs from Ubuntu's package index and `api.nuget.org` is reachable there. A throwaway API with xUnit tests was restored, built and tested. The human checks only AC2.
2. **Should OpenAPI be available outside Development?** No, and only the JSON document for now, with no browsable page.
3. **What goes in `Convra.Api.UnitTests` now?** The empty project, with no placeholder tests. Checked: `dotnet test` prints "No test is available" for it and still exits with 0.
4. **Does "every criterion that can be automated gets a test" include documentation and repository rules?** No. The rule becomes "every acceptance criterion about application behavior that can be automated gets a test". The tester checks the rest and records the evidence in the test report.
5. **Is Visual Studio with .NET 10 support installed on the human's PC?** The folders for Visual Studio 18 (2026) and .NET SDK 10.0.400 and 10.0.401 are present. Whether the "ASP.NET and web development" workload is installed was not checked; AC2 will show it.
