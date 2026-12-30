# CVRA-33: Rename the app to COMVRA

## User story
As the owner of the product, I want the app to use its right name, COMVRA, so that new work and the first shop owner never see the misspelled one.

"Convra" is a typing error. On 2026-12-29 Erwin searched INPI, and COMVRA didn't appear. That is a first look, not a legal check.

## Scope / Out of scope
In scope: the names in the table, in files and in file and folder names; the guides; a guide for moving a PC; the Confluence pages, after the merge.

| Where | Today | New |
|---|---|---|
| What people read: page title, main heading, "Convra API", guides, comments | `Convra` | `COMVRA` |
| .NET: solution, projects, folders, namespaces, `ConvraDbContext`, `Convra.Api.dll` | `Convra` | `Comvra` |
| Docker: Compose project, the three images, `convra-e2e` | `convra` | `comvra` |
| Database name and user: Compose, the cluster, the defaults in `Database.cs`, tests | `convra` | `comvra` |
| Kubernetes: cluster, context `k3d-convra`, namespace | `convra` | `comvra` |
| npm package `convra-frontend`, temporary folders of the tests | `convra` | `comvra` |

Out of scope:
- Logo, colors and the formal trademark search.
- The Jira key CVRA, and the files already in `specs/`.
- Changes to screens, tables, endpoints, ports or settings, except the name.
- `main`, which keeps its content until the next release.

**Assumptions.** Approving the spec approves them too.
- **Code uses `Comvra`, not `COMVRA`.** It follows the .NET style, as in `ComvraDbContext`. Docker and Kubernetes need lowercase.
- **The migration keeps its id**, `20261227060727_CreateProductsAndInventoryEntries`, and its file name. Only the namespaces and class names inside change.
- **The guide for moving a PC is `docs/rename-to-comvra.md`.** It must mention the old name, so it is an exception in AC3. It can be deleted when no PC needs it.
- **The folder on the PC keeps its name.** Git doesn't use it, and renaming it could break tools that remember its path.
- **Confluence pages of old stories also change**, because their paths and commands would no longer exist. Links to GitHub stay: they redirect.
- The plan says who changes the files outside `backend/`, `deploy/` and `frontend/`, such as `compose.yaml`, `CLAUDE.md` and `.claude/`.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, title and heading:
- **AC1** Given the web app, when it opens, then the browser tab and the main heading say COMVRA. An automated test proves both.

Jira criterion 2, code and local names:
- **AC2** Given the branch, when the names in the table are read, then each one has its new form, and the OpenAPI document says "COMVRA API".
- **AC3** Given the branch, when `git grep -in convra -- ":!specs"` and `git ls-files ":!specs" "*[Cc]onvra*"` run, then they find only these exceptions:
  - `docs/rename-to-comvra.md`, and links to it
  - the key `Convra` of the Confluence space in `CLAUDE.md`, if it stays (Q2)
  - addresses of the GitHub repository. There are none today
- **AC4** Given a database with the migration applied by `develop`, and data, when the migrations of the branch run on it, then nothing is applied again and the data stays. The model has no pending changes.

Jira criterion 3, guides:
- **AC5** Given a PC without the old version, when the commands of the four READMEs for the three ways to run the app are followed, then they work with the new names.

Jira criterion 4, Confluence, after the merge:
- **AC6** Given the pages listed below, when doc-writer finishes, then their text and titles use the new name. Exceptions: addresses, the space key, and one sentence in Release notes that explains the change. The search `text ~ "convra*" OR title ~ "convra*"` finds only exceptions. It may miss names with a hyphen, such as `k3d-convra`, so each page is also read.

Jira criterion 5, moving a PC:
- **AC7** Given a PC with the old containers and cluster, when the guide is followed in order, in PowerShell or Linux, then the three ways run with the new names and no port collides. The guide covers, in this order:
  1. Close Visual Studio, and stop the API and the web app.
  2. Stop the old containers and the old cluster.
  3. Get the new code, and delete what stays behind: `backend/.vs` and the old project folders with only `bin` and `obj`.
  4. Check `.env`.
  5. Start each way.
  6. Check that it works, and only then delete the old volume, cluster and images.
- **AC8** Given the guide, when it is read, then it says what happens to the data: the new database is empty, the old one stays on disk until its volume is deleted, and the cluster has a separate database. Each command that deletes data is marked. (Q1)
- **AC9** Given a `.env` with other ports, such as `POSTGRES_PORT=15432`, when the guide is followed, then the ports and the password stay the same. The guide assumes neither 5432 nor 8081, and says how to choose the port of the new cluster.
- **AC10** Given a `.env` with `POSTGRES_DB` or `POSTGRES_USER`, when step 4 is followed, then the old values are removed. `.env.example` never had them, but the API accepts them.

Jira criterion 6, checks:
- **AC11** Given the pull request, when its checks run, then `frontend`, `backend` and `e2e` pass, with those same names.

**Confluence pages with the old name** (20, found on 2026-12-29): Convra (the home page), Architecture, Operations, Release notes, Repository guide, User guide, and the 14 pages from CVRA-10 to CVRA-23. "Agent development workflow" and "Development" have it only in links.

## Edge cases
- **Old containers still running:** the new database doesn't start, because the port is taken. In the trial, stopping the old project and starting again solved it.
- **After getting the new code, a plain `docker compose down` doesn't stop the old containers.** `docker compose -p convra --profile app down` does. It keeps the data. With `-v`, it deletes it.
- **The old cluster also uses port 6550**, which manages it, so it must be stopped before creating the new one, even with another app port.
- **Visual Studio open during the change:** it can lock files or create the old folders again.
- **Going back to a branch with the old name:** the old names and the old data return. Stop the new containers first.
- **Another story branch open at the same time** would conflict in most files. Merge this one before starting the next.

## What only Erwin can rename
| What | When | What happens |
|---|---|---|
| Confluence space, **name only** | Just before the merge, because `CLAUDE.md` will say COMVRA | Addresses use the key, so they don't change. The key can be changed separately (Q2) |
| Jira project, **name only** | At the same time | The key CVRA, the links and the filters keep working |
| GitHub repository, to `Comvra` | Last: after the pages are published, the story is in Finalizada and no session is working | GitHub redirects links, `clone`, `fetch` and `push`. **Never create another repository with the old name:** it breaks the redirects. On the PC, run `git remote set-url origin https://github.com/ErwinGutbrod/Comvra.git` |
| Claude project | Any time. Best with the repository | Not verified: expected to change only the label |

**After the repository is renamed, start a new Claude session.** Current sessions have access to the repository by its old name, and may lose it. Check that the Claude GitHub App has access to the new name, and that the project's settings list it. If they don't, add it again. Anthropic's documentation doesn't mention renamed repositories, so this isn't verified.

## Open questions
**Answered on 2026-12-29:** the human approved both recommendations: start clean, and keep the key of the space.

1. **Copy the local data, or start clean?** Recommended: **start clean**, if the products on the PC are only test data. The app has had no release, and the guide stays short. Nothing is lost at once: the old volume stays until you delete it.
   - Alternative: copy it. The guide gets about six more commands, which must run while the new database is empty. It worked in the trial. Choose this if you typed products that you want to keep.
   - In both cases, the cluster starts clean, because it is only for checking deployments.
2. **Change the key of the Confluence space too?** It is `Convra`, and it appears in the address of every page. Recommended: **keep it**, and change only the name. Only the team sees it, and it can change later.
   - Alternative: change it with the name. An administrator can do it in the space settings. An answer in Atlassian's forum says that old links redirect. The help page doesn't confirm it, and warns that connected apps need the new key.

## What was checked, and what wasn't
On 2026-12-29.

**Tried**, on Linux with Docker 29.10.2 and Compose 5.8.1, `compose.yaml` with both names and port 15432. Only the database ran, with small test tables:
- The port collision, and stopping the old project with `-p convra` from the new file.
- The copy, with `pg_dump` and `psql`: accents, ids and the list of applied migrations arrived, and the tables belong to the new user. A second copy stopped with an error and changed nothing.

**Read in documentation, not tried:** [renaming a GitHub repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository), [the name](https://support.atlassian.com/confluence-cloud/docs/change-the-space-name-and-logo/) and [the key](https://support.atlassian.com/confluence-cloud/docs/change-the-space-key/) of a Confluence space, [its redirects, forum](https://community.atlassian.com/forums/Confluence-Cloud-Admins/Rename-space-key-is-coming-soon-all-editions/td-p/2815847), and [the details of a Jira project](https://support.atlassian.com/jira-work-management/docs/edit-a-projects-details/).

**Not checked:** anything on Windows, k3d, the real migration with the new names (AC4), and what Claude does after the repository is renamed.

## What the human checks on Windows before merging
Follow `docs/rename-to-comvra.md` with the story's branch, using your own ports. Don't delete the old volume or cluster until the end.
1. Stop everything old and get the branch. `docker ps` shows no container that starts with `convra` or `k3d-convra`.
2. Open `backend/Comvra.slnx` in Visual Studio, start the database, apply the migrations, and run the API and the web app. The tab and the heading say COMVRA.
3. Start the full app. The list has the data that you chose in Q1.
4. Create the new cluster on your port, deploy, and open the app. The list is empty.
5. Delete the old volume, cluster and images with the guide. The app still works.
