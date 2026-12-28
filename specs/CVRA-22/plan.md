# CVRA-22: plan

## What you approve

1. **Three images**, built on each computer: `convra-api`, `convra-web`, and `convra-migrations`, the extra container that creates the tables (Q1).
2. **Three commands**, the same in PowerShell and Linux, from the repository root:

   | Task | Command |
   |---|---|
   | Start, or update after a change in the code | `docker compose --profile app up -d --build --wait` |
   | Stop, keeping the data | `docker compose --profile app down` |
   | Reset, **deleting all the data** | `docker compose --profile app down -v` |

3. **New base images**, all official: `nginx:1.30-alpine` as the web server, `mcr.microsoft.com/dotnet/aspnet:10.0` to run the API, and `mcr.microsoft.com/dotnet/sdk:10.0` and `node:26-alpine` only to build. There is no new npm or NuGet package.
4. **Exceptions to the agent limits:** `backend-dev` also changes `compose.yaml`, `.env.example` and `README.md`. `frontend-dev` also changes `.github/workflows/ci.yml`. No other file outside `backend/` and `frontend/` changes.
5. **Longer limits for the check `e2e`:** 8 minutes for the job instead of 6, and 6 for the tests instead of 4. They only stop a blocked run. The target is still at most 4 billed minutes (AC23), and my estimate is 3 or 4.

**Please notice:**

- **The stop command also stops the database**, because it is the same one. If you are developing at the same time, use `docker compose --profile app rm --stop --force web api migrations`, which leaves the database running.
- **If a migration fails, the full app has no API until it is fixed.** The old API was already stopped, and the new one doesn't start.
- **A "wrong" API address (AC16) means one that is badly written.** A well-written address where nothing answers can't stop the web app, because AC12 needs it to keep running while the API is stopped.
- **`npm run e2e` no longer needs .NET.** It leaves no container, data or image of its own, but Docker keeps the base images and its build cache, which makes the next run faster.

The approved spec has no error that blocks the work. No criterion changes.

**Not proven yet:** I built and ran everything on Linux. Windows and the time on GitHub are checked later, on your PC and on the pull request.

## Approach

```
Browser -> 127.0.0.1:8080 -> web (nginx, port 8080) -> /api -> api (port 8080) -> database (port 5432)
                                                     migrations, runs once before api ----^
```

The start order is `database`, `migrations`, `api`, `web`. The command ends when `/api/health` answers through the web app.

| Choice | Reason |
|---|---|
| The new services are in `compose.yaml`, with the profile `app` | Without the profile, `docker compose up` starts only `database`, as today. A second Compose file would make the commands longer |
| `nginx:1.30-alpine`, with user 101 set by us | The variant that is already non-root was behind the official one in Docker Hub on 2026-12-28 (1.31.7 and 1.31.11) |
| `aspnet:10.0`, not the smaller "chiseled" one | It has a shell for the start check, and the usual language and time zone data |
| A migration bundle, a program that EF Core builds | It applies the same migrations as `dotnet ef database update`, without the SDK. CVRA-25 can use the same image |
| nginx looks up the API's address again after 1 second | Otherwise it can keep the old address after the API container is created again. The end-to-end test failed with 10 minutes, and passes with 1 second |
| The start check of `api` only tests its port | It mustn't depend on the database, and it makes an update wait for the new API |
| The tests use the same `compose.yaml`, as the project `convra-e2e` | They prove the real start command, and can't touch the project `convra` |

## API contract and data changes

No endpoint, answer, table or migration changes. These names are fixed for both agents:

| Item | Value |
|---|---|
| Services | `database` (not changed), `migrations`, `api`, `web`. Compose names the images `convra-<service>` |
| Dockerfiles, context and final stages | `backend/Dockerfile`, from the repository root because of `dotnet-tools.json`: `migrations`, `api`. `frontend/Dockerfile`, from `frontend/`: `web` |
| Ports in the containers | `api` 8080, `web` 8080, `database` 5432 |
| Ports on the PC, only on 127.0.0.1 | `POSTGRES_PORT`, as today, and `WEB_PORT`, 8080 by default. `api` has none |
| Users | `api` and `migrations` 1654, `web` 101 |
| `API_URL`, for `web` | Required. `http://` and a host, with an optional port, and without a path or a final slash. In Compose, `http://api:8080` |
| `POSTGRES_*`, for `api` and `migrations` | As in the backend README. In Compose, the host is `database` and the port is always 5432 |

## Backend / deploy tasks

All are for `backend-dev`, and can be done at the same time as the frontend tasks. `deploy/` doesn't change. The files below were tested; use them as they are unless a check fails.

### 1. `backend/Dockerfile`

```dockerfile
# Build from the repository root, which has dotnet-tools.json:
# docker build -f backend/Dockerfile --target api .

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY dotnet-tools.json ./
RUN dotnet tool restore
COPY backend/Directory.Build.props backend/
COPY backend/src/Convra.Api/Convra.Api.csproj backend/src/Convra.Api/
RUN dotnet restore backend/src/Convra.Api
COPY backend/src backend/src
RUN dotnet publish backend/src/Convra.Api --no-restore --configuration Release --output /api

FROM build AS build-migrations
# The tool starts the API's code, which needs a password, but doesn't connect to a database.
RUN POSTGRES_PASSWORD=unused dotnet ef migrations bundle --project backend/src/Convra.Api \
    --configuration Release --output /migrations/apply-migrations

# Applies the missing migrations and ends.
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS migrations
WORKDIR /app
COPY --from=build-migrations /migrations ./
USER $APP_UID
ENTRYPOINT ["./apply-migrations"]

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS api
WORKDIR /app
COPY --from=build /api ./
# Not ASPNETCORE_URLS, because appsettings.json has priority over it.
ENV URLS=http://+:8080 ASPNETCORE_HTTP_PORTS=
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Convra.Api.dll"]
```

### 2. `backend/Dockerfile.dockerignore`

Docker uses it only for this Dockerfile.

```
# Only what the build needs, so that no secret or build output gets in.
*
!dotnet-tools.json
!backend/Directory.Build.props
!backend/src
**/bin
**/obj
**/.env
**/.env.*
**/*.user
```

### 3. `compose.yaml`

`database` and `volumes` don't change, so an existing database isn't created again. Add this after `database`, and say in the first comment that the profile `app` starts the full app:

```yaml
  # Creates or updates the tables, and ends.
  migrations:
    profiles: [app]
    build:
      context: .
      dockerfile: backend/Dockerfile
      target: migrations
    environment: &api-environment
      POSTGRES_HOST: database
      # Between containers, always this one. POSTGRES_PORT in .env is only for programs on the PC.
      POSTGRES_PORT: "5432"
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?copy .env.example to .env and set the password}
    depends_on:
      database:
        condition: service_healthy

  api:
    profiles: [app]
    build:
      context: .
      dockerfile: backend/Dockerfile
      target: api
    environment: *api-environment
    depends_on:
      migrations:
        condition: service_completed_successfully
    healthcheck:
      # Only that it listens. Not /health, which also depends on the database.
      test: ["CMD", "bash", "-c", "</dev/tcp/127.0.0.1/8080"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 60s
      start_interval: 1s

  web:
    profiles: [app]
    build: frontend
    environment:
      API_URL: http://api:8080
    ports:
      - "127.0.0.1:${WEB_PORT:-8080}:8080"
    depends_on:
      api:
        condition: service_healthy
    healthcheck:
      # Through the API to the database. It only says when the start has finished.
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/api/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 60s
      start_interval: 1s
```

### 4. `.env.example`

Add at the end:

```
# Port of the full app on this computer. Without this line, it is 8080. Write only the number.
WEB_PORT=8080
```

### 5. Documentation

| File | Change |
|---|---|
| `README.md` | A section "Run the full app", with: when to use each of the two ways (the table of the spec); `.env`, once; the three commands; the command that keeps the database running; the address and `WEB_PORT`; and that a plain `docker compose down` leaves the full app running |
| | In the same section, how to solve problems: `docker compose --profile app logs migrations`, or `api` or `web`. A failed migration or a changed password is in the log of `migrations`. If port 8080 is refused, change `WEB_PORT` |
| | How to get newer base images, `docker compose --profile app build --pull`, and remove old ones, `docker image prune` |
| | "Repository layout": the row of `compose.yaml` |
| `backend/README.md` | "Tables": the full app applies the migrations when it starts, also to the development data. "Settings": in the image, `URLS` is `http://+:8080`, and `.env` isn't read. "Change the password": also start the full app again. The log line about `libgssapi_krb5.so.2` in the containers is expected and does no harm |

## Frontend tasks

All are for `frontend-dev`. Task 2 needs the backend tasks to run.

### 1. The image

**`frontend/Dockerfile`**

```dockerfile
FROM node:26-alpine AS build
WORKDIR /source
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
RUN npm run build

FROM nginx:1.30-alpine AS web
# The example site of the image.
RUN rm /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/app.conf.template /etc/nginx/templates/
COPY --chmod=755 nginx/10-check-api-url.sh /docker-entrypoint.d/
COPY --from=build /source/dist /usr/share/nginx/html
# The first two are settings of the entrypoint of the image: the folder for the result of the
# template, and to read the DNS servers from /etc/resolv.conf.
ENV NGINX_ENVSUBST_OUTPUT_DIR=/tmp \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(API_URL|NGINX_LOCAL_RESOLVERS)$" \
    NGINX_ENTRYPOINT_QUIET_LOGS=1
EXPOSE 8080
# The user nginx, as a number so that Kubernetes can check it.
USER 101
```

**`frontend/.dockerignore`**

```
# Only what the build needs, so that no secret, test or build output gets in.
*
!package.json
!package-lock.json
!index.html
!tsconfig*.json
!vite.config.ts
!apiUrl.ts
!src
!nginx
**/*.test.ts
**/*.test.tsx
```

**`frontend/nginx/nginx.conf`**

```nginx
# Runs without root, so everything that nginx writes is in /tmp.
worker_processes 1;
pid /tmp/nginx.pid;
error_log /dev/stderr warn;

events {
    worker_connections 1024;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    access_log /dev/stdout combined;
    server_tokens off;
    sendfile on;

    client_body_temp_path /tmp/client_temp;
    proxy_temp_path /tmp/proxy_temp;
    fastcgi_temp_path /tmp/fastcgi_temp;
    uwsgi_temp_path /tmp/uwsgi_temp;
    scgi_temp_path /tmp/scgi_temp;

    # Written when the container starts, from app.conf.template.
    include /tmp/app.conf;
}
```

**`frontend/nginx/app.conf.template`**

```nginx
# The entrypoint of the image replaces API_URL and NGINX_LOCAL_RESOLVERS when the container starts.

# The address as the browser sent it, without the first /api. With $uri, nginx would decode it.
map $request_uri $api_path {
    ~^/api(?<rest>/.*)$ $rest;
}

server {
    listen 8080;
    root /usr/share/nginx/html;

    # Asks again for the API's address, which changes when its container is created again.
    resolver ${NGINX_LOCAL_RESOLVERS} valid=1s;
    resolver_timeout 5s;

    location / {
        try_files $uri =404;
    }

    # The page names the current files of /assets/, so the browser must always check it.
    location = / {
        rewrite ^ /index.html last;
    }
    location = /index.html {
        add_header Cache-Control no-cache;
    }

    # Their names change with their content.
    location /assets/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Without this, nginx answers with a redirect to /api/.
    location = /api {
        return 404;
    }

    location /api/ {
        if ($api_path = "") {
            return 404;
        }
        proxy_pass ${API_URL}$api_path;
        # Less than the 5 seconds that the web app waits, when the container has just stopped.
        proxy_connect_timeout 3s;
        # Never sends a request twice.
        proxy_next_upstream off;
        proxy_redirect off;
        # More than the API accepts, so that the API gives the answer.
        client_max_body_size 30m;
    }
}
```

**`frontend/nginx/10-check-api-url.sh`**

```sh
#!/bin/sh
# Stops the container if API_URL is missing or wrong.
address='^http://[A-Za-z0-9.-]+(:[0-9]{1,5})?$'
port=${API_URL##*:}
if ! printf '%s' "$API_URL" | grep -Eq "$address" || [ "$port" -gt 65535 ] 2>/dev/null; then
    echo "API_URL is \"$API_URL\". It must be the http:// address of the API, without a path or a final slash, for example http://api:8080." >&2
    exit 1
fi
```

### 2. The end-to-end tests

| File in `frontend/` | Change |
|---|---|
| `e2e/globalSetup.ts` | Replace the database, build and copy steps with the steps below. Export `compose(...args)`, which runs `docker compose --file=<root>/compose.yaml --project-name=convra-e2e --profile=app <args>`, without a shell |
| `e2e/test.ts` | Remove the API process and Vite. `baseURL` is the address of `web`. `api.stop()` and `api.start()` use Compose, below. The tables are emptied with `compose('exec', '-T', 'database', 'psql', ...)`. The rest stays |
| `e2e/errors.e2e.ts` | Only what the new `api` needs. The steps and messages don't change |
| `e2e/webServer.e2e.ts` | New, below |
| `playwright.config.ts` | `globalTimeout` on CI: 6 minutes |

**`globalSetup.ts`, in this order:**

1. Check that Docker answers, with the message of today. The .NET check goes away.
2. Set `COMPOSE_DISABLE_ENV_FILE=1`, a random `POSTGRES_PASSWORD`, `POSTGRES_PORT=0` and `WEB_PORT=0`. The first avoids `.env`, and 0 is any free port.
3. `down --volumes --remove-orphans`, for a run that was cut off.
4. On `exit`, the same with `--rmi local`, which removes the images of the tests.
5. `up --detach --build --wait`. If it fails, print `logs --no-color --tail=50` and end with the error.
6. Read the address with `port web 8080`, and give it to the tests.

**`api.stop()`** is `rm --stop --force api`. **`api.start()`** first runs `run --detach --no-deps --entrypoint=sleep api 300`, which takes the old address of the API, and then `up --detach --no-deps --wait api`. So the new container always gets another address, and the test covers the hard case of AC12.

**`webServer.e2e.ts`** has three tests, without a browser page:

| Test | Checks |
|---|---|
| The `/api` rule | `/api/health` is the answer of the API. `/api/api/health` gives the API's 404, "Not Found". The parameters arrive. A 400 keeps its body. A description of 2,000,000 characters gets the API's 400, not an error of nginx |
| Addresses that aren't files | 404 for `/other`, `/assets/`, `/assets/old.js`, `/api` and `/.env` |
| The browser's copy | `/` has `Cache-Control: no-cache`, and its script has `immutable` |

### 3. `.github/workflows/ci.yml`

Only the job `e2e`: remove the step "Use the .NET 10 SDK", and set `timeout-minutes: 8`. The name, the other steps, the permissions and the other two jobs don't change.

### 4. `frontend/README.md`

| Section | Change |
|---|---|
| "End-to-end tests" | They need Node and Docker, not .NET. They build the images, and the full app and the development app can keep running. After a run that was cut off, the next one cleans up. By hand: `docker compose --project-name convra-e2e --profile app down --volumes --remove-orphans --rmi local`. Remove the commands for the API process |
| "Inventory list" | How to solve an error also in the full app: link to the root README |
| "Settings" | `API_URL` for the image, with its rules. The image adds the `/api` rule: replace "which CVRA-22 adds" |

## Test strategy

"Tester" means a check by hand, with its evidence in the test report.

| Criteria | Proven by |
|---|---|
| AC1 | The check `e2e` builds both. Tester: build with `--no-cache`, without .NET and Node in the `PATH` |
| AC2 | Tester: list the files of the three images, with `.env` and `.env.local` in the folders. Look for the password in the files and in `docker history` |
| AC3 | Tester: `docker top` for `api` and `web`, and the user of the three images |
| AC4, AC6, AC7, AC9 | Tester: the commands of this plan with an empty database, with data, with a new migration and with one that fails. The human on Windows |
| AC5 | `products.e2e.ts` and `entries.e2e.ts` |
| AC8, AC17 | Tester: the API image alone, with a database without tables, with other `POSTGRES_*` values, and without a password |
| AC10, AC18 to AC20 | Tester: with `POSTGRES_PORT=15432`, the development API and web app running, another `WEB_PORT`, and no password. The human on Windows |
| AC11, AC14 | `webServer.e2e.ts`. Tester: a 409, and encoded characters such as `%2F` |
| AC12 | `errors.e2e.ts`, "the API stops, and starts again", with a new container. Tester and human: the same container, stopped and started |
| AC13 | Tester: a fake API that counts requests and closes the connection, resets it, answers 503 or doesn't answer. Two containers share its name, so nginx has a second address to try. Each `POST` arrives once |
| AC15 | `webServer.e2e.ts`. Tester: in one browser, change a text, start again and reload |
| AC16 | Tester: two containers of the same image with two addresses, and the values without address, `api:8080`, `https://api`, `http://api:8080/` and `http://api:99999` |
| AC21, AC23 | The pull request, and its measured time. Tester: break the `/api` rule without committing it, and see the check fail |
| AC22 | Tester: the development data is the same before and after. Runs that pass, fail, end with Ctrl+C and are killed |
| AC24 | Tester: follow the READMEs, and run the commands of "Checks" |

**For the agents in this cloud session only:** builds inside containers can't reach the network, because of the proxy. Don't change the Dockerfiles for this. Use local copies of `node:26-alpine` and `mcr.microsoft.com/dotnet/sdk:10.0`, with the same names, that add the proxy's CA and `HTTPS_PROXY`. `/tmp/cvra22/sandbox.sh` starts Docker and does it. Never use `--pull` with them. For the browser, follow the note in the plan of CVRA-21.

## Risks

| Risk | What reduces it |
|---|---|
| **Windows isn't tested yet** | The commands have no scripts, and `.gitattributes` keeps the line endings of the shell script. The check on your PC is before the merge |
| The check needs more than 4 billed minutes | My estimate is 2.5 to 3.5 minutes: preparation 35 s, base images 45 s, builds 45 s, tests 45 s. Only the last two were measured, here. If it is more, you decide before the merge |
| Docker Hub or Microsoft's registry doesn't answer | The check fails with correct code. Run it again |
| `nginx:1.30` stops getting updates when a new stable version comes out | Change the version then. The base images get security updates only with `--pull` |
| The Node and .NET versions are in one more place | The documentation of this story must say so: also in the two Dockerfiles |

**Rules for CVRA-23:** set `API_URL` to the complete name of the service in the cluster, because nginx doesn't complete short names (from general knowledge, not tested). Don't use `/health` to restart the API. `web` writes only in `/tmp`, and works with a read-only disk.

**What I tried**, on Linux with Docker 29.10.2 and Compose 5.8.1, with the files of this plan in a copy outside the repository:

- **Images:** the three build and run without root. They have no source code, tools, `.env` or password. A build without cache took 38 seconds, with the base images already there.
- **Commands:** first start, second start, stop, reset, a new migration, a failed migration, a changed password, a busy port and another `WEB_PORT`. A plain `up` started only the database, and starting the full app didn't restart it.
- **Web server:** the `/api` rule, the 404 answers, large bodies, and wrong values of `API_URL`. With the fake API of AC13, 13 `POST` requests arrived exactly once: normal, closed, reset, 503 and without an answer. Just after the API stops, an error takes 3 seconds; without the limit in the configuration, it once took 38.
- **Browser:** the 9 end-to-end tests pass in 30 seconds, with the development app and the full app running. They fail when the `/api` rule is broken or nginx keeps the old address. After a new image, a normal reload showed the change.
- **End of the tests:** after an error, Ctrl+C or a killed run, it behaves as this plan says.
