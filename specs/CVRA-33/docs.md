# CVRA-33: documentation

Draft for publishing to Confluence after the merge. The steps for a computer with the old version are only in [docs/rename-to-comvra.md](../../docs/rename-to-comvra.md).

## Behavior

The app is now called COMVRA. The old name, "Convra", was a typing error.

- The browser tab, the main heading and the title of the OpenAPI document ("COMVRA API") have the new name.
- The solution, the projects, the images, the database, the local cluster and the guides have it too.
- Nothing else changed: the screens, endpoints, tables, ports and settings are the same.
- **On a computer with the old version, the new database starts empty.** The old one stays on disk until its volume is deleted. The local cluster has a separate database, and the new cluster also starts empty.

## Technical details

| Form | Where |
|---|---|
| `COMVRA` | What people read: page title, heading, "COMVRA API", guides |
| `Comvra` | .NET: `backend/Comvra.slnx`, `Comvra.Api`, its two test projects, namespaces, `ComvraDbContext` |
| `comvra` | Compose project, database and its user, cluster, namespace, and the npm package `comvra-frontend` |
| `comvra-api`, `comvra-migrations`, `comvra-web` | The three images |
| `comvra-e2e` | The Compose project of the end-to-end tests |
| `k3d-comvra` | The `kubectl` context of the local cluster |

- **Migration:** there is no new one. The existing one keeps its id and its file names, so a database that already has it isn't changed.
- **Volume:** Compose names it after the project, so the new one is `comvra_database-data`.
- **Tests:** `products.e2e.ts` checks the page title and the main heading, and `ApiTests` checks the title of the OpenAPI document.
- **What keeps the old name:** the key of the Confluence space, the files of earlier stories in `specs/`, the guide for moving a computer and the line of the README that links to it, and, until it is renamed, the GitHub repository. `main` keeps it until the next release.

### Rules for later stories

| Story | Rule |
|---|---|
| All | Write `COMVRA` in text, `Comvra` in .NET names, and `comvra` where lowercase is needed, such as Docker, Kubernetes, npm and the database |
| All | Don't change the id or the file names of a migration that is already in develop, also in a rename |
| All that write in Confluence | The space is called COMVRA, but its key and its addresses keep `Convra`. Don't "correct" them |
| All that link to GitHub | Before the repository is renamed, use its old address. Afterwards, use the new one in new links. The old links redirect |
| All | **Never create a GitHub repository with the old name.** It would break the redirects |
| All that change the title or the main heading | Correct the check in `products.e2e.ts` |
| Any that renames something again | Search with `git grep -i` and `git ls-files`. Besides `backend/`, the names are in `compose.yaml`, `deploy/`, `.github/workflows/ci.yml`, `frontend/e2e/` and the guides |

## User guide

People who use the app do nothing: only the name on the screen changes.

A developer with the old version follows [Move to the new name](../../docs/rename-to-comvra.md) **once on each computer**. It keeps the password and the ports of `.env`. The old data is deleted only in its last step. A computer without the old version follows the READMEs as usual.

## Known limits

- **Tested on Linux.** At the time of this draft, nothing was tested on Windows. The human checks it before the merge, with the list at the end of the [spec](spec.md#what-the-human-checks-on-windows-before-merging). Add the result when publishing.
- The old data isn't copied to the new database.
- No check on GitHub tests `deploy/`. The tester created a cluster by hand; see its limits in the [test report](test-report.md#limits).
- INPI was searched on 2026-12-29, and COMVRA didn't appear. That is a first look, not a legal check.

## Test counts

Backend: 368 tests (55 unit and 313 integration). Frontend: 415. End-to-end: 9. The numbers didn't change.

## Publishing map

All 23 pages of the space were read on 2026-12-29. Publish only after the merge, and link CVRA-33 and PR #18.

### Order

| Step | Who | What |
|---|---|---|
| 1 | Erwin, just before the merge | Renames the Confluence space and the Jira project to COMVRA. **Only the names:** the keys `Convra` and `CVRA` stay |
| 2 | Erwin | Merges PR #18 |
| 3 | doc-writer | Confirms the merge, edits the pages below, checks them, and moves CVRA-33 to Finalizada |
| 4 | Erwin, last | Renames the GitHub repository to `Comvra`, with no session working. Then follows [the spec](spec.md#what-only-erwin-can-rename) |

### How to edit

- **Read and edit every page as HTML.** Reading them as Markdown drops their dates. Change only the paragraphs that have the name, not the whole page.
- **Change only the visible text and the titles.** Never do a blind replace in the HTML, because the links have the old name too.
- **Keep** every `wiki/spaces/Convra/` address, the space key, and every `github.com/ErwinGutbrod/Convra` address.
- Use `COMVRA` in sentences, and `Comvra` or `comvra` in code, as in the table of Technical details.
- Pages of old stories also change, because their paths and commands no longer exist. Add no "Changed by CVRA-33" notes to them: the Release notes explain the change.

### Pages with the old name

"Times" counts the visible text, without addresses. Together they are 98, and one title. Most pages were counted by reading, so count again before editing.

| Page | ID | Times | What changes |
|---|---|---|---|
| Convra (space home) | 65882 | 0 | **The title**, to COMVRA. It is the only title with the old name, and the text of the page doesn't have it. First check if renaming the space already changed it |
| Architecture | 65942 | 12 | Two sentences: "uses a single repository", "Three images package". Code: the three images in their table, the cluster and the namespace, `Convra.Api` twice, and `convra-migrations` three more times. See also below |
| Operations | 458771 | 2 | `k3d cluster start convra`, and the namespace in "Data and backups" |
| Release notes | 229573 | 1 | The entry of CVRA-23: "run Convra in a small Kubernetes cluster". See also below |
| Repository guide | 557089 | 10 | The text of the link "Convra repository", not its address. Two sentences, in "Run the full app" and "Run the local cluster". Code: `k3d cluster start convra`, `Convra.slnx` four times, `Convra.Api` twice. See also below |
| User guide | 131092 | 13 | Three sentences at the top: "using", "isn't deployed", "Open". Ten rows of "Messages and problems": "tell the person who runs Convra" |
| CVRA-10: Repository structure and standards | 196777 | 1 | The row of `README.md`: "Describes Convra" |
| CVRA-11: .NET 10 API skeleton | 163893 | 6 | The first sentence of Behavior. Paths: `Convra.slnx`, `Convra.Api`, and the two test projects. `Convra.Api.UnitTests` again in Known limits |
| CVRA-12: React and Vite frontend | 753665 | 1 | The first sentence of Behavior |
| CVRA-13: Local PostgreSQL | 753699 | 5 | The first sentence of Behavior. The paths of `EnvFile.cs`, `Database.cs`, `DatabaseFixture.cs` and `ApiFactory.cs` |
| CVRA-14: Product and inventory data model | 360559 | 8 | Six rows of paths. One of them has the name twice, with `ConvraDbContext.cs`. `convra-migrations` in the rule for CVRA-25 |
| CVRA-15: CI pipeline | 1081392 | 2 | "Convra itself works as before", and `Convra.slnx` in the command of `backend` |
| CVRA-16: Inventory list | 1212418 | 4 | The first sentence of Behavior. The paths of `InventoryEndpoints.cs`, `Paging.cs` and `Program.cs` |
| CVRA-17: Add a product | 360620 | 5 | The paths of `InventoryEndpoints.cs`, `ProductRequest.cs`, `TextInput.cs`, `Program.cs` and `Paging.cs` |
| CVRA-18: Edit a product | 1376257 | 1 | The path of `InventoryEndpoints.cs` |
| CVRA-19: Delete a product | 1343511 | 1 | The path of `InventoryEndpoints.cs` |
| CVRA-20: Manage stock entries | 1048734 | 4 | The paths of `EntryEndpoints.cs`, `EntryRequest.cs`, `Paging.cs` and `Program.cs` |
| CVRA-21: End-to-end tests | 983156 | 6 | Three sentences of Behavior: "use Convra as a person does", "The rest of Convra", "people who use Convra". Code: `convra-e2e` in "How a run works", and `Convra.Api` and `convra-migrations` in the rules. See also below |
| CVRA-22: Container images | 1769473 | 9 | The first two paragraphs of Behavior. The three images in their table, `convra-e2e`, `Convra.Api` in a rule, and `convra-migrations` twice more |
| CVRA-23: Local Kubernetes cluster | 2031617 | 7 | The first two paragraphs of Behavior. The cluster and the namespace, the path of `Program.cs`, `convra-migrations` in the older rules, and `k3d cluster start convra` in the test summary |

**Names with a hyphen**, which the search can miss: `convra-api`, `convra-migrations` and `convra-web` (Architecture, CVRA-22), `convra-migrations` alone (CVRA-14, CVRA-21, CVRA-23), and `convra-e2e` (CVRA-21, CVRA-22). No page has `k3d-convra` today, but look for it too.

### Other changes

| Page | ID | Change |
|---|---|---|
| CVRA-33: Rename the app to COMVRA | none | **Create** under Features (196754): Behavior, Technical details with the rules, Known limits with the result on Windows, and a test summary. **Don't write the old name in its text:** say "the old name", and link to the guide and the Release notes |
| Release notes | 229573 | Add CVRA-33 first under "Merged into develop, not yet released", with the text below |
| Architecture | 65942 | In "Repository layout", add that CVRA-33 (PR #18) gave the app its new name. In "Rules for endpoints and screens", add CVRA-33 to the list of stories, and its rules |
| Repository guide | 557089 | After "Run the local cluster", add "Move to the new name": once on each computer with the old version, the new database starts empty, and a link to `docs/rename-to-comvra.md` on develop |
| CVRA-21: End-to-end tests | 983156 | In the row of `products.e2e.ts`, add: since CVRA-33, it also checks the page title and the main heading |
| Agent development workflow, Development | 458753, 163862 | No change. They have the old name only in addresses |
| Features | 196754 | No change. It only gets the new child page |

**Text for the Release notes.** Its second sentence is the only one in Confluence that keeps the old name:

> CVRA-33: Rename the app to COMVRA. Until this change, the app was called Convra, by mistake; it is the same app. On a computer with the old version, follow the guide once: the new database starts empty, and the old one stays until you delete it. Merged on (date) in PR #18. See CVRA-33: Rename the app to COMVRA.

Link the story, "the guide" (`docs/rename-to-comvra.md` on develop), the PR and the page, and write the date as a Confluence date, like the other entries.

### Check at the end (AC6)

1. Search `text ~ "convra*" OR title ~ "convra*"` in the space. It must find only exceptions: addresses, the space key, and the sentence of the Release notes.
2. Read each of the 20 pages and the new one again as HTML. Without the tags, the old name must appear only in that sentence.
3. Check that each page has as many dates as before, and that its links still have the same addresses.
