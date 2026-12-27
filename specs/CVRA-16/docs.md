# CVRA-16: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Convra now has its first inventory screen. It shows the products with their total quantity, and the entries of the product that the user selects. It only shows data: adding, changing and deleting come with CVRA-17 to CVRA-20.

- The list has the SKU, name and total quantity of each product, ordered by name, ignoring case. The total adds up all its entries, including expired ones. A product without stock shows 0.
- Selecting a product's name opens its description and entries under its row. Only one product is open at a time. Selecting it again, or changing the product page, closes it.
- Entries show quantity, cost, price, expiry date, serial number and location, with the soonest expiry date first and those without a date last. Empty fields show "-".
- Both lists show 20 rows per page. "Previous" and "Next" appear only when there is more than one page.
- Numbers and dates use the format of the browser's language. Cost and price have no currency symbol.
- The page doesn't update by itself. Reloading it returns to page 1 with every product closed.
- The "API status" line is gone. `/api/health` still works.

| Situation | Products | Entries |
|---|---|---|
| Waiting | Loading products… | Loading entries… |
| Nothing to show | There are no products yet. | This product has no entries. |
| Error, with "Try again" | The products could not be loaded. | The entries could not be loaded. |
| The product was deleted | - | This product no longer exists. |

An error appears when the request fails, the answer isn't valid, or there is no complete answer in 5 seconds. If only the entries fail, the product list stays usable.

## Technical details

| Path | What it is |
|---|---|
| `backend/src/Convra.Api/InventoryEndpoints.cs` | The two endpoints and the fields that they return |
| `backend/src/Convra.Api/Paging.cs` | Reads one page of a sorted query, and the total |
| `backend/src/Convra.Api/Program.cs` | Turns on validation and the error format |
| `frontend/src/api.ts` | Gets a page and checks every field of the answer |
| `frontend/src/usePagedList.ts`, `PagedList.tsx` | State, paging buttons and messages, shared by both lists |
| `frontend/src/Products.tsx`, `Entries.tsx` | The two tables |
| `frontend/src/format.ts`, `styles.css` | Number and date formats, and the first styles |

`frontend/src/health.ts` was deleted. There are no new packages and no migration.

### Endpoints

| Request | Order | Fields of each item |
|---|---|---|
| `GET /products` | Name, then SKU | `id`, `sku`, `name`, `description`, `totalQuantity` |
| `GET /products/{productId}/entries` | Expiry date, then `id` | `id`, `quantity`, `cost`, `price`, `expiryDate`, `serialNumber`, `location` |

- Both accept `page` (default 1) and `pageSize` (default 20, maximum 100), and answer with `items` and `totalCount`, the number of items in all the pages. A page past the end has no items and isn't an error.
- Every field is always present, and is null when empty. `expiryDate` is `YYYY-MM-DD`. `totalQuantity` can be larger than a 32-bit integer.

Errors use problem details (`application/problem+json`):

| Status | When |
|---|---|
| 400 | `page` or `pageSize` isn't valid. `errors` has one key for each wrong parameter |
| 404 | The product doesn't exist ("Product not found"), or the address is unknown ("Not Found") |
| 500 | Anything else, such as a stopped database or missing tables. The answer has no details in any environment; the reason is in the API log |

### Rules for later stories

| Story | Rule |
|---|---|
| All that add endpoints | Use the same error format. Clients decide by the status and the keys of `errors`, never by the texts |
| All that validate input | Validation skips `internal` types without a warning. Put the rules on the endpoint's parameters or in a `public` type, and test that a wrong value gives 400 |
| CVRA-17, CVRA-18, CVRA-20 | In a JSON body, the keys of `errors` are the C# names (`Name`), not the JSON names (`name`). CVRA-17 decides how to handle it, and the others do the same |
| CVRA-17 to CVRA-20 | Handle the database's constraint errors. Without that, they give 500 with no reason for the user |
| CVRA-17 to CVRA-20 | After saving or deleting, request the list again. The product list and the entries load separately, so a change in one doesn't update the other. Loading the products again closes the open product |
| CVRA-17 | A new product appears in its alphabetical place, which can be on another page |
| All that add a paged list | Use `ReadPageAsync`, with an order that ends in something unique. In the web app, use `PagedList`, with a `key` for each different path |
| All that add messages to the screen | Send them to the page's single `role="status"`, which is always there. Screen readers often skip a status that appears together with its text |
| All that read data | Don't pass the request's cancellation token to short queries. The browser cancels requests often, and each exception can make Visual Studio pause |
| All that show dates without time | Format them in UTC, as `formatDate` does. Otherwise they show one day early in America |
| CVRA-25, CVRA-26 | The order by name uses the collation `und-x-icu`. Confirm that the PostgreSQL in the cloud has ICU support; without it, the product list fails |

## User guide

For the Confluence "User guide" page. Convra isn't deployed, so for now it opens only on a PC that runs it.

**See what you have**

1. Open Convra. Products are in alphabetical order, with the total quantity of each one.
2. If there is more than one page, use "Previous" and "Next" above the table.

**See the entries of a product**

1. Select the product's name. Its description and entries open below it, with the first to expire at the top.
2. To close them, select the name again or select another product.

Each entry is a batch: a quantity received together, with its own cost, price, expiry date and location. With only a keyboard, move with Tab, and use Enter or Space to select.

| You see | What to do |
|---|---|
| There are no products yet. | Nothing is wrong: the inventory is empty. Products can't be added from the screen yet |
| The products, or the entries, could not be loaded. | Press "Try again". If it continues, tell the person who runs Convra |
| This product no longer exists. | Reload the page to update the list |
| A total that doesn't match the entries | Reload the page. The data changed while it was open |

For developers, the steps to solve an error are in [frontend/README.md](../../frontend/README.md#inventory-list), and the command that adds example data is in the [Tables section](../../backend/README.md#tables) of `backend/README.md`.

## Known limits

- **Not tested:** Windows, including the example data command in Windows PowerShell 5.1; a real screen reader; and browsers other than Chromium. The human does the Windows checks at the end of the [spec](spec.md) before merging.
- There is no search, filter or sorting by column, so reaching the middle of a long list takes many clicks.
- An open product has no address of its own, and the browser's Back button leaves the app.
- There are no users or permissions: everyone who opens the app sees the costs.
- When the browser cancels a request, its query still runs to the end.
- After the database restarts, the first load can show the error. "Try again" solves it.
- The items and the total come from two queries. If data changes between them, one answer can be slightly inconsistent.
- Later pages of a very large list are slower. In the plan's test with 100,000 products, the first page took about 70 ms and page 5,000 about 0.6 seconds.

## Publishing map

All 15 pages of the Confluence space "Convra" were read on 2026-12-27. Publish only after the merge, and link CVRA-16 and PR #10. In Confluence, link to the READMEs on develop in GitHub.

Reading a page as Markdown leaves out its dates. This affects the pages for CVRA-12, CVRA-13 and CVRA-14, and the Release notes: edit those as HTML, and keep the dates.

| Page | ID | Action |
|---|---|---|
| CVRA-16: Inventory list | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md`, with the Windows result |
| User guide | 131092 | Update. It has only one introductory sentence: keep it, and add the User guide section, without the paragraph for developers |
| Architecture | 65942 | Update. In "API", "It has no inventory endpoints yet" is outdated: name the two endpoints, paging and the error format. In "Web app", replace "one page, which shows the API health status. It has no inventory screens yet". Add the rules for later stories and link the new page. In "Repository layout", name CVRA-16 with PR #10 |
| Repository guide | 557089 | Update. The page no longer shows "Healthy", "Unhealthy" or "Unavailable". Change 'To see "Healthy" on the page' in "Run the local database", 'To see "Healthy"' in "Run and check the web app", the "Unhealthy" row in both sections and the "Unavailable" row, using the messages and steps of `frontend/README.md`. In the steps to run the web app, add applying the migrations. In the row about a database restart, add the list. In "Create or update the tables", link to the example data command. Link the new page |
| CVRA-11: .NET 10 API skeleton | 163893 | Update. Add a "Changed by CVRA-16" note. "It has no inventory features" and "It lists no paths until inventory endpoints exist" are outdated: the OpenAPI document now lists the two endpoints |
| CVRA-12: React and Vite frontend | 753665 | Update. Add a "Changed by CVRA-16" note at the top: the inventory list replaced the status page, so the "Page shows" table, `src/health.ts` and the mentions of "Unavailable" describe the page before CVRA-16. Change "It has no inventory screens, navigation or visual design yet". The `/api` rule and the settings are the same |
| CVRA-13: Local PostgreSQL | 753699 | Update. Change "There are no inventory features yet". "Its page shows "Unhealthy" while the database is stopped" is outdated: it now shows that the products could not be loaded. `/health` is the same |
| CVRA-14: Product and inventory data model | 360559 | Update. "Nothing uses them yet: there are no inventory endpoints or screens (CVRA-16 to CVRA-20)" is outdated: CVRA-16 shows them, and CVRA-17 to CVRA-20 will change them |
| Release notes | 229573 | Update: add CVRA-16 first under "Merged into develop, not yet released". In the CVRA-14 entry, remove "No screen or endpoint uses them yet". In the CVRA-12 entry, say that CVRA-16 replaced the page with the health status |
| CVRA-15: CI pipeline | 1081392 | No change: the checks are the same, and its test counts are from that story |
| CVRA-10: Repository structure and standards | 196777 | No change: "It contains no application code" is about that story |
| Agent development workflow | 458753 | No change: the workflow is the same |
| Development | 163862 | No change: it sends readers to the Repository guide |
| Features | 196754 | No change to its text: it only gets the new child page |
| Operations | 458771 | No change: nothing is deployed yet |
| Convra (space home) | 65882 | No change: it has only the template text |
