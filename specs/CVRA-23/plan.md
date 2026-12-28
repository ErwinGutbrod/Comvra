# CVRA-23: plan

## What you approve

1. **A cluster called `convra`**, made by k3d with k3s 1.36.8. You install k3d. `kubectl` comes with Docker Desktop.
2. **Plain Kubernetes files in `deploy/`**, read by Kustomize, which is built into `kubectl`. There are no scripts.
3. **A new address in the API, `/alive`**, for the liveness probe.
4. **These commands**, the same in PowerShell and bash, from the repository root. They are separate because Windows PowerShell 5.1 can't join them with `&&`.

   | | Task | Command |
   |---|---|---|
   | 1 | Create the cluster | `k3d cluster create --config deploy/cluster.yaml --port "127.0.0.1:8081:80@loadbalancer"` |
   | 2 | Create the namespace | `kubectl --context k3d-convra create namespace convra` |
   | 3 | Copy the password | `kubectl --context k3d-convra -n convra create secret generic database --from-env-file .env` |
   | 4 | Build the images | `docker compose --profile app build` |
   | 5 | Load the images | `k3d image import --mode direct --cluster convra convra-api convra-migrations convra-web` |
   | 6 | Deploy | `kubectl --context k3d-convra apply -k deploy/base` |
   | 7 | Wait until it is ready | `kubectl --context k3d-convra -n convra rollout status "statefulset,deployment" --timeout 5m` |
   | 8 | Create or update the tables | `kubectl --context k3d-convra -n convra replace --force -f deploy/migrations.yaml` |
   | 9 | See what it did | `kubectl --context k3d-convra -n convra logs --follow --pod-running-timeout 1m job/migrations` |
   | 10 | See if it worked | `kubectl --context k3d-convra -n convra wait --for condition=Complete --timeout 10s job/migrations` |
   | 11 | Start new pods, only in an update | `kubectl --context k3d-convra -n convra rollout restart deployment` |

   - **Changed after the review:** command 5 has `--mode direct`. Without it, k3d 5.9.0 can fail to load the images and still say that it worked.
   - **First time:** 1 to 10. **Update after a change in the code:** 4, 5, 8, 9, 10, 6, 11, 7.
   - **Stop, keeping the data:** `k3d cluster stop convra`. **Start:** `k3d cluster start convra`.
   - **Delete, with all its data:** `k3d cluster delete convra`.
5. **One exception to the agent limits:** `backend-dev` also changes `README.md`. No other file outside `backend/` and `deploy/` changes. `frontend-dev` has no work. After the review, `frontend/README.md` also got a mention of `deploy/base/web.yaml`.

**Please notice:**

- **The approved spec is too strict in AC15.** The Ingress controller, Traefik, changes three unusual forms of an address: `//` becomes `/`, `/a/../b` becomes `/b`, and a literal `;` in the parameters becomes `&`. The web app sends none of them. All the encoded characters that I tried arrive unchanged, such as `%2F`, `%25`, `%00` and `%3B`. I recommend accepting this difference. The alternative is extra settings for Traefik, which AWS won't use.
- **With the database stopped, `/api/health` gives an error of `web` (502), not the API's "Unhealthy" (503).** It follows from the spec: an API that isn't ready gets no requests. The page shows the same message.
- **The Secret also gets `POSTGRES_PORT` and `WEB_PORT`,** because the command copies all of `.env`. The pods read only the password, so your ports have no effect. Copying only one line needs a different command in each shell, or shows the password on the screen.
- **An update isn't free of interruptions.** In the trial, requests failed or waited for a few seconds. That is acceptable here, with one copy of each part.
- **It uses about 1 GB of memory** with Convra running. The spec said 700 MB without it.

**Not proven yet:** Windows, and k3d's own helper images. See "What I tried".

## Approach

```
Browser -> 127.0.0.1:8081 -> k3d load balancer -> Traefik (Ingress) -> web -> /api -> api -> database
kubectl -> 127.0.0.1:6550 -> k3d load balancer -> Kubernetes                    migrations ----^
```

| Choice | Reason |
|---|---|
| A file for the cluster, but the app's port in the command | The version and the safe settings can't be forgotten. Changing the port doesn't change a file in Git |
| Port 6550 for managing the cluster, on 127.0.0.1 | By default k3d opens it to other computers, on a random port |
| The new cluster doesn't become the selected one of `kubectl` | AC3. If the PC has no other cluster, `kubectl` selects it anyway |
| `deploy/base/`, with the namespace in one line | CVRA-24 adds its environments beside it and changes that line. I tried this with a second namespace. No other file has the namespace |
| A StatefulSet for the database | After a pod is deleted, a Deployment can start the new one while the old one is still ending. Two PostgreSQL would then use the same data |
| `imagePullPolicy: Never` for our three images | Kubernetes never looks in Docker Hub for an image with our name. If you forget to load one, the error is clear |
| A Job outside `base/` for the tables | Deploying doesn't run it. CVRA-25 decides how to run it automatically |
| A read-only disk, no root and no extra permissions, for all | It works for the four containers. They write only in `/tmp`, and the database also in its own folders |
| No liveness probe for the database | Kubernetes already restarts it if it ends. A restart during a slow recovery would only start it over |

## API contract and data changes

| Item | Value |
|---|---|
| New address | `GET /alive`: 200, `text/plain`, body `Healthy`. It checks nothing else, not even the settings. It isn't in the OpenAPI document, like `/health` |
| `/health` | Doesn't change |
| Tables and migrations | Don't change |
| Cluster, context and namespace | `convra`, `k3d-convra`, `convra` |
| Services, with their ports | `database` 5432, `api` 8080, `web` 8080. All are inside the cluster |
| Images | `convra-api:latest`, `convra-web:latest`, `convra-migrations:latest`, `postgres:18` |
| Secret | `database`, key `POSTGRES_PASSWORD` |
| Storage | 1 GB, `data-database-0`, made by the StatefulSet |

`/alive` can also be opened as `/api/alive`. It shows nothing private.

**The probes:**

| Pod | Probe | Address | Every | Fails after | Effect |
|---|---|---|---|---|---|
| `api` | Startup | `/alive` | 2 s | 60 failures, 2 minutes | The other two wait. After it fails, restart |
| `api` | Liveness | `/alive` | 10 s | 3 failures | Restart. In the trial, about 1 minute after it froze, with the 30 seconds that Kubernetes gives it to end |
| `api` | Readiness | `/health` | 5 s | 2 failures | No requests |
| `web` | Liveness, readiness | `/` | 10 s, 5 s | 3 failures | Restart; no requests |
| `database` | Readiness | `pg_isready` | 5 s | 3 failures | No requests |

Each check waits up to 5 seconds. `/health` answers in about 2 at most.

## Backend / deploy tasks

All are for `backend-dev`. I ran the files below as they are; use them unless a check fails.

### 1. The liveness address

In `backend/src/Convra.Api/Program.cs`, after `/health`:

```csharp
// Only that the API answers. It runs no checks, so a database problem doesn't restart the API.
app.MapHealthChecks("/alive", new HealthCheckOptions { Predicate = _ => false });
```

In `HealthTests.cs`. I didn't run this test. The existing tests of `/health` don't change:

```csharp
[Theory]
[InlineData("WrongSecret", "1")]
[InlineData("", null)]
public async Task Alive_Answers_WithoutADatabase(string password, string? port)
{
    using var factory = CreateFactory(password, port ?? database.Port);
    using var client = factory.CreateClient();
    using var response = await client.GetAsync("/alive", Cancellation);
    Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    Assert.Equal("Healthy", await response.Content.ReadAsStringAsync(Cancellation));
    await AssertHealth(client, HttpStatusCode.ServiceUnavailable, Unhealthy);
}
```

### 2. The files in `deploy/`

**`deploy/cluster.yaml`**

```yaml
# The local cluster. The port of the app is in the command that creates it: see README.md.
apiVersion: k3d.io/v1alpha5
kind: Simple
metadata:
  name: convra
image: rancher/k3s:v1.36.8-k3s1
# The port that manages the cluster. Without hostIP, other computers could reach it.
kubeAPI:
  hostIP: "127.0.0.1"
  hostPort: "6550"
options:
  k3d:
    timeout: 5m
  kubeconfig:
    updateDefaultKubeconfig: true
    # Another cluster may be the selected one. Every command names its cluster.
    switchCurrentContext: false
```

**`deploy/base/kustomization.yaml`**

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: convra
resources:
  - database.yaml
  - api.yaml
  - web.yaml
  - ingress.yaml
```

**`deploy/base/database.yaml`**

```yaml
apiVersion: v1
kind: Service
metadata:
  name: database
spec:
  selector:
    app.kubernetes.io/name: database
  ports:
    - port: 5432
---
# Not a Deployment: that can start a second PostgreSQL on the same data while the first one ends.
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: database
spec:
  serviceName: database
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: database
  template:
    metadata:
      labels:
        app.kubernetes.io/name: database
    spec:
      automountServiceAccountToken: false
      enableServiceLinks: false
      securityContext:
        runAsNonRoot: true
        # The user postgres of the image, which starts as root by default.
        runAsUser: 999
        runAsGroup: 999
        fsGroup: 999
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: database
          image: postgres:18
          env:
            - name: POSTGRES_DB
              value: convra
            - name: POSTGRES_USER
              value: convra
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: database
                  key: POSTGRES_PASSWORD
          ports:
            - containerPort: 5432
          # Over TCP, because the image first runs a temporary server that listens only on a socket.
          # There is no liveness probe: Kubernetes already restarts it if the process ends, and a
          # restart during a slow recovery would make it start again.
          readinessProbe:
            exec:
              command: [pg_isready, -h, 127.0.0.1, -U, convra, -d, convra]
            periodSeconds: 5
            timeoutSeconds: 5
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              memory: 512Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          volumeMounts:
            # From version 18 on, the image keeps its data in a subfolder of this path.
            - name: data
              mountPath: /var/lib/postgresql
            - name: temporary
              mountPath: /var/run/postgresql
              subPath: run
            - name: temporary
              mountPath: /tmp
              subPath: tmp
      volumes:
        - name: temporary
          emptyDir: {}
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: [ReadWriteOnce]
        resources:
          requests:
            storage: 1Gi
```

**`deploy/base/api.yaml`**

```yaml
apiVersion: v1
kind: Service
metadata:
  name: api
spec:
  selector:
    app.kubernetes.io/name: api
  ports:
    - port: 8080
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: api
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: api
  template:
    metadata:
      labels:
        app.kubernetes.io/name: api
    spec:
      automountServiceAccountToken: false
      # Otherwise Kubernetes adds variables with the names of the Services. One called "postgres"
      # would replace POSTGRES_PORT.
      enableServiceLinks: false
      securityContext:
        runAsNonRoot: true
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: api
          image: convra-api:latest
          # Built on this computer and loaded into the cluster. Never look for it in Docker Hub.
          imagePullPolicy: Never
          env:
            - name: POSTGRES_HOST
              value: database
            - name: POSTGRES_PORT
              value: "5432"
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: database
                  key: POSTGRES_PASSWORD
          ports:
            - containerPort: 8080
          # /alive doesn't depend on the database, so a database problem never restarts the API.
          startupProbe:
            httpGet:
              path: /alive
              port: 8080
            periodSeconds: 2
            timeoutSeconds: 5
            failureThreshold: 60
          livenessProbe:
            httpGet:
              path: /alive
              port: 8080
            periodSeconds: 10
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /health
              port: 8080
            periodSeconds: 5
            timeoutSeconds: 5
            failureThreshold: 2
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              memory: 512Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          volumeMounts:
            - name: temporary
              mountPath: /tmp
      volumes:
        - name: temporary
          emptyDir: {}
```

**`deploy/base/web.yaml`**

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app.kubernetes.io/name: web
  ports:
    - port: 8080
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: web
  template:
    metadata:
      labels:
        app.kubernetes.io/name: web
    spec:
      automountServiceAccountToken: false
      enableServiceLinks: false
      securityContext:
        runAsNonRoot: true
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: web
          image: convra-web:latest
          imagePullPolicy: Never
          env:
            - name: NAMESPACE
              valueFrom:
                fieldRef:
                  fieldPath: metadata.namespace
            # The complete name, because nginx doesn't complete short ones.
            - name: API_URL
              value: http://api.$(NAMESPACE).svc.cluster.local:8080
          ports:
            - containerPort: 8080
          # Its own page, not /api, so the page still opens when the API or the database is stopped.
          readinessProbe:
            httpGet:
              path: /
              port: 8080
            periodSeconds: 5
            timeoutSeconds: 5
          livenessProbe:
            httpGet:
              path: /
              port: 8080
            periodSeconds: 10
            timeoutSeconds: 5
            failureThreshold: 3
          resources:
            requests:
              cpu: 10m
              memory: 16Mi
            limits:
              memory: 128Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          volumeMounts:
            - name: temporary
              mountPath: /tmp
      volumes:
        - name: temporary
          emptyDir: {}
```

**`deploy/base/ingress.yaml`**

```yaml
# Sends every address to web, unchanged. web removes /api, so nothing here may do it.
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web
spec:
  ingressClassName: traefik
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: web
                port:
                  number: 8080
```

**`deploy/migrations.yaml`**

```yaml
# Creates or updates the tables once, and ends. It isn't part of base/: README.md has its command.
apiVersion: batch/v1
kind: Job
metadata:
  name: migrations
spec:
  # Don't repeat a migration that failed.
  backoffLimit: 0
  activeDeadlineSeconds: 300
  template:
    metadata:
      labels:
        app.kubernetes.io/name: migrations
    spec:
      restartPolicy: Never
      automountServiceAccountToken: false
      enableServiceLinks: false
      securityContext:
        runAsNonRoot: true
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: migrations
          image: convra-migrations:latest
          imagePullPolicy: Never
          env:
            - name: POSTGRES_HOST
              value: database
            - name: POSTGRES_PORT
              value: "5432"
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: database
                  key: POSTGRES_PASSWORD
            # Where the program unpacks its files, because the rest of the disk is read-only.
            - name: DOTNET_BUNDLE_EXTRACT_BASE_DIR
              value: /tmp
          resources:
            requests:
              cpu: 50m
              memory: 128Mi
            limits:
              memory: 512Mi
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: [ALL]
          volumeMounts:
            - name: temporary
              mountPath: /tmp
      volumes:
        - name: temporary
          emptyDir: {}
```

### 3. Documentation

| File | Change |
|---|---|
| `deploy/README.md` | The guide for this way. Keep the sentence about secret values. Contents below |
| `README.md` | "There are three ways": add the column "Kubernetes" to the table, with port 8081, its own data, k3d as a requirement, and a link to `deploy/README.md`. No commands here. In "Repository layout", the row of `deploy/` |
| `backend/README.md` | "Endpoints": the row of `/alive`. "Tables": in the cluster, its own command creates them. "In the image of the API": Kubernetes also gives it the password |

**`deploy/README.md` has, in this order:**

1. **When to use it**, that its data is its own and starts empty, and what is in each file.
2. **Install:** Docker running, `kubectl` (`kubectl version --client`), and k3d 5.9.0 or later: `winget install k3d.k3d`, `choco install k3d` or `scoop install k3d`. The first use needs internet. `docker info` must say "Cgroup Version: 2".
3. **First time, update, stop, start and delete**, with the commands of this plan. Say that command 9 ends with "Done." and 10 with "condition met". After the first deployment, the page can need one more minute, while the cluster installs Traefik.
4. **Which commands delete the data**, in bold: deleting the cluster, the namespace `convra` or the storage `data-database-0`.
5. **Change the port.** For a new cluster, write another number in command 1. For an existing one, use these two commands **in this order**. The data stays:

   ```
   k3d cluster edit convra --port-delete "127.0.0.1:8081:80@loadbalancer"
   k3d cluster edit convra --port-add "127.0.0.1:8082:80@loadbalancer"
   ```

   In the other order, k3d 5.9.0 leaves the new port without an answer. Running both commands again, first deleting that port, repairs it.
6. **Change the password.** Run these, then commands 3 and 11. The new password must also be in `.env` before command 3:

   ```
   kubectl --context k3d-convra -n convra exec database-0 -- psql -U convra -c "ALTER USER convra PASSWORD 'NewPassword'"
   kubectl --context k3d-convra -n convra delete secret database
   ```

7. **See what happens:**

   | Task | Command |
   |---|---|
   | Pods, and their restarts | `kubectl --context k3d-convra -n convra get pods` |
   | Why a pod doesn't start | `kubectl --context k3d-convra -n convra describe pods` |
   | Logs | `kubectl --context k3d-convra -n convra logs deployment/api`, or `deployment/web`, `statefulset/database`, `job/migrations` |
   | Stop only the database | `kubectl --context k3d-convra -n convra scale statefulset/database --replicas 0`. Start it with `--replicas 1` |

8. **Solve problems:**

   | What you see | What to do |
   |---|---|
   | `CreateContainerConfigError` | The Secret is missing. Run command 3. The pods continue by themselves |
   | `ErrImageNeverPull` | Run commands 4 and 5 |
   | The page opens, but the lists show an error | The tables are missing. Run commands 8 to 10 |
   | Command 10 says "timed out" | The migration failed. The reason is in command 9. Solve it and run 8 to 10 again |
   | "password authentication failed" | The password of `.env` isn't the one of the database: "Change the password" |
   | The change in the code doesn't appear | Run all the update steps. Loading an image isn't enough |
   | Port 8081 is refused when creating | Use another number. If it is 6550, change `hostPort` in `cluster.yaml` |

## Frontend tasks

None.

## Test strategy

The tester runs the commands of the README in bash and records the evidence. "Windows" means that you also check it before merging, with the list in the spec.

| Criteria | Method |
|---|---|
| AC1 | Tester: a new cluster, its version and Traefik. **Windows**, also the installation of k3d |
| AC2 | Tester: the listening ports, with `docker ps`. **Windows:** `docker ps` shows only `127.0.0.1` |
| AC3 | Tester: another context selected before, and still selected and unchanged after every command |
| AC4, AC14 | Tester: all the steps from zero, and the flows in a browser. **Windows** |
| AC5 | Tester: read the files, look for passwords, and deploy without the Secret |
| AC6 | Tester: `id` in the three pods, and the user of the migrations image. `runAsNonRoot` in the four |
| AC7 | Tester: delete `database-0`; stop and start. **Windows**, also restarting Docker Desktop |
| AC8 | Tester: change a visible text and the API, without committing, and update |
| AC9 | Tester: the variables of the API pod |
| AC10 | Tester: an empty database, a second run, and a run with the database stopped, which must fail |
| AC11 | `HealthTests`: the new test and the existing ones, in the check `backend` |
| AC12 | Tester: 5 minutes without the database, the messages in a browser when loading and when saving, "Try again" and the restart count. **Windows**, for a short time |
| AC13 | Tester: freeze the API's process with `kill -STOP` |
| AC15 | Tester: `/api/health`, a 400, a 404 and a 409, and encoded characters. The three forms of "Please notice" are the accepted difference |
| AC16 | Tester: a fake `web` that counts requests and closes, resets, gives 503 or is slow. For `web` itself, CVRA-22 proved it and `web` doesn't change |
| AC17 | Tester: delete the API pod |
| AC18 | Tester: the full app and daily development running, with their data compared before and after. **Windows** for the full app |
| AC19 | Tester: another port in a new cluster and in an existing one, with data |
| AC20 | Tester: follow the READMEs, and run the commands of "Checks". The pull request shows the same three checks |

**Only Windows can prove:** the installation, the commands in PowerShell 5.1, k3d's own helper images, and the restart of Docker Desktop.

**For the agents in this cloud session only.** Don't put any of this in the repository:

- Builds need local copies of the .NET SDK and Node images with the proxy's certificate, as in CVRA-22. Never use `--pull`.
- The scratch folder `/tmp/cvra23` may still exist. `env.sh` has the extra options for `k3d cluster create`: the proxy, and two settings for the limits of this machine (cgroups version 1, and process priorities). `bin/` has the tools, and `proxy/` and `tools/` the two helper images, built from k3d's source.
- `/tmp/cvra23/fwd/f.py` forwards the containers to the proxy. Start it and `dockerd` first.

## Risks

| Risk | What reduces it |
|---|---|
| **Windows isn't tested** | No scripts, and simple quotes. Your check is before the merge |
| The port 6550 or 8081 is taken after the PC restarts, and the cluster doesn't start | Close the other program, or change the port. The README has it |
| k3d calls `cluster edit` experimental, and it has the error described above | The exact order was tried, and the data stayed. Creating the cluster again also works, but deletes the data |
| Stopping the cluster cuts PostgreSQL off after 10 seconds | PostgreSQL recovers by itself when it starts. The saved product was still there each time |
| A later change breaks `deploy/`, and no check on GitHub notices | Accepted in Q3 |
| `postgres:18` is now in one more place | The documentation of this story must say it: also in `deploy/base/database.yaml` |

**Rules for later stories.** CVRA-24: each environment needs its own namespace, Secret and Ingress host; two with the same address `/` collide. CVRA-25: give the Job the namespace of each environment. CVRA-26: replace `imagePullPolicy: Never`, `latest` and the Ingress class `traefik`.

## What I tried

On 2026-12-28, on Linux with Docker 29.10.2, k3d 5.9.0, k3s 1.36.8 and kubectl 1.36.2, with the real Convra images, the `/alive` address and the files above, in a copy outside the repository. The cluster was deleted afterwards.

**It worked:**

- **All the steps**, from an empty cluster to a saved product. Creating the cluster took 16 seconds and loading the images 9.
- **Another cluster selected before:** it stayed selected. Ports 8081 and 6550 listened only on `127.0.0.1`.
- **Migrations:** an empty database, nothing to apply, and a stopped database, which command 10 reported as a failure. With a read-only disk it first failed; `DOTNET_BUNDLE_EXTRACT_BASE_DIR` fixes it.
- **Database stopped for 5 minutes:** no restarts. In a browser, the page showed "The products could not be loaded.", and "Try again" worked after it returned.
- **A frozen API** was restarted after 1 minute. A deleted API pod and a deleted database pod came back. The first request after the database returned gave an error once, as the backend README already says.
- **Traefik:** `POST`, `PUT` and `DELETE` reached a fake `web` with two copies exactly once each, when it closed, reset, gave 503 or was slow.
- **Service names:** `POSTGRES_PORT` was 5432 in the API, although `.env` had another number.
- **Without the Secret**, the pods waited, and continued when it was created. A `.env` with Windows line endings also worked.
- **An update, a changed password, a changed port, stop and start, and a restart of Docker**, with the product still there.
- **Commands:** PowerShell 7.4 on Linux passed 15 of them to the programs exactly like bash. `rollout status` for several parts also works with kubectl 1.32 and 1.34.

**How it differed from a normal PC:** the network refused k3d's two helper images, so I built both from k3d's source, on another base image. The cluster also needed the settings named in the test strategy.

**Not tried:** Windows, PowerShell 5.1, the new automated test, the full app or daily development at the same time, the web app's messages when saving without a database, and adding or editing from the browser in the cluster.

**Checked in documentation:** [k3s 1.36.8 is the newest 1.36](https://documentation.suse.com/cloudnative/k3s/latest/en/release-notes/v1.36.X.html), [k3d 5.9.0 is the latest](https://github.com/k3d-io/k3d/releases?page=1), [AWS supports 1.36 until August 2027](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html), [Docker Desktop installs kubectl](https://docs.docker.com/desktop/features/kubernetes), and [a Deployment replaces a deleted pod at once](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). The name `k3d.k3d` for winget comes from an unofficial page.
