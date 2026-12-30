# CVRA-33: test report

**Result: AC1 to AC5 and AC7 to AC10 pass on Linux. No problem was found in the code or in the guides. AC6 is checked after the merge, and AC11 with the checks of the pull request. Nothing was tested on Windows.**

Checked on 2026-12-29, at commit c946c84, on Linux with Docker 29.10.2 and k3d 5.9.0. No tests were added by the tester.

"Developer's run" means results on the same files that the tester didn't repeat.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | The 9 end-to-end tests passed. `products.e2e.ts` checks the title and the main heading. A browser also showed COMVRA in both, in the three ways |
| AC2 | Pass | Each row of the spec's table was read in the files. The running API's OpenAPI document says "COMVRA API". `git log --follow` on `ComvraDbContext.cs` reaches CVRA-14. The migration keeps its id and file names |
| AC3 | Pass | `git grep` finds only the guide, its link in `README.md` line 19, and the key in `CLAUDE.md` line 6. `git ls-files` finds nothing |
| AC4 | Pass | Database created by 948eb50, with a product and an entry. The branch said "No migrations were applied", and the hash of the dump was the same before and after. `has-pending-model-changes`: "No changes" |
| AC5 | Pass on Linux | See "The READMEs" |
| AC6 | Not checked yet | doc-writer, after the merge |
| AC7 | Pass on Linux | See "The guide" |
| AC8 | Pass | The guide says the three things, and marks the two commands of step 6 that delete data. The new databases started empty, and the old ones were intact until step 6 |
| AC9 | Pass | With 15432, 18080 and 18081, the new version used the same ports and password. The guide says how to choose the cluster's port |
| AC10 | Pass | Step 4 showed the two lines. After deleting them, they were the only difference in `.env` from start to end |
| AC11 | Not checked yet | The checks of the pull request. The names `frontend`, `backend` and `e2e` didn't change |

**Developer's run:** format, build, 55 unit and 313 integration tests at b2f48d4, and `npm run check`, build and 415 tests at c946c84. The commit between them changes only `frontend/`.

## The guide (AC7 to AC10)

The old version was a clone at 948eb50, with the full app and a cluster running, a product in each database, and an invented `backend/.vs`. The merge was simulated in a local copy of the repository, so `git pull` brought the new code to `develop`.

| Step | Result |
|---|---|
| 1 | `git status` listed nothing |
| 2 | The list showed the containers and port 18081. After the two commands, no container was listed, and the old volume was still there |
| 3 | With the old code, `git ls-files` printed 38 files, so the warning works. With the new code, it printed nothing. The old folders had only `bin` and `obj`. After `rm`, `git status` was clean |
| 4 | As in AC10. The password wasn't shown |
| 5 | The three ways worked at the same time, and a product was added in each one from the browser. Without `dotnet restore backend`, applying the migrations failed, so that line is needed |
| 6 | It deleted the old volume, cluster and images, and nothing with the old name stayed in Docker or `kubectl`. The new data stayed. Repeating the commands gave only the harmless messages |

**"Solve problems":**

- Starting the new version before step 2 gave "port is already allocated". A plain `docker compose down` with the new code left the old containers running, as the guide says.
- Going back to the old code, before step 6, returned the old data of both databases. The dump of the full app's database had the same hash.

## The READMEs (AC5)

In a new clone, after deleting everything, with the ports of `.env.example` and 8081:

- **Daily development:** start, migrations, example data, change the password, API and web app.
- **Full app:** start, logs, stop without the database, stop, and reset.
- **Kubernetes:** commands 1 to 11, change the password and the port, logs, stop, start and delete.

All of them worked. The output of `kubectl kustomize deploy/base` differs from 948eb50 only in the name.

## Limits

- **Not tested:** Windows, PowerShell, Visual Studio, Docker Desktop, and k3d's own helper images. The human checks them before the merge.
- **`npm run e2e` as one command failed here,** because the network refuses the browser download. `npx playwright test` was used, with an older Chromium (159 instead of 161).
- **The cluster wasn't a normal one.** The network refuses k3d's two helper images, so they were built from its source, one of them on another base image. Command 1 had extra options for the proxy, cgroups version 1 and process priorities. Without them, creating the cluster failed on this computer.
- **The .NET SDK and Node images** were local copies with the proxy's certificate.
- **Not run from the READMEs:** updating the base images, `docker image prune`, adding a migration, coverage, and the table of problems of `deploy/README.md`.
