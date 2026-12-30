# CVRA-33: plan

## What you approve

1. **A mechanical rename in 59 files**, with no change in behavior. It was tried in a copy: the old name stays in one place only, the space key in `CLAUDE.md`.
2. **Two commits for the names:** first the moves, then the texts. Git then follows the history of each file. The first one alone doesn't build. Merge with a merge commit, as always, not squash.
3. **An exception to the agent limits:** `backend-dev` also changes the files outside `backend/`, `deploy/` and `frontend/`. They are `README.md`, `compose.yaml`, `.github/workflows/ci.yml`, the new `docs/rename-to-comvra.md`, and exactly these lines of the workflow files:

   | File and line | Today | New |
   |---|---|---|
   | `CLAUDE.md` 1 | `# Convra` | `# COMVRA` |
   | `CLAUDE.md` 6 | `space "Convra"` | `space "COMVRA", key "Convra"` |
   | `.claude/agents/doc-writer.md` 7 | `Search the Convra space` | `Search the COMVRA space` |
   | `docs/workflow.md` 1 | `# Convra development workflow` | `# COMVRA development workflow` |
   | `docs/workflow.md` 49 and 50 | `Convra.Api.UnitTests`, `Convra.Api.IntegrationTests` | `Comvra.Api.UnitTests`, `Comvra.Api.IntegrationTests` |

**Please notice:**

- **`CLAUDE.md` line 6 gets two more words, `key "Convra"`.** The spec allows the key there, but today the line doesn't say whether it is the name or the key. I recommend adding it, because agents may need the key to find the space. The alternative is only `space "COMVRA"`.
- **After the rename, `dotnet restore backend` is needed once** before applying the migrations, because the project folders are new. Without it, the command fails. The guide has it.
- **Rename the Confluence space just before the merge**, as the spec says.

There are no other deviations from the spec.

## Approach

All the forms have six letters, so the Markdown tables and the line lengths don't change.

| Form | New | Where |
|---|---|---|
| `Convra` in `Convra.Api`, `Convra.slnx`, `ConvraDbContext` | `Comvra` | Names of files and folders, C#, `.csproj`, `.slnx`, `launchSettings.json`, Dockerfile, CI, and commands and paths in guides |
| `Convra` in prose and visible text | `COMVRA` | See below |
| `convra` | `comvra` | Compose, `deploy/`, database, images, npm, temporary folders, and commands in guides |

**A blind replace is wrong here:**

| Place | Right |
|---|---|
| `Program.cs` 32 and `ApiTests.cs` 22 | `COMVRA API`, although they are C# |
| `index.html` 7 and `App.tsx` 17 | `COMVRA` |
| READMEs and `docs/workflow.md` | Both forms: prose has `COMVRA`; paths have `Comvra`. No line mixes them |
| `CLAUDE.md` 6 | The key stays `Convra` |
| Migration `20261227060727_CreateProductsAndInventoryEntries` | The two file names and the id in `[Migration(...)]` don't change. Inside, only the namespaces, `ConvraDbContext` and the entity names, such as `"Convra.Api.Data.Product"` |
| `package-lock.json` 2 and 7 | Only the two names. Don't run `npm install`, which could change versions |
| `specs/` | Nothing |

The order of the `using` lines doesn't change: `dotnet format` found nothing to fix.

## API contract and data changes

- No endpoint, port, setting or table changes. Only the title of the OpenAPI document does: `COMVRA API`.
- The default database and user are now `comvra`, so a new, empty volume is created: `comvra_database-data`. The old one, `convra_database-data`, isn't touched.
- No new migration.

## Backend / deploy tasks

For `backend-dev`, from the repository root, in bash. It goes first.

**1. Move, and commit** as `CVRA-33: Move the backend files to the new name`:

```
git mv backend/Convra.slnx backend/Comvra.slnx
git mv backend/src/Convra.Api backend/src/Comvra.Api
cd backend/src/Comvra.Api
git mv Convra.Api.csproj Comvra.Api.csproj
git mv Data/ConvraDbContext.cs Data/ComvraDbContext.cs
git mv Data/Migrations/ConvraDbContextModelSnapshot.cs Data/Migrations/ComvraDbContextModelSnapshot.cs
cd ../../..
for t in UnitTests IntegrationTests; do
  git mv backend/tests/Convra.Api.$t backend/tests/Comvra.Api.$t
  git mv backend/tests/Comvra.Api.$t/Convra.Api.$t.csproj backend/tests/Comvra.Api.$t/Comvra.Api.$t.csproj
done
```

**2. Replace the text, in this order, and commit** as `CVRA-33: Use the new name in the backend, deployment and guides`:

```
sed -i 's/Convra API/COMVRA API/' backend/src/Comvra.Api/Program.cs backend/tests/Comvra.Api.IntegrationTests/ApiTests.cs
sed -i '1s/Convra/COMVRA/; 6s/"Convra"/"COMVRA", key "Convra"/' CLAUDE.md
sed -i '7s/Convra/COMVRA/' .claude/agents/doc-writer.md
sed -i -E '/Convra\.(slnx|Api)/!s/Convra/COMVRA/g' README.md backend/README.md deploy/README.md docs/workflow.md
git grep -Il -e Convra -e convra -- ':!specs' ':!frontend' ':!CLAUDE.md' | xargs sed -i 's/Convra/Comvra/g; s/convra/comvra/g'
```

Expected changed lines outside `backend/src` and `backend/tests`:

| File | Lines | File | Lines |
|---|---|---|---|
| `README.md` | 5 | `deploy/README.md` | 24 |
| `compose.yaml` | 4 | `deploy/cluster.yaml` | 1 |
| `.github/workflows/ci.yml` | 1 | `deploy/migrations.yaml` | 1 |
| `backend/Comvra.slnx` | 3 | `deploy/base/api.yaml` | 1 |
| `backend/Dockerfile` | 5 | `deploy/base/web.yaml` | 1 |
| `backend/README.md` | 16 | `deploy/base/kustomization.yaml` | 1 |
| `CLAUDE.md` | 2 | `deploy/base/database.yaml` | 3 |
| `docs/workflow.md` | 3 | `.claude/agents/doc-writer.md` | 1 |

If editing `CLAUDE.md` or `.claude/` is refused, stop and report it. Don't look for another way.

**3. Write `docs/rename-to-comvra.md`, and commit.** Do it after task 2, or the replace would break it. Also add one line to `README.md`, at the end of its introduction: "If your computer has the old version, called Convra, follow [Move to the new name](docs/rename-to-comvra.md) once." The word there is an exception that AC3 allows, because the line is the link.

### Outline of the guide

Run everything from the repository root. Where there is one command, it is the same in PowerShell and Linux. Use separate lines, not `&&`. Mark with **deletes data** every command that does.

**What happens to the data**, at the top: the new database starts empty. The old one stays on disk until step 6. The cluster has a separate database, which also starts empty.

**1. Close.** Visual Studio, the API and the web app. Run `git status`: if it lists changes, commit or save them first. If you changed `hostPort` in `deploy/cluster.yaml`, write the number down.

**2. Stop the old version, keeping its data.**

| Task | Command |
|---|---|
| See what runs, and the port of the old cluster | `docker ps --filter name=convra --format "{{.Names}} {{.Ports}}"` |
| Stop the containers | `docker compose -p convra --profile app down` |
| Stop the cluster, if you made one | `k3d cluster stop convra` |

Then `docker ps --filter name=convra` must list nothing. Warn: never add `-v` here, because it deletes the data. A plain `docker compose down` with the new code doesn't stop the old containers.

**3. Get the new code, and delete what stays behind.** `git switch develop` and `git pull`. Before the merge, use the story's branch. Then `git ls-files "backend/*Convra*"` must print nothing. If it prints files, this is still the old code: stop, because the next command would delete it.

| | Command |
|---|---|
| PowerShell | `Remove-Item -Recurse -Force backend/.vs, backend/src/Convra.Api, backend/tests/Convra.Api.UnitTests, backend/tests/Convra.Api.IntegrationTests` |
| Linux | `rm -rf backend/.vs backend/src/Convra.Api backend/tests/Convra.Api.UnitTests backend/tests/Convra.Api.IntegrationTests` |

They delete only build output and Visual Studio's own settings. In PowerShell, "Cannot find path" is harmless: that folder didn't exist.

**4. Check `.env`.** Keep the password and the ports. This shows only the lines that matter, not the password:

| | Command |
|---|---|
| PowerShell | `Select-String -Path .env -Pattern '_PORT', 'POSTGRES_DB', 'POSTGRES_USER'` |
| Linux | `grep -E '_PORT\|POSTGRES_DB\|POSTGRES_USER' .env` |

Delete the lines `POSTGRES_DB` and `POSTGRES_USER`, if there are any. Otherwise the API looks for the old database. If you set them as environment variables, remove those too.

**5. Start each way that you use.** Link to the READMEs instead of repeating their commands:

- Daily development: `docker compose up -d --wait`, `dotnet tool restore`, `dotnet restore backend`, `dotnet ef database update --project backend/src/Comvra.Api`. Then open `backend/Comvra.slnx`, or run `dotnet run --project backend/src/Comvra.Api`, and `npm start` in `frontend/`.
- Full app: `docker compose --profile app up -d --build --wait`. Open the port of `WEB_PORT`, or 8080 without it.
- Kubernetes: commands 1 to 10 of `deploy/README.md`. In command 1, write your port in place of 8081. It can be the old cluster's, from step 2. If you had changed `hostPort`, change it again.

**6. Check, and only then delete the old version.** The tab and the heading say COMVRA, and you can add a product. **After this, the old data can't be recovered:**

| Task | Command |
|---|---|
| Delete the old database, **deletes data** | `docker volume rm convra_database-data` |
| Delete the old cluster, **deletes data** | `k3d cluster delete convra` |
| Delete the old images | `docker image rm convra-api convra-migrations convra-web` |

"No such volume" or "No such image" is harmless.

**Problems:** "port is already allocated" means that the old version still runs: repeat step 2, then start again. **Going back to an old branch:** first run `docker compose -p comvra --profile app down` and `k3d cluster stop comvra`. The old names and data return, if you skipped step 6.

## Frontend tasks

For `frontend-dev`, after `backend-dev`. Commit as `CVRA-33: Use the new name in the web app`.

```
sed -i 's/Convra/COMVRA/' frontend/index.html frontend/src/App.tsx frontend/README.md
git grep -Il convra -- frontend | xargs sed -i 's/convra/comvra/g'
```

| File | Lines |
|---|---|
| `index.html`, `src/App.tsx`, `package.json`, `apiUrl.test.ts`, `e2e/globalSetup.ts`, `e2e/test.ts` | 1 each |
| `package-lock.json` | 2 |
| `README.md` | 3 |

**Test for AC1**, in the first step of `e2e/products.e2e.ts`, after `page.goto('/')`:

```ts
await expect(page).toHaveTitle('COMVRA');
await expect(page.getByRole('heading', { level: 1 })).toHaveText('COMVRA');
```

The end-to-end tests fail until this commit, because `e2e/test.ts` still uses the user `convra`.

## Test strategy

| Who | Command |
|---|---|
| backend-dev | `dotnet format backend/Comvra.slnx --verify-no-changes`, `dotnet build backend`, `dotnet test backend` |
| frontend-dev | In `frontend/`: `npm ci`, `npm run check`, `npm run build`, `npm test` |
| tester | All of the above, and `npm run e2e` in `frontend/` |

| Criteria | Method |
|---|---|
| AC1 | The new lines in `products.e2e.ts` |
| AC2 | `ApiTests` for the OpenAPI title. Tester: read the table of the spec against the files, and `git log --follow` on `ComvraDbContext.cs` |
| AC3 | Tester: `git grep -in convra -- ":!specs"` and `git ls-files ":!specs" "*[Cc]onvra*"`. Expected: the guide, its line in `README.md`, and `CLAUDE.md` 6 |
| AC4 | Tester: the steps below. `MigrationTests` proves that the model has no pending changes |
| AC5 | Tester: the commands of the READMEs for the three ways, on Linux. **Windows** |
| AC6 | doc-writer, after the merge |
| AC7 to AC10 | Tester: start the old version from `develop`, with data, `POSTGRES_PORT=15432`, `WEB_PORT=18080`, `POSTGRES_DB` and `POSTGRES_USER`, and follow the guide to the end. Compare `.env` before and after. **Windows** |
| AC11 | The checks of the pull request |

**AC4, step by step**, in copies outside the repository. `old` is a clone at `948eb50`, the current `develop`. `new` is the branch.

1. Start an empty PostgreSQL with the old names: `docker run -d --name ac4 -e POSTGRES_DB=convra -e POSTGRES_USER=convra -e POSTGRES_PASSWORD=Trial123 -p 127.0.0.1:15440:5432 postgres:18`.
2. Set `ENV_FILE=/nonexistent`, `POSTGRES_PASSWORD=Trial123`, `POSTGRES_PORT=15440`, `POSTGRES_DB=convra` and `POSTGRES_USER=convra`.
3. In both copies: `dotnet tool restore` and `dotnet restore backend`.
4. In `old`: `dotnet ef database update --project backend/src/Convra.Api`. Add a product with an entry.
5. Save the hash: `docker exec ac4 pg_dump -U convra --restrict-key x convra | sha256sum`.
6. In `new`: `dotnet ef database update --project backend/src/Comvra.Api`. It must say "No migrations were applied", and the hash must be the same.
7. In `new`: `dotnet ef migrations has-pending-model-changes --project backend/src/Comvra.Api`. It must say "No changes".

**For the agents in this cloud session only.** Don't put any of this in the repository:

- .NET: `apt-get update && apt-get install -y dotnet-sdk-10.0`. Docker: start `dockerd` in the background.
- Image builds, also for e2e, need local copies of the .NET SDK and Node images with the certificate of `~/.ccr/ca-bundle.crt`, and `HTTPS_PROXY` pointing to a forwarder on the Docker bridge. Never use `--pull`, and don't change the Dockerfiles.
- k3d 5.9.0 and `kubectl` can be downloaded, but the network refuses k3d's helper images. CVRA-23 built them from k3d's source, and its scratch folder no longer exists. If they can't be built again, the report must say that the cluster wasn't tested, and leave it to Windows.

**Only Windows can prove:** the PowerShell commands, Visual Studio, locked files and k3d's own helper images. **Only GitHub can prove:** that the three checks pass there with the same names.

## Risks

| Risk | What reduces it |
|---|---|
| The command that deletes the old folders runs on the old code, and deletes source files | The guide first checks with `git ls-files`. Git can also restore committed files |
| The old volume is deleted too early | It is the last step, and it is marked |
| The PowerShell commands aren't tried here | They are few and simple. Your check is before the merge |
| Another story branch is open and conflicts | Merge this one first |
| No check on GitHub covers `deploy/` | The trial compared the generated Kubernetes files: only the name changes. Your Windows check creates the cluster |

## What I tried

On 2026-12-29, on Linux, with .NET 10.0.116 and Docker 29.10.2, in copies outside the repository:

- **The moves and the replaces**, with an earlier script that did the backend and the frontend together. The search found only `CLAUDE.md` 6, and Git followed the history of `ComvraDbContext.cs`.
- **The checks:** format without changes, build without warnings, 55 unit, 313 integration and 415 frontend tests.
- **AC4**, with the steps above: nothing was applied, and the hash was the same.
- **Part of the guide**, only with the database, on port 15432: starting without stopping the old one failed because of the port. After stopping it with `-p convra`, the new database started empty and the old volume was still there.
- **Kubernetes:** the output of `kubectl kustomize deploy/base` is the same, except the name.

**Not tried:** image builds, e2e with the new lines, the full app, a cluster, the commands of step 6, PowerShell and Windows.
