# Convra

Convra is an inventory management web app: a React frontend, a .NET API and a PostgreSQL database, deployed with Kubernetes. It is built to run locally first; AWS is the final stage.

The database, the API and the web app run locally. Start them in that order: see [backend/README.md](backend/README.md) for the database and the API, and [frontend/README.md](frontend/README.md) for the web app.

## Repository layout

| Path | Contents |
|---|---|
| [frontend/](frontend/README.md) | React, Vite and TypeScript web app |
| [backend/](backend/README.md) | .NET 10 API and its tests |
| [deploy/](deploy/README.md) | Kubernetes configuration |
| [docs/](docs/workflow.md) | Development workflow and conventions |
| `specs/` | Specification, plan and test report of each story |
| `.github/workflows/` | Checks that run on every pull request |
| `.claude/` | Agents and skills used by the workflow |
| `compose.yaml` | Local PostgreSQL database |
| `.env.example` | Template for the local database settings |
| `dotnet-tools.json` | Version of the database migration tool |

## Checks

Every pull request to `develop` or `main` runs three checks on GitHub: `frontend`, `backend` and `e2e`, which tests the whole app in a browser. A failing check is a warning: it doesn't block the merge. Fix it before merging.

To run the same checks locally, use these commands in this order:

| Check | Folder | Commands |
|---|---|---|
| `frontend` | `frontend/` | `npm ci`, `npm run check`, `npm run build`, `npm test` |
| `backend` | Repository root | `dotnet format backend/Convra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |
| `e2e` | `frontend/` | `npm ci`, `npm run e2e` |

See the requirements in [frontend/README.md](frontend/README.md#requirements) and [backend/README.md](backend/README.md#requirements). The `backend` and `e2e` tests need Docker running. For what `e2e` needs, and how to see why it failed, see [End-to-end tests](frontend/README.md#end-to-end-tests).

## Contributing

- [Development workflow](docs/workflow.md): how a story goes from specification to merge.
- [Conventions](docs/workflow.md#conventions): branch names, commit messages and pull requests.

Formatting rules are in `.editorconfig`, which most editors apply automatically or through a plugin. Never commit secrets: keep local values in `.env` files, which Git ignores, and commit only `.env.example` files with placeholder values.
