# Move to the new name

The app is now called COMVRA. Before, it was called Convra by mistake. Follow this guide once on each computer that has the old version. A computer without it doesn't need this guide.

Follow the steps in order. Run every command from the repository root, one at a time. Where there is only one command, it is the same in PowerShell and Linux.

## What happens to the data

- **The new database starts empty.** Your products aren't copied to it.
- **The old database stays on disk** until you delete it in [step 6](#6-check-and-only-then-delete-the-old-version).
- **The Kubernetes cluster has a separate database.** The new cluster also starts empty, and the old one keeps its data until step 6.

Every command that deletes data is marked with **deletes data**.

## 1. Close everything

1. Close Visual Studio, and stop the API and the web app. If Visual Studio stays open, it can lock files or create the old folders again.
2. If you changed `hostPort` in `deploy/cluster.yaml`, write the number down. Then run `git restore deploy/cluster.yaml`, which undoes the changes in that file.
3. Run `git status`. If it lists other changes, commit or save them first.

## 2. Stop the old version, keeping its data

| Task | Command |
|---|---|
| See what runs, and the port of the old cluster | `docker ps --filter name=convra --format "{{.Names}} {{.Ports}}"` |
| Stop the containers | `docker compose -p convra --profile app down` |
| Stop the cluster, if you made one | `k3d cluster stop convra` |

Then run `docker ps --filter name=convra`. It must list no containers.

- **Never add `-v` to the stop command here:** it deletes the data.
- **Keep `-p convra`.** With the new code, a plain `docker compose down` doesn't stop the old containers.

## 3. Get the new code, and delete what stays behind

1. Run `git switch develop`, and then `git pull`. To try the change before it is merged, switch to the branch of the story instead.
2. Run `git ls-files "backend/*Convra*"`. It must print nothing. **If it prints files, stop:** this is still the old code, and the next command would delete it.
3. Delete the old folders. They have only build output and Visual Studio's own settings.

| | Command |
|---|---|
| PowerShell | `Remove-Item -Recurse -Force backend/.vs, backend/src/Convra.Api, backend/tests/Convra.Api.UnitTests, backend/tests/Convra.Api.IntegrationTests` |
| Linux | `rm -rf backend/.vs backend/src/Convra.Api backend/tests/Convra.Api.UnitTests backend/tests/Convra.Api.IntegrationTests` |

In PowerShell, "Cannot find path" is harmless: that folder didn't exist.

## 4. Check `.env`

Keep your `.env`, with the same password and ports. To see only the lines that matter, without the password, use one of these commands.

PowerShell:

```
Select-String -Path .env -Pattern '_PORT', 'POSTGRES_DB', 'POSTGRES_USER'
```

Linux:

```
grep -E '_PORT|POSTGRES_DB|POSTGRES_USER' .env
```

If there are lines with `POSTGRES_DB` or `POSTGRES_USER`, delete them. Otherwise, the API looks for the old database. If you set them as environment variables, remove those too.

## 5. Start each way that you use

### Daily development

1. Run these commands. The restore is needed because the project folders are new:

   ```
   docker compose up -d --wait
   dotnet tool restore
   dotnet restore backend
   dotnet ef database update --project backend/src/Comvra.Api
   ```

2. Start the API: open `backend/Comvra.slnx` in Visual Studio and press Run, or run `dotnet run --project backend/src/Comvra.Api`.
3. Start the web app: run `npm start` in the `frontend/` folder.

For more details, see [backend/README.md](../backend/README.md#database) and [frontend/README.md](../frontend/README.md#commands).

### Full app

Run `docker compose --profile app up -d --build --wait`. Then open `http://localhost:8080`, or the port of `WEB_PORT` if your `.env` has another one. For more details, see [Run the full app](../README.md#run-the-full-app).

### Kubernetes

1. If you had changed `hostPort` in `deploy/cluster.yaml`, change it again.
2. Run commands 1 to 10 of [deploy/README.md](../deploy/README.md#commands). In command 1, you can write another port instead of 8081. It can be the port of the old cluster, which you saw in step 2.
3. Open `http://localhost:8081`, or your port.

## 6. Check, and only then delete the old version

Open the app in each way that you use. The browser tab and the heading must say COMVRA, and you must be able to add a product.

**After these commands, the old data can't be recovered.** Run them in this order, because Docker doesn't delete a volume or an image while a container uses it, even a stopped one:

| Task | Command |
|---|---|
| Remove the old containers that are left | `docker compose -p convra --profile app down --remove-orphans` |
| Delete the old database, **deletes data** | `docker volume rm convra_database-data` |
| Delete the old cluster, if you made one, **deletes data** | `k3d cluster delete convra` |
| Delete the old images | `docker image rm convra-api convra-migrations convra-web` |

"No such volume" and "No such image" are harmless: there was nothing to delete.

## Solve problems

- **Step 6 says that a volume or an image is in use:** an old container is left. Run `docker ps -a --filter name=convra` to see its name, and `docker rm -f <name>` to remove it. Then repeat the command that failed.
- **"Port is already allocated":** the old version still runs. Repeat step 2, and then start again.
- **You need to go back to a branch with the old name:** first run `docker compose -p comvra --profile app down` and, if you made the new cluster, `k3d cluster stop comvra`. The old names and the old data return, if you didn't do step 6.
