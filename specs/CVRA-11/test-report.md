# CVRA-11: test report

Run on 2026-12-26, except AC2, in fresh clones of the story branch, on Ubuntu 24.04 with .NET SDK 10.0.116.

Result: all 14 criteria passed. AC2 was checked by the human on their PC, the rest by the tester.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | `dotnet run --project backend/src/Convra.Api` restored, built and started the API at `http://localhost:5080` with no other step |
| AC2 | Pass | On 2026-12-26 the human was asked to open `backend/Convra.slnx` in Visual Studio, press Run and check `/health`, and confirmed that everything works as expected |
| AC3 | Pass | `GET /health` returned 200 and `{"status":"Healthy"}`. Automated in `ApiTests` |
| AC4 | Pass | `/openapi/v1.json` returned 200, OpenAPI 3.1.1, titled "Convra API", in Development; 404 in Production. Automated in `ApiTests` |
| AC5 | Pass | `Program.cs` maps only the two endpoints; `/weatherforecast` returned 404 |
| AC6 | Pass | `URLS` moved the API to port 5099, and `Logging__LogLevel__Default=Error` removed all information lines (4 by default, 0 after). The address is automated in `ApiTests`. The README lists settings and defaults |
| AC7 | Pass | The secret search from CVRA-10 found nothing, and no tracked file is ignored |
| AC8 | Pass | `dotnet test backend` built both projects, 4 tests passed, exit code 0. With one assertion broken, exit code 1 |
| AC9 | Pass | The 4 tests cover AC3, AC4 in both environments and AC6, with no separate server or fixed port |
| AC10 | Pass | `-p:CollectCoverage=true` reported 100% line coverage from the integration tests, with no minimum. `git status` stayed clean |
| AC11 | Pass | The lint command exited 0 on the clean code and changed nothing. It exited 2 for a spacing error, CRLF, a BOM and naming violations |
| AC12 | Pass | A full build gave 0 warnings. An interface without `I` and a private field without `_` both reported IDE1006 |
| AC13 | Pass | All tracked files are UTF-8 without BOM, LF, with a final newline and no trailing whitespace or tabs |
| AC14 | Pass | The Testing section was read against the spec; every point is there |

Edge case, port in use: a second start failed with "address already in use" and a non-zero exit code.

Expected noise: `Convra.Api.UnitTests` has no tests yet, so the test command prints "No test is available" and, with coverage, a warning and 0% for that project.
