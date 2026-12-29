# CVRA-23: test report

**Result: the 20 criteria pass on Linux, AC8 only since command 5 of `deploy/README.md` was corrected. In the first round, 19 passed: once, command 5 didn't load the new images, but k3d said that it did, and the update ended without an error with the old version running. Command 5 now has `--mode direct`, and in the second round the whole update worked. No application code or Kubernetes file needed a change.**

The human then checked it on Windows: see "Windows".

Checked on 2026-12-28, on Linux with Docker, by running the commands of `deploy/README.md` in bash. No tests were added.

- **First round,** at commit c8921fa: all the criteria.
- **Second round,** at commit d5f24d8 with the new command 5, which was committed afterwards in d600103: only commands 1 to 10 in a new cluster, one update, and command 5 repeated. The application code and the Kubernetes files were the same.

"Developer's run" means results on the same code that the tester didn't repeat. "The three ways" are the cluster, the full app on 8080 and daily development (`dotnet run` on 5080, `npm start` on 5173).

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass, also on Windows | Command 1 took 22 seconds and ended with code 0. The node has v1.36.8+k3s1, and Traefik runs |
| AC2 | Pass on Linux. Windows not reported | `docker ps`: only `127.0.0.1:8081` and `127.0.0.1:6550` are published |
| AC3 | Pass | A second cluster, `other`, was selected all the time. It stayed selected, and the list of its objects was the same at the end |
| AC4 | Pass, also on Windows | Commands 1 to 10, in order, ended with code 0. The page answered at once, with "There are no products yet." |
| AC5 | Pass | The files have the four kinds of objects and no password. Without the Secret, the API and the database waited with `CreateContainerConfigError`, and `describe pods` said `secret "database" not found`. After command 3 they continued by themselves |
| AC6 | Pass | In the pods, every process of the API runs as 1654, of the database as 999 and of `web` as 101. The migrations image sets 1654. The four pods have `runAsNonRoot` |
| AC7 | Pass, also on Windows | A dump of the database was identical after deleting its pod, and after stop and start. The app returned 29 seconds after the start command. Restarting the cluster's containers also kept a product. For Docker Desktop, see "Windows" |
| AC8 | Pass in the second round | It failed once in the first round, with the old command 5. See "Update" |
| AC9 | Pass | `POSTGRES_PORT` is 5432 in the API's pod, without variables of the Convra Services. `/api/health` is "Healthy" |
| AC10 | Pass | See "Tables" |
| AC11 | Pass | `HealthTests`: developer's run, 55 unit and 313 integration tests. By hand, without the database, the API pod wasn't restarted and `/health` gave 503 to its probe |
| AC12 | Pass | See "Five minutes without the database" |
| AC13 | Pass | After `kill -STOP`, the API got no requests from second 15, and was restarted and ready at 66 seconds. An API that needed 70 seconds to start wasn't restarted |
| AC14 | Pass | In a browser: add, edit and delete a product and an entry, an empty form, a repeated SKU, and a product that can't be deleted. The text of the page was identical in the three ways in all the steps |
| AC15 | Pass | 15 requests, with answers 200, 400, 404, 409 and 415, gave the same directly and through the Ingress. A fake API received the method, body, parameters and characters such as `%2F`, `%26` and `%3B` unchanged. Only the three accepted forms changed. `%00` gives a 400 from `web`, also on 8080 |
| AC16 | Pass | A fake `web` with two copies closed, reset, gave 503, was slow for 20 seconds, or closed a connection already in use. The 27 `POST`, `PUT` and `DELETE` arrived once each. As a control, Traefik did repeat some `GET`, which save nothing. For `web` itself, see CVRA-22 |
| AC17 | Pass | After deleting the API pod, the first request worked. `web` was the same pod |
| AC18 | Pass, on Windows with the full app | See "The three ways at the same time" |
| AC19 | Pass | Existing cluster: the two commands, in order, moved it to 8082 and the data stayed. New cluster: 8090 in command 1. The README says that the data stays |
| AC20 | Pass | See "READMEs and checks". In the second round, commands 1 to 10 worked in a new cluster with the new command 5 |

## Update (AC8)

The change was a new title of the page and another text in the API's 404, in a copy outside the repository. The first round also had a migration.

| Round | Command 5 | Result |
|---|---|---|
| First, update 1 | Without `--mode direct` | **All the commands ended with code 0, but the old version stayed.** Command 5 showed `ERRO ... ctr: open /k3d/images/k3d-convra-images-....tar: no such file or directory`, and then "Successfully imported 3 image(s) into 1 cluster(s)" |
| First, update 2 | The same | The new title, the new text and the new table appeared. The products were the same |
| Second | With `--mode direct` | The new title and the new text appeared. The saved product and its entry were the same |

- **How often the old command failed:** 1 of about 65 runs, on this computer. The tester couldn't repeat it on purpose.
- **The new command:** 14 of 14 runs loaded the three images. In 12 of them, two versions took turns, and each time the images in the cluster were compared with the ones on the computer.
- **Cause, from reading the source of k3d 5.9.0:** by default, when an image can't be loaded into the cluster, k3d writes the error and still ends with success. This is certain. Probably, it also started to load the file before it was saved, because it checks each step too soon.

**What the reviewer found,** in [PR #17](https://github.com/ErwinGutbrod/Convra/pull/17#pullrequestreview-6534335631). The tester didn't repeat it:

- With a copy of k3d changed to check too soon, the old command could load nothing and show only "Successfully imported", without `ERRO`. The first correction, a warning about `ERRO`, wasn't enough for that.
- When the load was forced to fail, the old command ended with code 0. With `--mode direct`, it ended with code 1, and in the changed copy it showed `ERRO` and no "Successfully imported".
- With the normal k3d, `--mode direct` loaded the three images in 40 of 40 runs.

## Tables (AC10)

| Case | Result |
|---|---|
| New database | `/api/health` is "Healthy" with no tables, and the list shows "The products could not be loaded." After commands 8 to 10, it works |
| Run again | "The database is already up to date." |
| A migration that fails | Command 9 showed "division by zero", and command 10 ended with code 1. The old version kept working |
| Database stopped | Command 9 showed "Failed to connect", and command 10 ended with code 1. After it returned, 8 to 10 worked |

## Five minutes without the database (AC12)

In one browser, with the README's command to stop it. The answers were the same at the start and after 5 minutes.

| Action | Message |
|---|---|
| Open the page | "The products could not be loaded.", with "Try again" |
| Save a product | "The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice." |
| Save an entry, only at the start | "The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first." |
| Delete an entry, only at the start | "The entry may or may not have been deleted. You can try again." |

`/api/health` gave 502, as the README says. When the database returned, **the third "Try again" worked**, about 5 seconds after the first, and "Save" saved what was typed. All the restart counts were 0.

## The three ways at the same time (AC18)

The full app and daily development ran during all the tests, while two clusters were created and deleted, with failed creations, a stop, updates and port changes. An automatic check opened seven of their addresses about once a second: about 16,000 answers, and none failed. Before and after, the dump of their database and the three lists were the same, and no container had restarted. The data was changed only on purpose, for AC14, and compared again from there.

## READMEs and checks (AC20)

- **Change the password:** worked as written, and the data stayed. The app gave 502 for a few seconds.
- **Problem table:** every row was produced, and its solution worked. With 8081 or 6550 in use, k3d removed everything that it had created, so the command could be run again. For 6550, only the error was tried, not changing `hostPort`.
- **Deleting the namespace** deleted the data, as the README says.
- **Checks:** backend format, build and tests: developer's run. `npm run check`, `npm run build` and `npm test` (415 tests) passed. The 9 end-to-end tests passed with the three ways running. `.github/` didn't change.

## Observation

**After the database returns, "Try again" can fail more than once:** up to 3 times here, during 1 to 5 seconds. `backend/README.md` said that only the first request can fail. Both guides were corrected.

## Windows

The human did the 11 checks of the [spec](spec.md#what-the-human-checks-on-windows-before-merging) on 2026-12-28, with Docker Desktop and k3d's own helper images. **Ten passed. Number 10 didn't pass as it was written,** and the spec and the guide were corrected.

| Found | Result |
|---|---|
| `docker info` said "Cgroup Version: 1" | 2 after `wsl --update`, `wsl --shutdown` and opening Docker Desktop again |
| Windows refused port 8081: "forbidden by its access permissions" | k3d removed what it had created. With another port in command 1, everything worked |
| Check 10: after restarting Docker Desktop, the cluster didn't return | Both containers had ended with code 137 and stayed off, although k3d sets them to `unless-stopped`. Probably, Docker Desktop counts its own shutdown as a stop. `k3d cluster start convra` started it, and the products were still there |

The guide now has the three cases. Not tried on Windows: an update, changing the port of an existing cluster, and changing the password. The version of PowerShell wasn't recorded.

## Limits

- **The tester's computer was different from a normal PC:** the network here refuses k3d's two helper images, so they were built from its source, and k3d too. The cluster needed extra options for the proxy, cgroups version 1 and process priorities. The images were built from base images with the proxy's certificate.
- **`npm run e2e` as one command** wasn't run, because it downloads a browser. `npx playwright test` was used, with another build of Chromium.
- **Restarting Docker itself** wasn't tried here, because other work used it. The plan's trial did it.
