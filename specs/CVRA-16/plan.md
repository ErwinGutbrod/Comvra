# CVRA-16: plan

## Approach

Two read-only endpoints on the existing tables, and one screen that uses them. No new packages, no migration, and no changes in `deploy/`.

**Files outside `backend/`, `frontend/` and `specs/`: none.**

Main choices:

| Choice | Reason |
|---|---|
| Errors use ASP.NET Core's own format, problem details (RFC 9457) | Built in, and the same in Development and Production. CVRA-17 to CVRA-20 copy it |
| Paging by page number, with the total | The screen needs "Page 1 of 3". Large lists get slower on later pages, which is acceptable here |
| Names are sorted with PostgreSQL's language-neutral collation, `und-x-icu` | The order doesn't depend on the server, and accented names are in a natural place: Ácido, Apple, banana. Plain character order would put Ácido after zinc |
| The product's name is a button that opens it. The rest of the row isn't clickable | Works with a keyboard and a screen reader without extra code |
| "Previous", "Page 1 of 3" and "Next" are above the table | The buttons don't move while a page loads, so they can be clicked repeatedly |
| On the first or last page, the button is marked `aria-disabled` and does nothing, instead of using `disabled` | With `disabled`, Chromium loses the keyboard position when the user reaches the last page |

## API contract and data changes

This section is fixed: backend and frontend are built in parallel from it. The browser calls these paths with `/api` in front, which the development server removes. The API has no `/api` prefix.

### Requests

| Request | Order |
|---|---|
| `GET /products?page=1&pageSize=20` | Name ignoring case, then SKU ignoring case, which is unique |
| `GET /products/{productId}/entries?page=1&pageSize=20` | Expiry date, soonest first and empty last, then `id` |

| Parameter | Type | Default | Limits |
|---|---|---|---|
| `page` | Whole number | 1 | 1 to 2,147,483,647 |
| `pageSize` | Whole number | 20 | 1 to 100 |

The web app always sends both, with `pageSize=20`.

### 200

```json
{"items":[{"id":1,"sku":"AB-1","name":"Drill","description":null,"totalQuantity":4000000000}],"totalCount":45}
```

```json
{"items":[{"id":7,"quantity":5,"cost":1234.50,"price":1999.99,"expiryDate":"2026-12-31","serialNumber":null,"location":"Shelf A"}],"totalCount":1}
```

| Field | JSON type |
|---|---|
| `id`, `quantity`, `totalCount` | Number, 32-bit integer |
| `totalQuantity` | Number, 64-bit integer. 0 without entries |
| `cost`, `price` | Number with at most 2 decimals. Up to 9,999,999,999.99, which JavaScript shows exactly |
| `expiryDate` | String `YYYY-MM-DD`, or null |
| `sku`, `name` | String |
| `description`, `serialNumber`, `location` | String or null |

Every field is always present. `totalCount` counts all pages. A page past the end gives 200 with `"items":[]` and the real `totalCount`.

### Errors

The content type is `application/problem+json`:

```json
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.1","title":"One or more validation errors occurred.","status":400,"errors":{"page":["The field page must be between 1 and 2147483647."]},"traceId":"00-..."}
```

| Status | When | Body |
|---|---|---|
| 400 | `page` or `pageSize` is out of range, empty, repeated or not a whole number | As above. `errors` has one key per wrong parameter |
| 404 | No product has that id | `title` is "Product not found" |
| 404 | `productId` isn't a 32-bit integer, or the path is unknown | `title` is "Not Found" |
| 500 | Anything else, such as a stopped database, missing tables or missing password | `title` is "An error occurred while processing your request.", in every environment. No other details |

- An invalid page is checked before the product, so an unknown product with `page=0` gives 400.
- Clients decide by status, and by the keys of `errors`. The texts can change.
- `traceId` is a random request number, not an internal detail.
- A client that accepts only HTML can get plain text or an empty body instead, also without details.

### Data changes

None. Sorting by name has no index, so PostgreSQL sorts the whole table. With 100,000 products and 300,000 entries, the first page took about 70 ms, and page 5,000 about 0.6 s.

## Backend / deploy tasks

**B1. Error format**, in `src/Convra.Api/Program.cs`:
- Add the services `AddProblemDetails()` and `AddValidation()`, and set `RouteHandlerOptions.ThrowOnBadRequest` to false. Without that setting, `page=abc` gives 500 in Development and 400 in Production.
- Add `UseExceptionHandler()` and `UseStatusCodePages()` before the endpoints. `/health` keeps its answers.

**B2. Paging**, in a new `src/Convra.Api/Paging.cs`:
- `PageResponse<T>(List<T> Items, int TotalCount)`, the maximum page size, and a method that reads one page of a sorted query and its count.
- Calculate the rows to skip in 64 bits and cap them: `(int)Math.Min((page - 1L) * pageSize, int.MaxValue)`. In 32 bits, a large page becomes negative and gives 500.

**B3. Endpoints**, in a new `src/Convra.Api/InventoryEndpoints.cs`, called from `Program.cs`:
- Return records with only the contract's fields, never the entities.
- Put `[Range]` directly on the parameters `int page = 1` and `int pageSize = 20` of each endpoint. Don't group them in an `internal` record: the validation then does nothing, without a warning.
- Name order: `EF.Functions.Collate(p.Name, "und-x-icu").ToLower()`, then `EF.Property<string>(p, "SkuKey")`.
- Total: `p.Entries.Sum(e => (long)e.Quantity)`.
- ~~Pass the request's cancellation token to every query, so a request that the browser cancels stops its query.~~ Changed on 2026-12-27, after the human's Windows check: the queries don't receive the token. See the test report.
- Describe the 400 and 404 answers in the OpenAPI document.

**B4. Tests**, in new `tests/Convra.Api.IntegrationTests/InventoryTests.cs`, following the existing pattern (`CreateApi()`, `ResetAsync()`). In `DatabaseFixture.cs`:
- `CreateEmptyDatabaseAsync` creates its database with `TEMPLATE template0 LOCALE 'C'`, to prove that the order doesn't depend on the server.
- `CreateApi` can also receive the environment.

**B5. `backend/README.md`**: the two endpoints, their limits and errors under "Endpoints", and the example data under "Tables", with this command on one line:

```
docker compose exec database psql -U convra -c "WITH p AS (INSERT INTO products (sku, name, description) VALUES ('DEMO-1', 'Paracetamol 500 mg', 'Box of 20 tablets'), ('DEMO-2', 'Digital thermometer', NULL) ON CONFLICT DO NOTHING RETURNING id, sku) INSERT INTO inventory_entries (product_id, quantity, cost, price, expiry_date, serial_number, location) SELECT p.id, e.* FROM p CROSS JOIN (VALUES (100, 1.25, 2.50, CURRENT_DATE + 365, NULL, 'Shelf A'), (40, 1.10, 2.50, CURRENT_DATE + 30, NULL, 'Shelf B'), (1, 1234.50, 1999.99, NULL, 'SN-0001', NULL)) AS e WHERE p.sku = 'DEMO-1'"
```

- It prints `INSERT 0 3`: a product with 3 entries and a total of 141, and a product without entries. Running it again prints `INSERT 0 0` and adds nothing.
- If the text is edited, don't use `"`, `$`, `!` or a backtick inside the outer quotes: PowerShell 5.1 or Linux would change them.

## Frontend tasks

**F1. Requests**, in new `src/api.ts`:
- One function gets a page and never throws. It returns `ready` with the items and total, `notFound` for 404, or `error` for everything else: another status, an unexpected body, no connection, or 5 seconds without a complete answer. Reuse the timeout approach of `health.ts`.
- Check the type of every field that the screen uses, so an unexpected answer can't break the page.
- Delete `src/health.ts`.

**F2. List state**, in new `src/usePagedList.ts`, one hook for both lists:
- It holds the page, the number of pages, and the last answer with the request that it belongs to. An answer to any other request counts as "loading", so old rows never appear under a new page.
- When the request changes or the list closes, it cancels the previous request and ignores its answer.
- If the page is now past the last one, it goes to the last page and stays on "loading" meanwhile.
- "Try again" repeats the same page. While a page loads or fails, the number of pages stays, so the user can still go to another one.

**F3. Shared parts**, in new `src/PagedList.tsx`: the paging buttons, shown only with more than one page, the messages, and "Try again". Used by both lists.

| Situation | Products | Entries |
|---|---|---|
| Loading | Loading products… | Loading entries… |
| Empty | There are no products yet. | This product has no entries. |
| Error, with "Try again" | The products could not be loaded. | The entries could not be loaded. |
| 404 | As an error | This product no longer exists. |

- **Screen reader:** `App.tsx` has one hidden `role="status"` that is always on the page, and the current message is copied into it. A status that appears together with its text, as in an opened row, is often not announced.
- **Focus:** "Try again" disappears when pressed, so first move the focus to its list's section.

**F4. The screen**, in new `src/Products.tsx`, `src/Entries.tsx` and `src/format.ts`, and `src/App.tsx`:
- The name button has `aria-expanded`. The entries are in a row of their own directly below, with the description first. Use `key={product.id}`, so each product starts at its page 1.
- Changing the product page closes the open product.
- Both are real tables with `<th scope="col">` headers. Empty optional fields show "-".
- Format with `navigator.languages`: whole numbers, money with exactly 2 decimals, and dates with `timeZone: 'UTC'`. Without UTC, the date is one day early in America.
- Remove the "API status" line.

**F5. Styles**, in new `src/styles.css`, imported in `main.tsx`: visible focus, long texts that wrap, and numbers and dates that don't. The product table has fixed column widths. The entries scroll sideways inside their row, and their section can receive focus so that the arrow keys scroll it.

**F6. Tests**: next to each file. `App.test.tsx` now tests the whole screen with a fake `fetch`. Keep its cases for StrictMode, the 5 seconds and the unfinished answer. React Testing Library's `fireEvent` is enough, so no new package.

**F7. `frontend/README.md`**: replace "API status" with the new screen, its messages, and what to do when it shows an error: start the API and the database, apply the migrations, and look at `http://localhost:5173/api/health` and the API log.

## Test strategy

| AC | Backend test | Frontend test | By hand, in Chromium |
|---|---|---|---|
| AC1 to AC3 | Totals, a product without entries, entries with 0, and 4,000,000,000 | Columns and the formatted total | - |
| AC4 | The spec's names, an accented name, and `apple` and `Apple` ordered by SKU, in a database with the C locale | Keeps the API's order | - |
| AC5 | 45 products in 3 pages, each exactly once | Pages 1 to 3, both ends, and 20 products without controls | - |
| AC6 | Both endpoints in both environments: page past the end, page 2,147,483,647 with size 100, every 400 case of the contract, and 404 | - | - |
| AC7, AC8, AC11 | All fields, with and without values | Open, close, switch, change page, "-", description, no entries | - |
| AC9 | Dates, no date, equal dates, 21 entries | Entries paging | - |
| AC10 | `1234.50` and `2026-12-31` in the JSON | Two languages, and a time zone behind UTC | Real browser with two languages and time zones |
| AC12 | Empty list | Message instead of a table | Empty database |
| AC13, AC14 | - | Loading, status 500, wrong body, HTML, no connection, 5 seconds, "Try again", entries fail alone, page 2 fails | Stop the API, then the database, and recover |
| AC15 | Database without tables, unreachable database and missing password, in both environments: exact fields in the body, reason in the log | - | - |
| AC16 | - | Late answer after changing product and page | Slowed answers |
| AC17 | - | Roles, headers, `aria-expanded`, status text, focus after "Try again" | Keyboard only, visible focus, accessibility tree |
| AC18 | The existing `/health` tests, unchanged | No "API status" line | `/api/health` |
| AC19 | - | - | The README command, copied from the README |
| AC20 | The commands in the root README, also run by CI | Same | - |

Edge cases with a frontend test: the page no longer exists, the product was deleted, and text that looks like HTML. By hand: long texts, and a window 375 px wide.

A real screen reader and Windows aren't available here. The tester records that, and the human does the checks at the end of the spec on Windows.

## Risks

- **Example data on Windows PowerShell 5.1 wasn't run.** See "Verified" for what was.
- **A different PostgreSQL in the cloud** needs ICU support for the name order. The local image has it; CVRA-25 must confirm it for AWS.
- **CVRA-17 to CVRA-20 will copy this pattern**, with two traps: the validation silently skips `internal` types, and in a JSON body the keys of `errors` are the C# names (`Name`), not the JSON names (`name`). CVRA-17 must decide how to handle the second one. The doc-writer records both as rules for later stories.
- **Items and total are two queries.** If data changes between them, one answer can be slightly inconsistent. Reloading corrects it.
- **The controls disappear if the list shrinks to one page** while the user is on another one, and the keyboard position is lost. It needs a deletion at that moment, so it is accepted.

**Verified** on 2026-12-27 with throwaway copies outside the repository:

| Checked | Result |
|---|---|
| 200, 400 and 404, in Development and Production | As written in the contract |
| 500 without tables or password in Development, and without a database in Production | No details in the answer, and the reason in the log |
| `page=abc` without the B1 setting, large page in 32 bits, `internal` record | 500, 500 and no validation |
| Name order | Correct in the image's default locale and in a database with the C locale |
| Example data, twice | Works in Linux, with and without a terminal, and in PowerShell 7.5.4 and 7.6.0 on Linux. Also in both with the "Legacy" argument mode, which imitates 5.1 |
| Dates and money in Chromium, in 3 languages and time zones | December 31 in all of them, and 9,999,999,999.99 is exact |
| A small version of the hook, the status and the focus rules in Chromium, in StrictMode | Late answers ignored, a failed page 2 can be left, focus stays, messages reach the status element |
| Column layout at 375 px | The page doesn't overflow; only the entries scroll |
