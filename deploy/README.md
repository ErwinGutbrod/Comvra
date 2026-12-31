# Deploy

Kubernetes configuration for running COMVRA, locally first and later on AWS. Never commit real secret values in a manifest.

Use it to check the deployment on your computer before AWS. It creates a small Kubernetes cluster inside Docker, with the app on `http://localhost:8081`. For the other ways to run the app, see [README.md](../README.md). **Its data is its own and starts empty:** nothing that you do here changes the data of daily development or of the full app.

| Path | Contents |
|---|---|
| `cluster.yaml` | The cluster: its name, its version of Kubernetes and the port that manages it |
| `base/kustomization.yaml` | The list of the files to deploy, and their namespace |
| `base/database.yaml` | PostgreSQL and its storage. Keep its version the same as in `compose.yaml` |
| `base/api.yaml` | The API |
| `base/web.yaml` | The web app |
| `base/ingress.yaml` | The entrance to the cluster, which sends every request to the web app |
| `migrations.yaml` | Creates or updates the tables. It runs only with its own command |

## Install

- Docker with Compose, running. On Windows, use Docker Desktop. `docker info` must say "Cgroup Version: 2". If it says 1, see [Solve problems](#solve-problems).
- `kubectl`, which comes with Docker Desktop. To check it, run `kubectl version --client`.
- [k3d](https://k3d.io) 5.9.0 or later. On Windows, install it with one of these: `winget install k3d.k3d`, `choco install k3d` or `scoop install k3d`. To check it, run `k3d version`.
- Internet access the first time.
- About 1 GB of free memory while the cluster runs.

You also need `.env` in the repository root, with your password. If you don't have it, create it as in [Run the full app](../README.md#run-the-full-app). The cluster uses only its password, not its ports.

## Commands

Run them one at a time from the repository root; they work in PowerShell and Linux.

| | Task | Command |
|---|---|---|
| 1 | Create the cluster | `k3d cluster create --config deploy/cluster.yaml --port "127.0.0.1:8081:80@loadbalancer"` |
| 2 | Create the namespace | `kubectl --context k3d-comvra create namespace comvra` |
| 3 | Copy the password | `kubectl --context k3d-comvra -n comvra create secret generic database --from-env-file .env` |
| 4 | Build the images | `docker compose --profile app build` |
| 5 | Load the images | `k3d image import --mode direct --cluster comvra comvra-api comvra-migrations comvra-web` |
| 6 | Deploy | `kubectl --context k3d-comvra apply -k deploy/base` |
| 7 | Wait until it is ready | `kubectl --context k3d-comvra -n comvra rollout status "statefulset,deployment" --timeout 5m` |
| 8 | Create or update the tables | `kubectl --context k3d-comvra -n comvra replace --force -f deploy/migrations.yaml` |
| 9 | See what it did | `kubectl --context k3d-comvra -n comvra logs --follow --pod-running-timeout 1m job/migrations` |
| 10 | See if it worked | `kubectl --context k3d-comvra -n comvra wait --for condition=Complete --timeout 10s job/migrations` |
| 11 | Start new pods, only in an update | `kubectl --context k3d-comvra -n comvra rollout restart deployment` |

- **First time:** run 1 to 10, in order.
- **The update to CVRA-35 deletes the price of each entry, also in the cluster.** This guide has no commands to copy the cluster's database or to undo the migration there. [Keep the prices of the entries](../backend/README.md#keep-the-prices-of-the-entries) explains the change, but its commands are only for the other database. During this update, the entries fail to load from the migration (command 8) until the new pods are ready (command 11).
- **During the update to CVRA-36,** saving products and entries fails from the migration (command 8) until the new pods are ready (command 11).
- **Update after a change in the code:** run 4, 5, 8, 9, 10, 6, 11 and 7, in that order. The app can fail for a few seconds.
- **If command 5 shows `ERRO`, run it again before continuing.** Otherwise, the old version keeps running. Keep `--mode direct`: without it, k3d can say "Successfully imported" when it loaded nothing.

Command 9 ends with "Done.", and command 10 with "condition met". Then open `http://localhost:8081`. After the first deployment, the page can need one more minute, while the cluster installs Traefik, the program that receives the requests.

| Task | Command |
|---|---|
| Stop, keeping the data | `k3d cluster stop comvra` |
| Start again | `k3d cluster start comvra` |
| Delete the cluster, **deleting all its data** | `k3d cluster delete comvra` |

**On Windows, start the cluster again after you restart Docker Desktop or the computer.** It doesn't start by itself, and its data stays.

**These also delete all the data:** deleting the namespace `comvra`, or the storage `data-database-0`.

Every `kubectl` command names its cluster with `--context k3d-comvra`, so it never changes another cluster that you have.

## Change the port

For a new cluster, write another number instead of 8081 in command 1.

For an existing one, use these two commands **in this order**. The data stays. This example changes 8081 to 8082:

```
k3d cluster edit comvra --port-delete "127.0.0.1:8081:80@loadbalancer"
k3d cluster edit comvra --port-add "127.0.0.1:8082:80@loadbalancer"
```

In the other order, k3d 5.9.0 leaves the new port without an answer. To repair it, run both commands again, first deleting that port.

## Change the password

PostgreSQL reads the password only when it creates the database, so editing `.env` isn't enough. To keep the data:

1. With the cluster running, run these commands, with your new password. Use only letters and digits:

   ```
   kubectl --context k3d-comvra -n comvra exec database-0 -- psql -U comvra -c "ALTER USER comvra PASSWORD 'NewPassword'"
   kubectl --context k3d-comvra -n comvra delete secret database
   ```

2. Put the same password in `.env`.
3. Run commands 3 and 11.

Daily development and the full app read the same `.env`, but have another database. If you use them, change its password too: see "Change the password" in [backend/README.md](../backend/README.md#database).

## See what happens

| Task | Command |
|---|---|
| Pods, and their restarts | `kubectl --context k3d-comvra -n comvra get pods` |
| Why a pod doesn't start | `kubectl --context k3d-comvra -n comvra describe pods` |
| Logs | `kubectl --context k3d-comvra -n comvra logs deployment/api`, or `deployment/web`, `statefulset/database`, `job/migrations` |
| Stop only the database | `kubectl --context k3d-comvra -n comvra scale statefulset/database --replicas 0`. Start it with `--replicas 1` |

While the database is stopped, the API gets no requests, so `/api/health` gives a 502 from the web app. The API isn't restarted. After you start the database again, wait some seconds, or press "Probar de nuevo" more than once.

## Solve problems

| What you see | What to do |
|---|---|
| `CreateContainerConfigError` | The Secret, which has the password, is missing. Run command 3. The pods continue by themselves |
| `ErrImageNeverPull` | The images aren't in the cluster. Run commands 4 and 5 |
| The page opens, but the lists show an error | The tables are missing. Run commands 8 to 10 |
| Command 10 says "timed out" | The migration failed. The reason is in command 9. Solve it and run 8 to 10 again |
| "password authentication failed" | The password in `.env` isn't the one of the database: see [Change the password](#change-the-password) |
| The change in the code doesn't appear | Run all the update steps, and check that command 5 doesn't show `ERRO`. Loading an image isn't enough |
| `docker info` says "Cgroup Version: 1" on Windows | Quit Docker Desktop, run `wsl --update` and `wsl --shutdown`, and open Docker Desktop again |
| "The system cannot find the file specified", with `dockerDesktopLinuxEngine` | Docker Desktop isn't running. Open it, wait until it is ready, and run the command again |
| After restarting Docker Desktop, the app doesn't open | Run `k3d cluster start comvra`, and wait up to a minute |
| The port is refused when creating the cluster | If it is 8081, use another number in command 1, such as 18081. If it is 6550, change `hostPort` in `cluster.yaml`. k3d removes what it created, so you can run command 1 again. "Forbidden by its access permissions" means that Windows doesn't allow the port: `netsh interface ipv4 show excludedportrange protocol=tcp` lists the reserved ones |
