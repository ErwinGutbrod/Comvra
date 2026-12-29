# CVRA-23: Deploy to a local Kubernetes cluster

## User story
As a developer, I want the app deployed to a local Kubernetes cluster so that deployments can be validated before AWS.

**Kubernetes** runs containers and keeps them running. The words used here:

| Word | Meaning |
|---|---|
| Cluster | The computers that Kubernetes uses. Here, a container inside Docker Desktop plays that part |
| Pod | One running copy of a part of the app |
| Deployment | Says which image to run, and starts a new pod if one is lost |
| Service | A fixed name and address for the pods of one part, such as the API |
| Ingress | The rule that lets the browser in. A program in the cluster, the **ingress controller**, applies it |
| Readiness probe | A repeated question: can this pod receive requests? If not, it gets none for now |
| Liveness probe | A repeated question: is this pod stuck? If so, Kubernetes restarts it |
| Secret | Where the cluster keeps a password |

## Scope / Out of scope
In scope:
- A documented command that creates the cluster, and others to stop, start and delete it (Q1).
- The files in `deploy/` that define the database with its storage, the API, the web app and the Ingress.
- Getting the images of CVRA-22 into the cluster, without a registry.
- A new address in the API for the liveness probe.
- A documented way to create the tables in the cluster (Q2).
- The READMEs.

Out of scope:
- Development, staging and production environments, and one command for each (CVRA-24). This story has one environment.
- Migrations that run by themselves in each deployment, before the new API, and stop it if they fail (CVRA-25).
- AWS, a registry and any cloud resource (CVRA-26).
- HTTPS, sign-in, opening the app from another computer, more than one copy of each part, and backups.
- Changes to screens, messages, tables or existing endpoints.

**After this story there are three ways to run Convra.** The first two don't change.

| | Daily development | Full app with Compose | Kubernetes, new |
|---|---|---|---|
| Use it to | Change the code | Use the app | Check the deployment before AWS |
| Address | `http://localhost:5173` | `http://localhost:8080` | `http://localhost:8081` |
| Data | Shared by these two | Shared by these two | **Its own, and it starts empty** |

**Assumptions.** These are small choices, settled here. Approving the spec approves them too.
- **The database runs inside the cluster, with its own data.** Jira asks for database storage there. Your products of the other two ways don't appear, and nothing done in the cluster can damage them.
- **The password** is the `POSTGRES_PASSWORD` of your `.env`. A documented command copies it to a Secret in the cluster. No file in Git has it.
- **The port is 8081**, and a documented setting changes it. Only this PC can open the app or manage the cluster.
- **Only `web` is behind the Ingress**, which sends it every address unchanged. `web` already removes `/api`, so nothing else does.
- **The API is "ready" when `/health` is healthy**, and "alive" when the new address answers. The new address doesn't look at the database. `web` is checked with its own page, not through the API.
- **The Kubernetes version is fixed** in the command: 1.36, which AWS also supports today. The plan confirms the exact number.
- The plan chooses the format of the files, their names and the limits of memory. The files must be easy to turn into the shared base that CVRA-24 needs. The plan also lists every file outside `deploy/` and `backend/`.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers, given as (Q1) to (Q3). "The app address" is `http://localhost:8081`.

Jira criterion 1, a local cluster is created by a documented command:
- **AC1** Given a PC with Docker running and the tools that the README lists, when the documented command is run in PowerShell or Linux, then it creates a cluster with the fixed Kubernetes version and an ingress controller, and ends without an error. (Q1)
- **AC2** Given the new cluster, when the ports on the PC are listed, then the app's port and the port that manages the cluster listen only on `127.0.0.1`.
- **AC3** Given another cluster on the same PC, when the documented commands are run, then they change only Convra's cluster, even if the other one is the selected one.

Jira criterion 2, Deployments, Services, Ingress and storage:
- **AC4** Given a new cluster, a `.env` and the images built on this PC, when the README's steps are followed in order, then the database, the API and the web app run and are ready, without a registry of our own.
- **AC5** Given the files in Git, when they are read, then they define the Deployments, the Services, the Ingress and the database storage, and contain no password. If the Secret is missing, the pods that need it don't start, and the README says how to see why.
- **AC6** Given the running pods, when the user of each Convra process is read, then none is root, including the database and the step that creates the tables. Kubernetes is told to refuse root for them.
- **AC7** Given products saved in the cluster, when the database pod is deleted, or the cluster is stopped and started, then they are still there. The README says which commands delete the data, and marks them.
- **AC8** Given a change in the code, when the README's update steps are followed, then the cluster runs the new version and the data stays.
- **AC9** Given the names that Kubernetes gives to the Services, when the API starts, then its `POSTGRES_PORT` is still a number, and it connects to the database.
- **AC10** Given a new database in the cluster, when the documented command for the tables is run, then it creates them and says if it worked. Running it again changes nothing. The API never creates or changes tables. (Q2)

Jira criterion 3, probes:
- **AC11** Given the API without a database, when its liveness address is opened, then it answers 200. `/health` still answers as before. An automated test proves both.
- **AC12** Given the running app, when the database is stopped for 5 minutes, then the API and `web` pods aren't restarted. The page still opens and shows the messages of CVRA-21 for "no clear answer". When the database returns, "Try again" works, and nobody restarts anything.
- **AC13** Given an API that is running but no longer answers its liveness address, when the probe fails several times, then Kubernetes restarts it. A slow first start isn't treated as a failure.

Jira criterion 4, usable through the Ingress:
- **AC14** Given the app address, when a person adds, edits and deletes a product and an entry, then the screens and messages are the same as in the other two ways.
- **AC15** Given the app address, when `/api/health` is opened, then the answer is the one of the API's `/health`. The method, body, parameters and special characters of any `/api/...` address reach the API unchanged, with `/api` removed once. Errors 400, 404 and 409 reach the browser unchanged. Exception, approved with the plan: Traefik changes `//` to `/`, `/a/../b` to `/b`, and a literal `;` in the parameters to `&`. The web app sends none of them.
- **AC16** Given a request that saves something, when the API fails or is slow, then neither the Ingress nor `web` sends it a second time.
- **AC17** Given the API pod deleted, when Kubernetes has started another, then the app works again without restarting `web`.

Together with the rest:
- **AC18** Given the full app on 8080 and daily development on 5173 and 5080, when the cluster is created, used, stopped and deleted, then they keep working and their data doesn't change.
- **AC19** Given port 8081 in use, when the README's instructions to change it are followed, then the app opens on the other port. The README says if this deletes the cluster's data.
- **AC20** Given the READMEs, when a developer reads them, then they explain what to install, when to use this way, and how to create, deploy, update, stop, start and delete, read the logs, and solve common problems. The existing checks still pass with the same names. (Q3)

## Edge cases
- **Docker Desktop restarts:** the cluster doesn't start again by itself, like the full app of CVRA-22. `k3d cluster start convra` starts it, with its data. (Corrected on 2026-12-28 after the check on Windows. The approved text said that it started again.) It used about 700 MB of memory in the trial, without Convra, so the README recommends stopping it when it isn't needed.
- **Deleting the cluster deletes its database.** So does deleting the storage or the namespace, the group of names where Convra lives.
- **Password changed in `.env` later:** the database keeps the old one, as in Compose. The README says what to do.
- **`/health` says "Healthy" without tables.** The API then looks ready, but the lists fail. The README has this case. (Q2)
- **A rebuilt image with the same name:** Kubernetes doesn't notice it. The update steps must load it and start new pods.
- **Images and Docker Desktop:** in the trial, k3d loaded images built on the PC, but failed with images downloaded from Docker Hub for several kinds of processor. The cluster can download `postgres:18` itself. Only the three Convra images need loading.
- **`web` needs the complete name of the API's Service**, because nginx doesn't complete short names (rule of CVRA-22).
- **If the page depended on the database, it would disappear with it.** In the trial, a pod that wasn't ready gave 503 instead of the page. That is why `web` is checked only with its own page.
- **First creation:** it needs internet and is slower.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-28.

1. **Which tool creates the cluster?** Recommended: **k3d**. It runs k3s, a small and complete Kubernetes, in a container.

   | | k3d (recommended) | kind | Docker Desktop's Kubernetes |
   |---|---|---|---|
   | To install on Windows | k3d, with `winget`, Chocolatey or Scoop | kind, with `winget` or Chocolatey | Nothing |
   | Created by one command | Yes | Yes | No documented command: in its settings window |
   | Fixed Kubernetes version | Yes | Yes | Can be chosen in its "kind" mode, by hand. Not in "kubeadm" mode |
   | Ingress controller | Included: Traefik | Needs `cloud-provider-kind`, a second program that stays open, as administrator on Windows; or another controller | None mentioned in its documentation |
   | Images built on the PC | One command | One command | A user reports that "kind" mode doesn't see them. "kubeadm" mode does |
   | Data after a stop and start | Kept: tried | Not tried | A user reports a cluster that didn't return after a restart, in July 2026. Not confirmed as fixed |
   | Like AWS EKS | Same Kubernetes files. Ingress controller and storage differ | The same | The same |
   | Latest version | 5.9.0, June 2026 | 0.33.0, August 2026 | Comes with Docker Desktop |

   `kubectl`, the program that sends orders to a cluster, is needed in the three cases. Docker Desktop for Windows already includes it.
   - Consequence: you install one program, and one command gives a cluster that can already receive the browser. k3d has had only one release in 2026, but isn't archived. The Kubernetes inside it is chosen separately and is recent: k3s 1.36.8, of 2026-12-16, with Traefik 3.8.1.
   - Alternative, kind: it is made by the Kubernetes project and is closer to the standard version. But the Ingress needs another program and more steps on Windows.
   - Alternative, Docker Desktop: nothing to install. But creating the cluster means following clicks, so Jira's "by a documented command" isn't really met, and you must add an ingress controller.
   - None of them is like AWS in everything. There, the Ingress controller, the storage and the database are different, and CVRA-26 decides them.
2. **Who creates the tables in the cluster, until CVRA-25?** The API never does it, and a new database is empty. Recommended: a separate documented command, which runs the migrations image of CVRA-22 once inside the cluster. You run it after the first deployment and after each new migration.
   - Consequence: the app is usable in this story, and CVRA-25 keeps its work: running it automatically, before the new API, and stopping if it fails. Until then, if you forget the command, the lists show an error.
   - Alternative: do the automatic step now. There is no command to forget, but this story takes most of CVRA-25, and becomes larger to review.
3. **Do the checks on GitHub also test the cluster?** Recommended: not in this story. The tester checks it by hand and records the evidence. Only the new liveness address gets an automated test, in the existing check.
   - Consequence: a run stays at about 7 of the 2,000 free minutes per month. But a later change can break the files in `deploy/` without a warning.
   - Alternative: create a cluster in every pull request and open the app in it. It finds those errors, but costs perhaps 3 to 5 more minutes per run. **Estimate, not measured:** about 165 to 200 runs per month instead of 285. It can be added later, for example with CVRA-25.

## What was checked, and what wasn't
On 2026-12-28.

**Tried in the cloud session**, on Linux with Docker 29.10.2, k3d 5.9.0 and k3s 1.36.8, with small test containers and `postgres:18`:
- One command created the cluster in about 10 seconds, with its images already downloaded. Traefik and a storage type were included.
- An image built there was loaded without a registry and ran. A request to `127.0.0.1:8081/api/health?x=1` reached the container through the Ingress with the same address.
- PostgreSQL ran as user 999, not root. A saved row was still there after deleting its pod, and after stopping and starting the cluster.
- With the database stopped for 15 seconds, a pod whose readiness depended on it stopped receiving requests, but wasn't restarted. It recovered by itself.
- By default, the port that manages the cluster was open to other computers (`0.0.0.0`). With an option, it listened only on `127.0.0.1`. AC2 comes from this.
- Loading images downloaded from Docker Hub failed with "content digest not found". Saving them first for one kind of processor worked.

**The trial wasn't a normal installation.** The session's network refused k3d's two helper images. One was replaced by an empty container, and the other, the load balancer in front of the cluster, was turned off. k3d was compiled from its source. The cluster also needed two settings for the limits of this session: one for its old version of cgroups, the part of Linux that limits memory and processor, and one for process priorities. Neither should be needed on a normal PC.

**Read in documentation, not tried:** the kind and Docker Desktop columns, the installation on Windows, and the AWS versions. The two user reports are from a forum, not from Docker.

**Not checked:** anything on Windows, any Convra image in a cluster, k3d with its load balancer, the migrations image in a cluster, whether Traefik ever repeats a request, and `api` and `migrations` with a read-only disk. The plan or the tests must cover them. From general knowledge, recent Kubernetes needs version 2 of cgroups. On the PC, `docker info` shows it as "Cgroup Version".

**Sources:**
- k3d: [releases](https://github.com/k3d-io/k3d/releases?page=1), [installation](https://github.com/k3d-io/k3d), [Ingress](https://github.com/k3d-io/k3d/blob/main/docs/usage/exposing_services.md), [images](https://github.com/k3d-io/k3d/blob/main/docs/usage/importing_images.md), [Chocolatey](https://community.chocolatey.org/packages/k3d), [winget](https://wingetgui.com/apps/k3d-k3d) (not an official page)
- k3s: [versions of 1.36, with Traefik](https://documentation.suse.com/cloudnative/k3s/latest/en/release-notes/v1.36.X.html)
- kind: [quick start](https://kind.sigs.k8s.io/docs/user/quick-start), [Ingress](https://kind.sigs.k8s.io/docs/user/ingress/), [cloud-provider-kind](https://github.com/kubernetes-sigs/cloud-provider-kind)
- Docker Desktop: [Kubernetes](https://docs.docker.com/desktop/features/kubernetes), [local images, forum](https://forums.docker.com/t/docker-desktop-kubernetes-provisioned-by-kind-doest-share-the-same-registry-cache-as-docker-engine/147992), [restart, forum](https://forums.docker.com/t/kubernetes-does-not-survive-docker-desktops-restart/152137)
- [AWS EKS versions](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html)
- [Retirement of ingress-nginx](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/): a different program from the nginx inside `web`, which isn't affected. This spec doesn't use it

## What the human checks on Windows before merging
With Docker Desktop running, and the commands of the README:
1. Run `docker info`. "Cgroup Version" is 2.
2. Install k3d, and run `k3d version` and `kubectl version --client`. Both answer.
3. Start the full app with Compose, and keep it running.
4. Create the cluster, load the images, deploy, and create the tables. No command ends with an error.
5. Open `http://localhost:8081`. It says "There are no products yet." Your products are still at `http://localhost:8080`.
6. In the cluster's app, add a product with an entry, edit them and delete one. The screens are the same.
7. Open `http://localhost:8081/api/health`. It says "Healthy".
8. Stop only the cluster's database, with the README's command. The page still opens and shows an error. Start it again and press "Try again": the list returns, and the restart count of the API is still 0.
9. Stop the cluster and start it. The product is still there.
10. Restart Docker Desktop with the cluster running, and start the cluster with the README's command. The app returns, with its data. (Corrected: the approved text expected it to return by itself.)
11. Delete the cluster. The app on 8080 still works, with its products.
