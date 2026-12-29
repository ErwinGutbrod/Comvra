# CVRA-23: documentation

Draft for publishing to Confluence after the merge. The commands, and how to solve problems, are only in [deploy/README.md](../../deploy/README.md).

## Behavior

Convra can now run in a small Kubernetes cluster inside Docker, to check the deployment before AWS. **Kubernetes** runs containers and keeps them running. A **cluster** is the computers that it uses; here, a container plays that part. A **pod** is one running copy of a part of the app.

There are now three ways to run Convra on a computer. The first two didn't change.

| | Daily development | Full app | Kubernetes, new |
|---|---|---|---|
| Use it to | Change the code | Use the app | Check the deployment before AWS |
| It needs | Docker, .NET and Node | Only Docker | Docker, `kubectl` and k3d |
| Address | `http://localhost:5173` | `http://localhost:8080` | `http://localhost:8081` |
| Data | Shared by these two | Shared by these two | **Its own, and it starts empty** |
| Tables | You apply the migrations | The start command applies them | A separate command applies them |

- The three can run at the same time. Nothing done in the cluster changes the data of the other two.
- Only the same computer can open the app or manage the cluster.
- The data stays after stopping the cluster, or losing a pod. **Deleting the cluster, its namespace or its storage deletes the data.**
- The API never creates or changes tables. Until the command for the tables is run, the page opens but the lists show an error.
- If the database stops, the page still opens and shows its error messages. Nothing is restarted, and the app works again when the database returns.
- If the API stops answering, Kubernetes restarts it.
- The API has a new address, `/alive`, which only says that it is running.

The screens, messages, tables and other endpoints didn't change.

## Technical details

| Path | What changed |
|---|---|
| `deploy/cluster.yaml` | New. The cluster `convra`, for k3d: k3s 1.36.8, managed through `127.0.0.1:6550` |
| `deploy/base/` | New. The database, the API, the web app and the Ingress, listed in `kustomization.yaml`, which also sets the namespace `convra` |
| `deploy/migrations.yaml` | New. The Job that creates or updates the tables. It isn't in `base/`, so deploying doesn't run it |
| `backend/src/Convra.Api/Program.cs`, `HealthTests.cs` | `/alive`, and its test |
| `deploy/README.md` | The guide |
| `README.md`, `backend/README.md`, `frontend/README.md` | The third way, `/alive`, and where the settings come from |

There is no migration, no new npm or NuGet package, and no change in the images, `compose.yaml` or `.github/`.

```
Browser -> 127.0.0.1:8081 -> k3d load balancer -> Traefik (Ingress) -> web -> /api -> api -> database
```

- **Ingress:** the rule that lets the browser in. Traefik, which comes with k3s, applies it. It sends every address to `web`, and only `web` removes `/api`.
- **Database:** `postgres:18` in a StatefulSet, with 1 GB of storage, `data-database-0`. A Deployment could start a second PostgreSQL on the same data.
- **Password:** command 3 copies `.env` to the Secret `database`. The Secret also gets the ports of `.env`, but the pods read only the password. No file in Git has it.
- **Security:** no container runs as root, has extra permissions or can write outside `/tmp`. The database also writes in its own folders. Users: API and migrations 1654, database 999, web 101.
- **Copies:** one of each part, so an update interrupts the app for a few seconds.

### GET /alive

It answers 200 with the text `Healthy`, and checks nothing else. It isn't in the OpenAPI document. `/api/alive` reaches it through the web app. `/health` didn't change.

### The images

- The cluster uses the images of CVRA-22, built on the computer and loaded with command 5. There is no registry.
- `imagePullPolicy: Never` stops Kubernetes from looking for them in Docker Hub. If one is missing, the pod says `ErrImageNeverPull`. The cluster downloads `postgres:18` itself.
- Kubernetes doesn't notice a new image with the same name. An update must load it and start new pods.
- **Command 5 uses `--mode direct`. Keep it.** In its default mode, k3d 5.9.0 can fail to load the images and still end with "Successfully imported". The update then ends without an error, with the old version running. It happened once in about 65 runs. With `--mode direct`, a failed load ends with an error.

### The probes

A **probe** is a question that Kubernetes repeats. Each one waits up to 5 seconds for the answer.

| Pod | Probe | Asks | Every | Fails after | Then |
|---|---|---|---|---|---|
| `api` | Startup | `/alive` | 2 s | 60 failures | Restart. The other two wait for it |
| `api` | Liveness | `/alive` | 10 s | 3 failures | Restart |
| `api` | Readiness | `/health` | 5 s | 2 failures | It gets no requests |
| `web` | Liveness | `/` | 10 s | 3 failures | Restart |
| `web` | Readiness | `/` | 5 s | 3 failures | It gets no requests |
| `database` | Readiness | `pg_isready` | 5 s | 3 failures | It gets no requests |

- With the database stopped, `/api/health` gives a 502 from `web`, not the API's 503, because the API gets no requests.
- `/health` is "Healthy" without tables, so the API is then ready although the lists fail.
- The database has no liveness probe: a restart during a slow recovery would only start it over.
- A frozen API was restarted and ready after 66 seconds in the test.

### Addresses that change on the way (AC15)

Traefik changes three unusual forms: `//` becomes `/`, `/a/../b` becomes `/b`, and a literal `;` in the parameters becomes `&`. The human accepted this with the plan, because the web app sends none of them. Everything else reaches the API unchanged, with `/api` removed once.

### Rules for later stories

| Story | Rule |
|---|---|
| Any that changes the PostgreSQL version | Change `deploy/base/database.yaml` too, besides `compose.yaml` and `DatabaseFixture.cs` |
| All that add a setting that the API requires | Add it to `deploy/base/api.yaml` and `deploy/migrations.yaml` too, besides `compose.yaml`. If it is secret, take it from a Secret |
| Any that changes the `POSTGRES_*` settings | Change those two files too, and `deploy/base/database.yaml` for the name of the database or the user |
| All that change `deploy/` | Deploy to the cluster by hand: no check on GitHub tests it |
| All that change `/alive` or the probes | `/alive` must not depend on the database, and `web` must be checked with its own page |
| All that add a pod | Keep `enableServiceLinks: false`, no root, and the read-only disk |
| All that change what `api`, `migrations` or `web` write to disk | They can write only in `/tmp`. The migrations need `DOTNET_BUNDLE_EXTRACT_BASE_DIR` for this |
| CVRA-24 | Put each environment beside `deploy/base/`, with its own namespace, Secret and Ingress host. Two environments with the same address `/` collide |
| CVRA-24 | `web` finds the API in its own namespace by itself. `migrations.yaml` isn't in `base/`: its namespace comes from `-n` in the command |
| CVRA-25 | Give the Job the namespace of each environment |
| CVRA-25 | The Job exists, but a person runs it and reads if it worked. Nothing stops the deployment if it fails. It doesn't repeat a failed migration, and is stopped after 5 minutes |
| CVRA-25 | The update commands restart the API and the web app together. The rule to update the API first is still open |
| CVRA-26 | Replace `imagePullPolicy: Never`, the version `latest` and the Ingress class `traefik` |
| CVRA-26 | With RDS, `deploy/base/database.yaml` isn't used, and `POSTGRES_HOST` changes in `api.yaml` and `migrations.yaml` |

**Older rules that this story completes or replaces:**

| From | Rule | Result |
|---|---|---|
| CVRA-13 | Don't use `/health` as the liveness probe | Done: `/alive` |
| CVRA-13 | Avoid the name `postgres` for a Service, or set `enableServiceLinks: false` | Done, both |
| CVRA-22 | The Ingress must not remove `/api` | Done |
| CVRA-22 | `API_URL` needs the complete name of the API's Service. "Wasn't tested" | Done, and it works |
| CVRA-22 | Set the user of the images as a number | Used: Kubernetes refuses root |
| CVRA-22 | `api` and `migrations` weren't tested with a read-only disk | **No longer true:** both work, `migrations` with the setting above |
| CVRA-22 | The cluster must get the images built on the computer | Done, with command 5 |
| CVRA-22 | For PostgreSQL, change `compose.yaml` and `DatabaseFixture.cs` | **Now incomplete:** also `deploy/base/database.yaml` |
| CVRA-22 | Set a required setting in `compose.yaml` | **Now incomplete:** also the two files in `deploy/` |
| CVRA-22 | `convra-migrations` is a candidate for CVRA-25 | It now runs as a Job, by hand |

## User guide

For developers. Everything is in [deploy/README.md](../../deploy/README.md):

| Task | Section |
|---|---|
| Install k3d and check the rest | [Install](../../deploy/README.md#install) |
| Create, deploy, update, stop, start or delete | [Commands](../../deploy/README.md#commands) |
| Use another port, keeping the data | [Change the port](../../deploy/README.md#change-the-port) |
| Change the password, keeping the data | [Change the password](../../deploy/README.md#change-the-password) |
| See the pods and logs, or stop only the database | [See what happens](../../deploy/README.md#see-what-happens) |
| Something fails | [Solve problems](../../deploy/README.md#solve-problems) |

- **First time:** commands 1 to 10. **Update:** 4, 5, 8, 9, 10, 6, 11 and 7, in that order.
- If command 5 shows `ERRO`, run it again before continuing.
- A running cluster uses about 1 GB of memory. Stop it when you don't need it.
- On Windows, start it again after restarting Docker Desktop or the computer, with `k3d cluster start convra`. The data stays.

## Known limits

- **Windows** was checked by the human on 2026-12-28, with the list at the end of the [spec](spec.md#what-the-human-checks-on-windows-before-merging). Creating the cluster, deploying, using the app, stopping the database, stopping and starting, and deleting worked. Not tried there: an update, changing the port of an existing cluster, and changing the password.
- **On Windows, the cluster doesn't start by itself** after restarting Docker Desktop. Starting it by hand works, and the data stays.
- **Port 8081 can be refused by Windows.** It was on the human's computer, which used another one.
- **The checks on GitHub don't test `deploy/`.** A later change can break it without a warning. Only `/alive` has an automated test.
- After the database returns, "Try again" can fail more than once: up to 3 times in the test, during 1 to 5 seconds.
- There is one environment, with one copy of each part. There is no HTTPS, sign-in or backup, and the app can't be opened from another computer.
- k3d calls the command that changes the port experimental. In the wrong order, the new port doesn't answer; the README says how to repair it.
- The cluster isn't like AWS in everything: the Ingress controller, the storage and the database will be different.

## Test counts

Backend: 368 tests (55 unit and 313 integration), 2 of them new. Frontend: 415. End-to-end: 9. The last two didn't change.

## Publishing map

All 22 pages of the space were read on 2026-12-28. Publish only after the merge, and link CVRA-23 and PR #17. In Confluence, link to the READMEs on develop in GitHub.

**Edit as HTML, and keep the dates:** CVRA-12, CVRA-13, CVRA-14, CVRA-15, CVRA-16, CVRA-21, CVRA-22 and the Release notes. Reading them as Markdown drops their dates. Architecture, the Repository guide, Operations and CVRA-11 have none.

| Page | ID | Action |
|---|---|---|
| CVRA-23: Local Kubernetes cluster | none | **Create** under Features (196754): Behavior, Technical details, Known limits with the result on Windows, and a test summary from `test-report.md` |
| Operations | 458771 | Update; see below |
| Architecture | 65942 | Update; see below |
| Repository guide | 557089 | Update; see below |
| CVRA-22: Container images | 1769473 | Update, HTML; see below |
| CVRA-21: End-to-end tests | 983156 | Update, HTML; see below |
| CVRA-16: Inventory list | 1212418 | Update, HTML; see below |
| CVRA-15: CI pipeline | 1081392 | Update, HTML; see below |
| CVRA-14: Product and inventory data model | 360559 | Update, HTML; see below |
| CVRA-13: Local PostgreSQL | 753699 | Update, HTML; see below |
| CVRA-12: React and Vite frontend | 753665 | Update, HTML; see below |
| CVRA-11: .NET 10 API skeleton | 163893 | Update; see below |
| Release notes | 229573 | Update, HTML: add CVRA-23 first under "Merged into develop, not yet released" |
| User guide | 131092 | No change: "it opens only on a PC that runs it" is still true |
| CVRA-10, CVRA-17, CVRA-18, CVRA-19, CVRA-20 | 196777, 360620, 1376257, 1343511, 1048734 | No change. "Nothing new in `deploy/`" is about those stories, and their rules for CVRA-25 are still true |
| Agent development workflow, Development, Features, Convra (space home) | 458753, 163862, 196754, 65882 | No change. Features only gets the new child page |

**Operations (458771):** its only text, "Environments, deployments, backups and troubleshooting.", stays. Add these sections, without copying the commands:

| Section | Content |
|---|---|
| Environments | Only one exists: the local cluster, on the developer's computer, at `http://localhost:8081`. Development, staging and production come with CVRA-24, and AWS with CVRA-26 |
| Deploy and update | The two orders of the commands, the warning about command 5, and a link to [Commands](../../deploy/README.md#commands) |
| Data and backups | What keeps and what deletes the data. There are no backups |
| Troubleshooting | The probes in short, the 502 of `/api/health`, and links to "See what happens" and "Solve problems" |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | "`deploy/` has no configuration yet." | **Now wrong.** Replace with: CVRA-23 (PR #17) added the local Kubernetes cluster |
| After "Container images" | - | Add "Local cluster": the diagram, the Ingress, the database, the probes and the namespace. Link the new page |
| API | "It has a health endpoint, which checks the database" | Add: and `/alive`, which checks only that the API answers |
| Database | "Locally, Docker Compose runs it from `compose.yaml`" | Add: the local cluster has its own, from `deploy/base/database.yaml` |
| Database | "The start command of the full app also applies them." | Add: in the cluster, a separate command does it |
| Database, rules | The two rows for CVRA-23 | Done. Replace with the rules about `/alive` and about adding a pod |
| Database, rules | "The image `convra-migrations` has a migration bundle, and is a candidate for this step" | It now runs as a Job, `deploy/migrations.yaml`, by hand |
| Web app | "**Not in the Kubernetes Ingress:** the container `web` already removes `/api`, so the Ingress must not", for CVRA-23 | Done. The rule stays |
| Rules for endpoints and screens | "CVRA-16, […] CVRA-21 and CVRA-22 set these rules" | Add CVRA-23 |
| Rules for endpoints and screens | "Set it in `compose.yaml`, in the `environment` that `api` and `migrations` share." | **Now incomplete.** Add `deploy/base/api.yaml` and `deploy/migrations.yaml` |
| Rules for endpoints and screens | "Change `compose.yaml`, which the end-to-end tests also use, and `DatabaseFixture.cs`" | **Now incomplete.** Add `deploy/base/database.yaml` |
| Rules for endpoints and screens | "Change `backend/Dockerfile` and its ignore file, or `compose.yaml`." | For `POSTGRES_*`, add the files in `deploy/` |
| Rules for endpoints and screens | The six rows for CVRA-23 | Done. Remove them. "This is from general knowledge, and wasn't tested" and "`api` and `migrations` weren't tested this way" are **now wrong** |
| Rules for endpoints and screens | - | Add the other rules of this document: `deploy/`, the disk, CVRA-24, CVRA-25 and CVRA-26 |
| Checks on pull requests | "Every pull request to `develop` or `main` runs three checks on GitHub." | Add: none of them tests `deploy/` |

**Repository guide (557089):**

| Section | Outdated text | Change |
|---|---|---|
| Run the full app | "There are two ways to run Convra on your computer. Both can run at the same time, and **they share the data**." | **Now wrong.** There are three. The first two share the data, and the cluster has its own |
| Run the full app | The table with two columns, and "check it as it will be deployed" | Use the table of the root README, with the column "Kubernetes" |
| After "Run the full app" | - | Add "Run the local cluster": the User guide section of this document |
| Run the local database | "Try again; in the list, press "Try again". The first request can find an old, closed connection" | It can fail more than once, for some seconds |
| Create or update the tables | "The start command of the full app also does it; see Run the full app." | Add: the cluster has its own database and its own command |
| Run and check the web app | "In the full app, read its logs; see Run the full app" | Add: in the cluster, see Run the local cluster |
| Checks on pull requests | "runs three checks on GitHub" | Add: none of them tests `deploy/`. After a change there, deploy to the local cluster |
| Keep secrets out | - | Add: the cluster's password comes from `.env` with a command. Never write it in `deploy/` |

**CVRA-22: Container images (1769473):** add a "Changed by CVRA-23" note at the top: the images also run in a local Kubernetes cluster. Link the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "There are now two ways to run Convra on a computer" | Since CVRA-23, three |
| Behavior | "Use the app, or check it as it will be deployed" | Since CVRA-23, the cluster is the way to check the deployment |
| Rules for later stories | The rows about the PostgreSQL version, a required setting and the `POSTGRES_*` settings | Since CVRA-23, also the files in `deploy/` |
| Rules for later stories | The six rows for CVRA-23 | Done. `API_URL` with the complete name, and the read-only disk, are now tested |
| Rules for later stories | "The image `convra-migrations` is a candidate for the migration step." | Since CVRA-23, it runs as a Job, by hand |
| Known limits | "the first request can fail, because the API finds its old connection closed. The next one works." | It can fail more than once, for some seconds |

**CVRA-21: End-to-end tests (983156):** no note at the top.

| Section | Outdated text | Change |
|---|---|---|
| Rules for later stories | "Since CVRA-22, set it in `compose.yaml`, which the tests use." | Since CVRA-23, also in `deploy/base/api.yaml` and `deploy/migrations.yaml` |
| Rules for later stories | "Since CVRA-22, change `compose.yaml` and `DatabaseFixture.cs`." | Since CVRA-23, also `deploy/base/database.yaml` |
| Rules for later stories | "Since CVRA-22, change `backend/Dockerfile` and its ignore file, or `compose.yaml`." | For `POSTGRES_*`, since CVRA-23, also the files in `deploy/` |

**CVRA-16: Inventory list (1212418):** no note at the top. In Known limits, "After the database restarts, the first load can show the error. "Try again" solves it." Add: it can be needed more than once, for some seconds.

**CVRA-15: CI pipeline (1081392):** nothing is wrong. In Known limits, add: since CVRA-23, `deploy/` has the files of the local cluster, and no check tests them.

**CVRA-14: Product and inventory data model (360559):** add a "Changed by CVRA-23" note, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Since CVRA-22, the start command of the full app also applies them." | Add: since CVRA-23, the local cluster has its own command |
| Rules for later stories | "Since CVRA-22, the image `convra-migrations` has the bundle", for CVRA-25 | Add: since CVRA-23, it runs as a Job, by hand |

**CVRA-13: Local PostgreSQL (753699):** add a "Changed by CVRA-23" note: the local cluster has another PostgreSQL 18, with its own data. Link the new page. The two rules for CVRA-23 are done: `/alive`, and a Service named `database` with `enableServiceLinks: false`.

**CVRA-12: React and Vite frontend (753665):** add no note at the top.

| Section | Outdated text | Change |
|---|---|---|
| The /api rule | The row for CVRA-23 | Done |
| Settings | "Since CVRA-22, the end-to-end tests use the one of the image, which comes from `compose.yaml`." | Still true. Add: in the local cluster, it comes from `deploy/base/web.yaml` |

**CVRA-11: .NET 10 API skeleton (163893):** add a "Changed by CVRA-23" note, last in the list of notes: the API has `/alive`. In Behavior, after `GET /health`, add: since CVRA-23, `GET /alive` returns 200 and the text `Healthy` without checking the database, and isn't in the OpenAPI document.

The test counts in the pages of earlier stories are from those stories and stay.
