# CVRA-22: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Convra can now run from container images. An **image** is a package with an app and everything it needs, and a **container** is a running copy of it. A computer with only Docker can start the whole app with one command, without .NET, Node or Visual Studio.

There are now two ways to run Convra on a computer:

| | Daily development, as before | Full app, new |
|---|---|---|
| Use it to | Change the code | Use the app, or check it as it will be deployed |
| It needs | Docker, .NET and Node | Only Docker |
| Database | In Docker | The same one, with the same data |
| API | Visual Studio or `dotnet run`, on port 5080 | In Docker, reached only through the web app |
| Web app | `npm start`, on port 5173 | In Docker, at `http://localhost:8080` |
| Tables | You apply the migrations | The start command applies them |
| A change in the code | Seen at once, or after restarting the API | Seen after running the start command again |

- Both ways can run at the same time. **They share the data:** what you delete in one is deleted in the other.
- The start command also applies missing migrations to the development data. The API itself still never creates or changes tables.
- If a migration fails, the start command ends with an error, and the full app has no API until it is fixed.
- `docker compose up -d --wait` still starts only the database.
- Only the same computer can open the app. It doesn't start by itself with Docker or Windows.
- The end-to-end tests now use the images. Every pull request proves that they build, start and work together.

The screens, messages, endpoints and tables didn't change.

## Technical details

| Path | What changed |
|---|---|
| `backend/Dockerfile`, `backend/Dockerfile.dockerignore` | New. The images of the API and of the migrations |
| `frontend/Dockerfile`, `frontend/.dockerignore` | New. The image of the web app |
| `frontend/nginx/` | New. The settings of the web server, and the script that checks `API_URL` |
| `compose.yaml` | The services `migrations`, `api` and `web`, with the profile `app`. `database` didn't change |
| `.env.example` | `WEB_PORT` |
| `frontend/e2e/globalSetup.ts`, `test.ts`, `errors.e2e.ts` | Start and stop the full app with Compose, instead of the API's process and Vite |
| `frontend/e2e/webServer.e2e.ts` | New. Three tests of the web server |
| `frontend/playwright.config.ts`, `.github/workflows/ci.yml` | Longer time limits. The job `e2e` no longer sets up .NET |
| `README.md`, `backend/README.md`, `frontend/README.md` | How to run the full app, and the new settings |

`frontend/src`, the API's code and `deploy/` didn't change. There is no migration, and no new npm or NuGet package.

### The images

| | `convra-api` | `convra-migrations` | `convra-web` |
|---|---|---|---|
| What it does | Runs the API | Applies the missing migrations, and ends | Sends the built files, and forwards `/api` to the API |
| Dockerfile and final stage | `backend/Dockerfile`, `api` | `backend/Dockerfile`, `migrations` | `frontend/Dockerfile`, `web` |
| Build folder | The repository root, because of `dotnet-tools.json` | The same | `frontend/` |
| Built with | `mcr.microsoft.com/dotnet/sdk:10.0` | The same | `node:26-alpine` |
| Runs on | `mcr.microsoft.com/dotnet/aspnet:10.0` | The same | `nginx:1.30-alpine` |
| User | 1654 | 1654 | 101 |
| Port in the container | 8080 | None | 8080 |

- No image has source code, build tools, tests, `.env` files or passwords.
- The migrations image has a **migration bundle**: a program built by EF Core that does the same as `dotnet ef database update`, without the SDK.
- Compose gives the images these names. They are built on each computer, and aren't published in a registry.

### How the full app starts

```
Browser -> 127.0.0.1:8080 -> web (8080) -> /api -> api (8080) -> database (5432)
```

1. `database` starts, and answers.
2. `migrations` applies what is missing, and ends without an error.
3. `api` starts, and its port accepts connections. This check doesn't use `/health`, which depends on the database.
4. `web` starts. The command ends when `/api/health` answers "Healthy" through it.

### The web server

| Request | Answer |
|---|---|
| `/` | The page, with `Cache-Control: no-cache`, so a normal reload shows a new version |
| A file in `/assets/` | The file, which the browser keeps for a year. Its name changes with its content |
| `/api/...` | The API's answer. `/api` is removed once, and the rest of the address, the method, the body and the parameters don't change |
| Anything else, also `/api` alone | 404, not the page |

- It never sends a request twice. Otherwise, an entry without a serial number could be added twice.
- It looks up the API's address again after 1 second, so it works after the API's container is created again, without a restart.
- It gives up after 3 seconds if it can't connect to the API, because the web app waits 5.
- It accepts bodies of up to 30 MB, more than the API, so that the API gives the answer.
- It writes only in `/tmp`.

### Settings

They are read when the container starts, so a change doesn't need another build.

| Setting | Where | Value |
|---|---|---|
| `WEB_PORT` | `.env` | Port of the full app on the computer. 8080 without it |
| `API_URL` | The container `web` | **Required.** `http://`, a host with letters, digits, points and hyphens, and an optional port from 1 to 65535. No path, final slash, leading zeros in the port or line break. In Compose, `http://api:8080` |
| `POSTGRES_*` | The containers `api` and `migrations` | As in `backend/README.md`. In Compose, the host is `database` and the port is always 5432. `POSTGRES_PORT` in `.env` is only for programs on the computer |

- A missing or wrong `API_URL` stops the container, and its log names the setting. A correct address where nothing answers doesn't stop it.
- This `API_URL` isn't the one of `npm start`, which has a default and also accepts `https://`.
- The API's image runs as Production and never reads `.env`. Compose reads that file, and gives the password to the containers.

### The end-to-end tests

`npm run e2e` now needs Node and Docker, but not .NET:

1. It removes what an earlier run that was cut off left behind.
2. It builds the three images and starts the full app with the same `compose.yaml`, as the project `convra-e2e`. It has its own empty database, a random password and free ports, and doesn't read `.env`.
3. It runs the tests, one at a time. To stop the API, a test removes its container. To start it again, it creates one with another address.
4. It removes its containers, data and images, also after an error or Ctrl+C. Docker keeps the base images and its build cache.

The three new tests check the `/api` rule, the 404 answers, and what the browser keeps.

On GitHub, the job `e2e` has a limit of 8 minutes instead of 6, and the tests one of 6 instead of 4. The names of the checks, the commands and the permissions are the same.

### Rules for later stories

| Story | Rule |
|---|---|
| Any that changes the .NET version | Change `backend/Dockerfile` too, in its three `FROM` lines, besides `Directory.Build.props` and the `global.json` step of the job `backend`. The job `e2e` no longer has a .NET version |
| Any that changes the Node version | Change `frontend/Dockerfile` too, besides `node-version` in the jobs `frontend` and `e2e` |
| Any that changes the PostgreSQL version | Change `compose.yaml` and `DatabaseFixture.cs`. The end-to-end tests use the one of `compose.yaml`: `globalSetup.ts` no longer has a version |
| All that add a setting that the API requires | Set it in `compose.yaml`, in the `environment` that `api` and `migrations` share. The end-to-end tests also get it from there. If its value comes from `.env`, add it to `.env.example`, and give the tests a value in `globalSetup.ts`, because they don't read `.env`. The build of the migrations also starts the API's code: if that fails without the setting, give it a false value there, as with `POSTGRES_PASSWORD` |
| All that add a file or folder that a build needs | The two ignore files list only what enters the build. Add it there, for example `frontend/public/`. Otherwise, the build in Docker fails or lacks the file, although the local build works |
| Any that renames or moves `Convra.Api`, or changes the `POSTGRES_*` settings | Change `backend/Dockerfile` and its ignore file, or `compose.yaml`. `globalSetup.ts` and `test.ts` only have the password, the port and the database user |
| All that add a table | As before: add it to the `TRUNCATE` in `frontend/e2e/test.ts` |
| All that change `compose.yaml` | Keep the profile `app` in every service except `database`. The end-to-end tests use the same file |
| All that change the web server | Run `npm run e2e`. Don't let nginx repeat a request (`proxy_next_upstream off`) |
| Any that needs an `https://` API | The script `10-check-api-url.sh` rejects it. Change it, and check the certificate settings of nginx |
| CVRA-23 | **The container `web` already removes `/api`, so the Ingress must not.** Send all the addresses to `web`, unchanged |
| CVRA-23 | Set `API_URL` to the complete name of the API's Service, such as `http://api.<namespace>.svc.cluster.local:8080`. nginx doesn't complete short names. This is from general knowledge, and wasn't tested |
| CVRA-23 | Don't use `/health`, or `/api/health` through `web`, as a liveness probe: both depend on the database. Add a separate liveness address, as CVRA-13 says. `compose.yaml` only checks the API's port |
| CVRA-23 | The three images set their user as a number, so Kubernetes can check that it isn't root |
| CVRA-23 | `web` works with a read-only disk if `/tmp` can be written. The reviewer tested it. `api` and `migrations` weren't tested this way |
| CVRA-23 | The images aren't in a registry, so the cluster must get the ones built on the computer |
| CVRA-25 | The image `convra-migrations` is a candidate for the migration step. It needs the `POSTGRES_*` settings, applies what is missing, and ends with an error if a migration fails. Running it again is safe. Two at the same time weren't tested |
| CVRA-25 | In Compose, the old API is already stopped when a migration fails. In a deployment, decide whether the old version must keep running |
| CVRA-25 | The end-to-end tests now use this image on an empty database. They don't test a Kubernetes Job, or a migration on existing data |
| CVRA-26 | If S3 and CloudFront replace `web`, they must do the same: remove `/api` once, give 404 for missing files, never repeat a request that saves, and keep the two `Cache-Control` values |
| CVRA-26 | The base images get security updates only when they are downloaded again, with `build --pull` |

**Older rules that this story completes or replaces:**

| From | Rule | Result |
|---|---|---|
| CVRA-11 | Use `URLS`, not `ASPNETCORE_URLS`, in the container | Done |
| CVRA-12 | The web server in the container applies the `/api` rule, with the address set at the start | Done |
| CVRA-12 | In CVRA-23, the rule applies in the Ingress | **Replaced:** `web` applies it, and the Ingress must not |
| CVRA-14 | In CVRA-25, use a migration bundle or similar | The bundle now exists, in `convra-migrations` |
| CVRA-21 | Decide whether the tests use the built app | Done: they use the images |
| CVRA-21 | Set a required setting in `globalSetup.ts` | **Replaced** by `compose.yaml` |
| CVRA-21 | For .NET, change the job `e2e` and the error text in `globalSetup.ts` | **No longer true:** neither has a .NET version |
| CVRA-21 | For PostgreSQL, change the image and `--tmpfs` in `globalSetup.ts` | **No longer true:** neither is there |
| CVRA-21 | The clean-up commands in `frontend/README.md` have the API's name | **No longer true:** there is one command, without it |
| CVRA-21 | The tests apply the migrations with `dotnet ef` | **No longer true:** they use the migrations image |

## User guide

For developers, and for anyone who runs Convra on their computer. The screens are the same.

You need Docker with Compose, and internet the first time. On Windows, use Docker Desktop. The commands run from the repository root, and are the same in PowerShell and Linux.

| Task | Command |
|---|---|
| Create `.env`, once | `cp .env.example .env`, then replace the password in it, using only letters and digits |
| Start, or update after a change in the code | `docker compose --profile app up -d --build --wait` |
| Stop, keeping the data | `docker compose --profile app down` |
| Stop, but leave the database running | `docker compose --profile app rm --stop --force web api migrations` |
| Reset, **deleting all the data** | `docker compose --profile app down -v` |
| Read a log | `docker compose --profile app logs migrations`, or `api` or `web` |
| Build with the newest base images | `docker compose --profile app build --pull`, then the start command |

If you already have a `.env`, keep it. When the start command ends, open `http://localhost:8080`. The first start is slower, because it downloads and builds everything.

**Always use `--profile app`.** A plain `docker compose down` removes the database and leaves the rest of the full app running.

| Problem | What to do |
|---|---|
| The start command says that `migrations` failed | Read its log. The API doesn't start until it is solved |
| That log says "password authentication failed" | The password in `.env` isn't the one of the database. See "Change the password" in [backend/README.md](../../backend/README.md#database) |
| Port 8080 is in use, or Windows refuses it | Set `WEB_PORT` in `.env`, writing only the number, and run the start command again. An older `.env` doesn't have that line: add it |
| Port 5432 is in use, or Windows refuses it | Do the same with `POSTGRES_PORT` |
| After a plain `docker compose down`, the app shows errors | Run the start command again. If the list still shows an error, press "Try again" |
| A change in the code doesn't appear | Run the start command again: the images don't update by themselves |
| The logs of `api` and `migrations` say that `libgssapi_krb5.so.2` can't be loaded | Nothing. It is expected |
| The end-to-end tests say "Docker is needed." | Install or start Docker, and run them again |
| The end-to-end tests can't start the app | Read the logs of the containers, above the error |
| A run of the end-to-end tests was cut off | Run them again: it works. To clean up by hand, see [End-to-end tests](../../frontend/README.md#end-to-end-tests) |

## Known limits

- **Windows: not checked yet.** Everything was tested on Linux. The human's check, with the steps at the end of the [spec](spec.md), is pending. *(When it is done, update only this point: the rest of this document doesn't mention its result.)*
- **Monthly limit:** a run now uses 7 billed minutes, so the 2,000 free minutes are enough for about 285 runs per month. Before, it was 6 minutes and about 330 runs. Measured on the first run of PR #16:

  | Check | Time | Billed minutes |
  |---|---|---|
  | `frontend` | 40 seconds | 1 |
  | `backend` | 2 minutes 7 seconds | 3 |
  | `e2e` | 2 minutes 3 seconds | 3 |

- **`API_URL`:** the check looks at the format, not at whether the host can exist. `http://-` and `http://..` aren't valid, but the container starts with them. The full app isn't affected, because Compose sets the address.
- After a plain `docker compose down` and a new start, the first request can fail, because the API finds its old connection closed. The next one works.
- While the start command updates the app, there is a moment without API.
- `nginx:1.30` stops getting updates when a newer stable version comes out. Someone must then change it in `frontend/Dockerfile`.
- The start command doesn't look for newer base images. `build --pull` and `docker image prune` are in the README, but weren't run.
- There is no HTTPS or sign-in, and the app can't be opened from another computer.
- The end-to-end tests take longer after a change in the code, because they build the images again. Only Chromium is tested, and two runs at once on the same computer aren't supported.

## Test counts

End-to-end: 9 tests, 3 of them new. Frontend: 415 tests. Backend: 366 tests (55 unit and 311 integration). The last two didn't change.

## Publishing map

All the pages of the space were read on 2026-12-28. Publish only after the merge, and link CVRA-22 and PR #16. In Confluence, link to the READMEs on develop in GitHub. Before publishing, update the point about Windows in Known limits.

**Edit as HTML, and keep the dates:** CVRA-12, CVRA-13, CVRA-14, CVRA-15, CVRA-21 and the Release notes. Reading them as Markdown drops their dates. Architecture, the Repository guide and CVRA-11 have no such dates.

| Page | ID | Action |
|---|---|---|
| CVRA-22: Container images | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary from the final `test-report.md` |
| Architecture | 65942 | Update; see below |
| Repository guide | 557089 | Update; see below |
| CVRA-21: End-to-end tests | 983156 | Update, HTML; see below |
| CVRA-15: CI pipeline | 1081392 | Update, HTML; see below |
| CVRA-14: Product and inventory data model | 360559 | Update, HTML; see below |
| CVRA-13: Local PostgreSQL | 753699 | Update, HTML; see below |
| CVRA-12: React and Vite frontend | 753665 | Update, HTML; see below |
| CVRA-11: .NET 10 API skeleton | 163893 | Update; see below |
| Release notes | 229573 | Update, HTML: add CVRA-22 first under "Merged into develop, not yet released" |
| User guide | 131092 | No change: it is for using Convra. "it opens only on a PC that runs it" is still true |
| Operations | 458771 | No change: nothing is deployed. It has only its introduction. CVRA-23 and later will fill it |
| CVRA-10, CVRA-16, CVRA-17, CVRA-18, CVRA-19, CVRA-20 | 196777, 1212418, 360620, 1376257, 1343511, 1048734 | No change: nothing in them is about how the app is packaged, and their rules for CVRA-25 are still true |
| Agent development workflow, Development, Features, Convra (space home) | 458753, 163862, 196754, 65882 | No change. Features only gets the new child page |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with "CVRA-21 (PR #15) added the end-to-end tests." | Add CVRA-22 with PR #16. "`deploy/` has no configuration yet." is still true |
| Repository layout | "Local PostgreSQL database", for `compose.yaml` | Add: and the full app |
| Repository layout | "Template for the local database settings", for `.env.example` | Template for the local settings |
| After "Repository layout" | - | Add "Container images", with the table of the images and the order of the start. Link the new page |
| Database | "Migrations are applied with a command, never by the API" | Add: the start command of the full app also applies them |
| Database, rules | "Backend tests and end-to-end tests need a runner with Docker and access to Docker Hub" | Add: `e2e` also needs Microsoft's registry, `mcr.microsoft.com` |
| Database, rules | "The published API doesn't contain the tool, so use a migration bundle or similar" | The image `convra-migrations` has the bundle, and is a candidate |
| Web app | "Locally, Vite's development server applies this rule, and `API_URL` sets the destination." | Add: in the image, nginx applies it, with its own `API_URL` |
| Web app | The row for CVRA-22 | Done |
| Web app | "The Kubernetes Ingress", for CVRA-23 | **Now wrong.** The container `web` removes `/api`, so the Ingress must not |
| Rules for endpoints and screens | "Set it in `frontend/e2e/globalSetup.ts`. The end-to-end tests run the API as Production, without `.env`" | Replace with the rule about `compose.yaml` |
| Rules for endpoints and screens | "Change the image in `frontend/e2e/globalSetup.ts` too, and check the folder in `--tmpfs`" | **Now wrong.** Change `compose.yaml` and `DatabaseFixture.cs` |
| Rules for endpoints and screens | "Change `globalSetup.ts` and `test.ts` in `frontend/e2e/`. The clean-up commands in `frontend/README.md` also have the API's name" | Replace with the rule of this document |
| Rules for endpoints and screens | The row for CVRA-22 | Done. Remove it |
| Rules for endpoints and screens | "The end-to-end tests apply the migrations with `dotnet ef`, so they don't test the migration Job or bundle" | **Now wrong.** They use the migrations image, but don't test a Job |
| Rules for endpoints and screens | - | Add the other rules of this document: ignore files, profile, web server, `https://`, CVRA-23, CVRA-25 and CVRA-26. Name CVRA-22 in the first sentence |
| Checks on pull requests | "`e2e` tests the whole app in a browser" | Add: started from its images |
| Checks on pull requests | "Each one is in two jobs: its own and `e2e`. For .NET, also change the error text in `frontend/e2e/globalSetup.ts`" | **Now wrong.** Node is in two jobs and `frontend/Dockerfile`. .NET is in the job `backend` and `backend/Dockerfile` |

**Repository guide (557089):**

| Section | Outdated text | Change |
|---|---|---|
| Where things go | - | Add a row: container images, in `backend/Dockerfile`, `frontend/Dockerfile` and `frontend/nginx/`; the full app, in `compose.yaml` |
| After "Create a branch, commit or pull request" | - | Add "Run the full app", with the table of the two ways and the User guide section of this document, without its rows about the end-to-end tests |
| Run the local database | "The commands, including how to stop or reset the database" | Add: if the full app is running, use its own commands |
| Create or update the tables | "Repeat step 4 after you create or reset the database, and after you get code with a new migration." | Add: the start command of the full app also does it |
| Run and check the web app | "Run the end-to-end tests, which need Docker and the .NET 10 SDK" | Only Docker |
| Run and check the web app | The row "The page shows "The products could not be loaded."…" | Add: in the full app, read its logs; see Run the full app |
| Run the end-to-end tests | "They start their own database, API and web app" | They build the images, and start the full app from them, with an empty database |
| Run the end-to-end tests | "You need Node, the .NET 10 SDK, and Docker running." | Node, and Docker running |
| Run the end-to-end tests | "it downloads the browser and the database image" | The browser and the base images. After a change in the code, it builds the images again |
| Run the end-to-end tests | "Docker is needed." or "The .NET 10 SDK is needed." | Only the first one exists |
| Run the end-to-end tests | "The API didn't start.", with "Read the API's log, below the message" | This message no longer exists. If the app doesn't start, the logs of the containers are above the error |
| Run the end-to-end tests, and Checks on pull requests | "Docker Hub or a package or browser server didn't answer", "Docker Hub, a package server or the browser's server didn't answer" | Add Microsoft's registry |

**CVRA-21: End-to-end tests (983156):** add a "Changed by CVRA-22" note at the top: the tests use the images, need no .NET, and there are nine. Link the new page. The test summary, and the measured times as those of PR #15, stay.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Six end-to-end tests" and the table of files | Since CVRA-22, nine. Add `webServer.e2e.ts` |
| Behavior | "Each run uses its own empty database, API and web app" | Still true. Since CVRA-22, they start from the images |
| How a run works | The six steps, with `dotnet ef database update` and "Vite's development server" | Say that they describe the tests before CVRA-22, and link the new page |
| How a run works | "On GitHub, also 4 minutes for all the tests" | Since CVRA-22, 6 |
| The check on GitHub | "with Node 26 and the .NET 10 SDK", and "6 minutes" | Since CVRA-22, only Node 26 and Docker, and 8 minutes |
| Rules for later stories | The rows about a required setting, the .NET or Node version, the PostgreSQL version, renaming `Convra.Api`, CVRA-22 and CVRA-25 | Replaced or done, as in "Older rules" of this document |
| Known limits | "a run now uses 6 billed minutes, so the 2,000 free minutes are enough for about 330 runs per month" | Since CVRA-22, 7 minutes and about 285 runs |
| Known limits | "The tests use the development server. A problem that exists only in the built files isn't found" | **No longer true** |
| Known limits | "If a run is killed, its API stays running until it is ended by hand or the computer restarts." | Since CVRA-22, its containers, data and images stay until the next run, which removes them |
| Known limits | "and the PowerShell clean-up command", in the point about Windows | That command no longer exists |

**CVRA-15: CI pipeline (1081392):** add a "Changed by CVRA-22" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Technical details | "6 minutes", for `e2e` | Since CVRA-22, 8 |
| Technical details | "`e2e` uses Node 26 and the .NET 10 SDK." | Since CVRA-22, only Node 26. .NET is in the images |
| Technical details | "Since CVRA-21, `e2e` does too." | Since CVRA-22, it builds and starts the full app with Docker |
| Rules for later stories | "Since CVRA-21, each one is in two jobs: its own and `e2e`" | **Now wrong for .NET.** See the change in Architecture |
| Known limits | "Since CVRA-21, a run uses 6 minutes, so that is about 330 runs per month" | **Now wrong.** Since CVRA-22, 7 minutes, or about 285 runs, with the times of this document |

**CVRA-14: Product and inventory data model (360559):** add a "Changed by CVRA-22" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "The API never creates or changes tables. A developer applies the migrations with a command." | Still true. Add: since CVRA-22, the start command of the full app also applies them |
| Rules for later stories | "The published API doesn't contain the tool, so use a migration bundle or similar", for CVRA-25 | Since CVRA-22, the image `convra-migrations` has the bundle |
| Known limits | "**Not tested:** Visual Studio, undoing the migration, and a migration bundle." | Since CVRA-22, the bundle is tested: empty database, nothing to apply, a new migration and one that fails |

**CVRA-13: Local PostgreSQL (753699):** add a "Changed by CVRA-22" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "stopped with `docker compose down`. Only the reset, `docker compose down -v`, deletes it." | Add: since CVRA-22, if the full app is running, use its own commands with `--profile app`. Its reset also deletes the data |
| Technical details | "The database, its volume and its readiness check", for `compose.yaml` | Since CVRA-22, also the full app |
| Settings | "Compose uses only the password and the port from the same `.env`." | Since CVRA-22, also `WEB_PORT`. Between containers, the port is always 5432 |

The two rules for CVRA-23 are still true.

**CVRA-12: React and Vite frontend (753665):** add a "Changed by CVRA-22" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| The /api rule | "Locally, Vite's development server applies the rule. […] whatever serves them must apply it too." | Add: since CVRA-22, nginx does it in the image |
| The /api rule | The row for CVRA-22 | Done |
| The /api rule | "The Kubernetes Ingress", for CVRA-23 | **Now wrong.** The container `web` removes `/api`, so the Ingress must not |
| Settings | "Where the development server forwards `/api` requests", for `API_URL` | Add: since CVRA-22, the image has a setting with the same name and other rules: required, and only `http://` |
| Settings | "Since CVRA-21, the end-to-end tests set their own value." | Since CVRA-22, it comes from `compose.yaml` |

**CVRA-11: .NET 10 API skeleton (163893):** add a "Changed by CVRA-22" note, last in the list of notes, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Settings | "`http://localhost:5080`", for `URLS` | Add: in the image, `http://+:8080` |
| Known limits | "Use `URLS`, including in the container (CVRA-22)." | Done by CVRA-22 |

The test counts in the pages of earlier stories are from those stories and stay.
