# COMVRA

COMVRA is an inventory management web app: a React frontend, a .NET API and a PostgreSQL database, deployed with Kubernetes. It is built to run locally first; AWS is the final stage.

There are three ways to run it on your computer:

| | Daily development | Full app | Kubernetes |
|---|---|---|---|
| Use it to | Change the code | Use the app, or check the images that will be deployed | Check the deployment before AWS |
| It needs | Docker, .NET and Node | Only Docker | Docker, `kubectl` and k3d |
| Database | In Docker | The same one, with the same data | Its own, with its own data |
| API | Visual Studio or `dotnet run`, on port 5080 | In Docker, reached only through the web app | In the cluster, reached only through the web app |
| Web app | `npm start`, on port 5173 | In Docker, on port 8080 | In the cluster, on port 8081 |
| Tables | You apply the migrations | The start command applies them | A separate command applies them |
| A change in the code | Seen at once, or after restarting the API | Seen after running the start command again | Seen after running the update commands |

For daily development, start the database, the API and the web app in that order: see [backend/README.md](backend/README.md) for the database and the API, and [frontend/README.md](frontend/README.md) for the web app. For the full app, see the next section. For Kubernetes, see [deploy/README.md](deploy/README.md). All three can run at the same time.

If your computer has the old version, called Convra, follow [Move to the new name](docs/rename-to-comvra.md) once.

## Run the full app

You need Docker with Compose, and internet access the first time. On Windows, use Docker Desktop. Run these commands from the repository root; they work in PowerShell and Linux.

| Task | Command |
|---|---|
| Create `.env`, once | `cp .env.example .env`, then replace the password in `.env`, using only letters and digits |
| Start, or update after a change in the code | `docker compose --profile app up -d --build --wait` |
| Stop, keeping the data | `docker compose --profile app down` |
| Stop, but leave the database running | `docker compose --profile app rm --stop --force web api migrations` |
| Reset, **deleting all the data** | `docker compose --profile app down -v` |

If you already have a `.env` for daily development, keep it. When the start command ends, open `http://localhost:8080`. The first start is slower, because it downloads and builds everything.

- **The data is shared with daily development.** What you change or delete in one is changed or deleted in the other, and the start command also applies missing migrations to it. **The update to CVRA-35 deletes the price of each entry:** to keep them, first follow [Keep the prices of the entries](backend/README.md#keep-the-prices-of-the-entries).
- **The stop and reset commands also stop the database.** If you are developing at the same time, use the command that leaves it running.
- **A plain `docker compose down` isn't enough:** it removes the database and leaves the rest of the full app running. Always use `--profile app`. To recover, run the start command again. If the list then shows an error, press "Probar de nuevo".

**Change the port**, for example because 8080 is in use or Windows refuses it: set `WEB_PORT` in `.env`, writing only the number, and run the start command again. An older `.env` doesn't have that line; add it.

### Solve problems

If the start command fails, or the app shows an error, read the logs:

| Log | Command |
|---|---|
| Creating or updating the tables | `docker compose --profile app logs migrations` |
| API | `docker compose --profile app logs api` |
| Web app | `docker compose --profile app logs web` |

- **`migrations` failed:** its log has the reason, and the API doesn't start until it is solved. If it says "password authentication failed", the password in `.env` isn't the one of the database: see "Change the password" in [backend/README.md](backend/README.md#database).
- **The port is refused or already in use:** if it is 8080, change `WEB_PORT`. If it is 5432, change `POSTGRES_PORT`.

### Update the base images

The start command doesn't look for newer versions of the images that COMVRA is built on, such as .NET and nginx. To get their security updates, run these commands from time to time:

| Task | Command |
|---|---|
| Build with the newest base images | `docker compose --profile app build --pull`, then the start command |
| Remove old images | `docker image prune`. It removes the images without a name of all your projects, not only COMVRA |

## Repository layout

| Path | Contents |
|---|---|
| [frontend/](frontend/README.md) | React, Vite and TypeScript web app |
| [backend/](backend/README.md) | .NET 10 API and its tests |
| [deploy/](deploy/README.md) | Kubernetes configuration, and how to run it on your computer |
| [docs/](docs/workflow.md) | Development workflow and conventions |
| `specs/` | Specification, plan and test report of each story |
| `.github/workflows/` | Checks that run on every pull request |
| `.claude/` | Agents and skills used by the workflow |
| `compose.yaml` | Local PostgreSQL database, and the full app |
| `.env.example` | Template for the local settings |
| `dotnet-tools.json` | Version of the database migration tool |

## Checks

Every pull request to `develop` or `main` runs three checks on GitHub: `frontend`, `backend` and `e2e`, which tests the whole app in a browser. A failing check is a warning: it doesn't block the merge. Fix it before merging.

To run the same checks locally, use these commands in this order:

| Check | Folder | Commands |
|---|---|---|
| `frontend` | `frontend/` | `npm ci`, `npm run check`, `npm run build`, `npm test` |
| `backend` | Repository root | `dotnet format backend/Comvra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |
| `e2e` | `frontend/` | `npm ci`, `npm run e2e` |

See the requirements in [frontend/README.md](frontend/README.md#requirements) and [backend/README.md](backend/README.md#requirements). The `backend` and `e2e` tests need Docker running. For what `e2e` needs, and how to see why it failed, see [End-to-end tests](frontend/README.md#end-to-end-tests).

## Contributing

- [Development workflow](docs/workflow.md): how a story goes from specification to merge.
- [Conventions](docs/workflow.md#conventions): branch names, commit messages and pull requests.

Formatting rules are in `.editorconfig`, which most editors apply automatically or through a plugin. Never commit secrets: keep local values in `.env` files, which Git ignores, and commit only `.env.example` files with placeholder values.
