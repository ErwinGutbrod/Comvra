# CVRA-18: plan

## Approach

Two new endpoints, `GET` and `PUT /products/{id}`, and one new component that loads the product and then shows the existing form. **No new packages, no migration, nothing in `deploy/`, and no files outside `backend/`, `frontend/` and `specs/`.**

| Choice | Reason |
|---|---|
| The save is one `UPDATE` of the three columns, with `ExecuteUpdateAsync` | See below |
| The answer to `PUT` has the values of the request, and only the total is read after saving | Reading everything again could return another person's later change |
| The web app recognizes a missing product by the status 404 **and** the title "Product not found" | An unknown address gives 404 with the title "Not Found", and a proxy can give HTML. Neither means that the product was deleted (AC18) |
| New `EditProduct` loads and shows the title. `ProductForm` gets an optional `product` and doesn't know about loading | The form keeps one state: fields that can be used. Adding doesn't change |
| Closing the form, reloading the list and moving the focus happen in one place, in `Products` | A reload removes the "Edit" buttons at once, so the right button is chosen without extra state (AC24) |

**Why one `UPDATE`.** Reading the product and calling `SaveChangesAsync` sends only the columns that changed since the read, so two edits at once could be mixed. It also throws `DbUpdateConcurrencyException` if the product is deleted between the read and the save. One `UPDATE` avoids both: PostgreSQL makes the second edit wait for the first and then writes all three values, and a deleted product is simply 0 rows, which is 404. Rejected: marking every column as modified, which fixes only the first problem.

## API contract and data changes

Fixed: backend and frontend are built in parallel from it.

### `GET /products/{id}`

**200**: one product, with the same fields as in the list and its real total.

```json
{"id":46,"sku":"AB-1","name":"Drill","description":null,"totalQuantity":12}
```

**404**: the product doesn't exist. **500**: anything else.

### `PUT /products/{id}`

The request is the one of `POST /products`, with the same rules, trimming and texts (see the [CVRA-17 plan](../CVRA-17/plan.md)). It replaces the three values: a missing, null or blank description is saved as null. Other fields, such as `id` and `totalQuantity`, are ignored.

```json
{"sku":"AB-1","name":"Big drill","description":null}
```

**200**: the saved product, in the same format as `GET`. The checks are in this order:

| Status | When | `title` | `errors` |
|---|---|---|---|
| 404 | The id in the address isn't a whole number, or is outside 32 bits | Not Found | Absent |
| 415 | Another content type | Unsupported Media Type | Absent |
| 400 | The request can't be read | Bad Request | Absent |
| 400 | One or more fields break a rule, also if the product doesn't exist | One or more validation errors occurred. | One key per wrong field |
| 404 | The product doesn't exist, also if the SKU is of another product. 0 and negative ids are here | **Product not found** | Absent |
| 409 | Another product has the SKU, ignoring case | Conflict | `sku`: "A product with this SKU already exists." |
| 500 | Anything else | An error occurred while processing your request. | Absent, and no details |

```json
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.5","title":"Product not found","status":404,"traceId":"00-..."}
```

The title "Product not found" is part of the contract, for both endpoints. It is the one that `/products/{id}/entries` already uses. Don't change it without changing `api.ts`.

### Data changes

None. PostgreSQL updates `sku_key` by itself, so `ux_products_sku` also protects changes.

## Backend / deploy tasks

**B1. Shared pieces**, in `InventoryEndpoints.cs`:
- Move the projection of the list to a static `Expression<Func<Product, ProductResponse>>`, used by the list and by `GET /products/{id}`.
- Move the two problems to `ProductNotFound()` and `DuplicateSku()`, used by the old endpoints and the new ones. The answers don't change.

**B2. `GET /products/{productId:int}`**: read with the projection and `SingleOrDefaultAsync()`, or answer 404. Describe 404 in the OpenAPI document. Like the lists, don't use the cancellation token.

**B3. `PUT /products/{productId:int}`**:
- `ExecuteUpdateAsync` with the three `SetProperty`, **without the cancellation token**. 0 rows: `ProductNotFound()`.
- Catch `PostgresException` with `ConstraintName` `ux_products_sku`, and return `DuplicateSku()`. `ExecuteUpdateAsync` throws it **directly**, not inside a `DbUpdateException` as `SaveChangesAsync` does. Everything else goes on to the general 500.
- Then read only the total, as `long?`: `.Select(p => (long?)p.Entries.Sum(e => (long)e.Quantity)).SingleOrDefaultAsync()`. Null means that the product was deleted just after saving: 404. A product without entries gives 0, not null.
- Return the id of the address, the three values of the request and the total. Describe 400, 404 and 409 in the OpenAPI document.

**B4. The comment in `AddProductAsync`** about `Location` is no longer true. `POST` still has no `Location`, because changing how products are added is out of scope: say in the comment that no client needs it.

**B5. Tests**: new `EditProductTests.cs`, and new cases for the OpenAPI document in `InventoryTests.cs`. Move `InvalidProducts`, and the request helpers that both classes need, to `TestHelpers.cs` instead of copying them.

**B6. `backend/README.md`**: the two endpoints in the table; "Add a product" becomes "Add or change a product", with what `PUT` replaces and the order 400 before 404. A duplicate SKU leaves two `fail:` entries when adding and **one** when changing. Update the link to that heading, if there is one.

## Frontend tasks

**F1. Requests**, in `src/api.ts`:
- New `getProduct(id, signal)`, with the same 5 seconds. It never throws:

| Answer | Result |
|---|---|
| 200 with a valid product | `ready`, with the product |
| 404 with the title "Product not found" | `notFound` |
| Anything else, including any other 404 | `error` |

- New `updateProduct(id, values)`. It shares its code with `createProduct`; only the method, the address and the expected status (200 or 201) change. `SaveResult` gets one more kind, `notFound`, with the same rule as above. It is checked before `rejected`. Any other 404 is still `rejected`.

**F2. The form**, in `src/ProductForm.tsx`:
- New optional `product`. With it, the fields start with its values, the form is named `Edit “Drill”`, and "Save" calls `updateProduct`. The description null is an empty field.
- The texts for `unknown` and `rejected` depend on the mode. The text about an earlier attempt is only for adding.
- `onCancel(isListOld)`: true after any `unknown` or `notFound` in this form.
- After `notFound`, "Save" still works and gives the same answer. This is AC20, and needs no extra state.
- Focus, one request, "Saving…" and field errors don't change.

**F3. Loading**, in new `src/EditProduct.tsx`:
- An `h2` with `tabIndex={-1}` that takes the focus when it opens and on "Try again". It stays in every state, so the keyboard position isn't lost. It uses the name in the list, and the saved name after loading.
- While waiting: "Loading product…" and "Cancel". On `error`: the message, "Try again" and "Cancel". On `notFound`: the message and "Cancel", which calls `onCancel(true)`. Each message is also announced.
- On `ready`: `ProductForm` with the product. Its `autoFocus` moves the focus to SKU.
- The effect cancels its request when the component is removed or tries again, and ignores its answer. This covers late answers (AC3) and StrictMode.

**F4. The screen**, in `src/Products.tsx` and `styles.css`:
- One state for the form: closed, adding, or the product being edited. It replaces `'unused' | 'open' | 'closed'`. The `autoFocus` of "Add product" goes away.
- `ProductTable` gets `onEdit` only while no form is open. Without it, it shows no "Edit" button. The button is between the description and the entries. Its text is "Edit", its name `Edit “Drill”`, and its id `edit-<id>`.
- **Saving**: in one `flushSync`, close the form, set the confirmation and call `reload(product.id)`. Then focus "Add product".
- **Canceling**: in one `flushSync`, close the form and, if `isListOld`, call `reload()`. Then focus `edit-<id>` if it is on the page, or "Add product". With a reload the table is already gone, so the focus always goes to "Add product".
- Opening any form removes the last confirmation.
- The class `new` is now for an added or changed row: update its comments. `PagedList.tsx` and `usePagedList.ts` don't change.

**F5. Exact texts**, all new except the ones for adding:

| Situation | Text |
|---|---|
| Title, form name and button name | Edit “Drill” |
| Reading the product | Loading product… |
| It can't be read | The product could not be loaded. |
| It doesn't exist when opening | This product no longer exists. |
| It doesn't exist when saving | This product no longer exists, so the changes can't be saved. |
| Waiting for the save | Saving… |
| Saved, with the new name | “Drill” was saved. |
| `unknown` | The changes may or may not have been saved. You can save them again. |
| `rejected` without a known field | The changes were not saved. Check the values and try again. |

**Hidden line breaks (AC14).** No code is needed. The browser removes line breaks from what an `input` shows, but the state keeps the saved text. "Save" therefore shows the "Characters" error. The first change in the field puts the visible text in the state, and it can be saved.

**F6. Tests**: `EditProduct.test.tsx` for loading, cases for changing in `ProductForm.test.tsx`, both functions in `api.test.ts`, and the whole flow in `App.test.tsx`. The existing tests must pass **without changes**.

**F7. `frontend/README.md`**: new section "Edit a product": where the button is, that the last save wins without a warning, and the messages above with what to do.

## Order of the work

Backend and frontend don't share files and can run at the same time. In each one, follow the order of the numbers. The frontend tests use simulated answers, so they don't need the new API.

## Test strategy

| AC | Backend test | Frontend test | By hand, in Chromium |
|---|---|---|---|
| AC1 | - | "Edit" only in an open product; the form replaces "Add product", its title, the list still there | Look |
| AC2 | `GET`: exact body, null description, total above 32 bits | Fields with the answer, not with the list; null is empty | Change with SQL, then "Edit" |
| AC3 | - | Waiting: text, no fields, only "Cancel". Late answer after "Cancel", also with another form open | - |
| AC4 | - | 500, HTML, wrong body, no connection, 5 seconds; "Try again" loads it | Stop the API |
| AC5 | - | No "Edit" or "Add product" while adding, waiting and editing. Change page and open another product: the typed text stays | - |
| AC6 | `PUT`, then `GET` and the database have the new values | One `PUT` with trimmed values; closes; confirmation with the new name | Reload the browser |
| AC7 | `pageOf` after a change of name | `pageOf` with the id, page and highlight; the same place too | 45 products |
| AC8, AC10 | Exact 200 body; same id, entries and total; same number of products; missing description becomes null; `id` and total in the body ignored | - | - |
| AC9 | The same values: 200 | "Save" without changes sends the request | - |
| AC11 | The shared invalid cases: exact keys and texts, the row doesn't change. Unreadable requests and 415 | All errors at once, no request | - |
| AC12, AC13 | Own SKU in both cases: 200 and the new case saved. SKU of another product in both cases: 409, exact problem, nothing saved. An old SKU can be used again | 409 in the SKU field, without the text about an earlier attempt, also after `unknown` | - |
| AC14 | `GET` of a product added with SQL: complete text | Long name complete; line break in SKU: error, then a change saves it; a field that wasn't changed blocks saving | Line break in SKU |
| AC15 | `GET` 404 with the title | Message, no fields, no "Try again" | Delete with SQL |
| AC16 | `PUT` 404 with the title, and no row is added | Message, typed text stays | Delete with SQL |
| AC17 | - | "Cancel" in both cases loads the list | Same |
| AC18 | 404: missing, 0, -1, above 32 bits, text. 400 before 404. Database without tables: 500 | 404 with the title "Not Found", with HTML and without a body: never "no longer exists" | - |
| AC19 | A cancelled request still saves, and logs no exception | 500, HTML, wrong body, no connection, 5 seconds: message, save again, "Cancel" loads the list | Stop the API and recover |
| AC20 | - | 400 without `errors`, 404 without the title: "not saved". Values stay, a change removes its error | - |
| AC21 | Database without tables, in both environments: exact fields, reason in the log. No constraint name in the 409 | - | - |
| AC22 | - | Double click and Enter twice: one `PUT`. "Saving…", `readOnly`, "Cancel" does nothing | Slowed answer |
| AC23 | See below | - | - |
| AC24 | - | Focus on the title, SKU, first wrong field; "Cancel" to the same "Edit", or to "Add product" after changing page, closing the product or loading the list; saving to "Add product" | Keyboard only |
| AC25 | - | Names of the button and the form, labels, descriptions, sequence of status messages | Accessibility tree |
| AC26 | The commands of both READMEs, also run by CI | Same | - |

**AC23**, in the integration tests:
- 20 changes to one product at once, each with three values of its own: all 200, each answer has its own values, and the row has the three values of one of them.
- Two products to the same new SKU at once, repeated: one 200 and one 409.
- A change while another connection holds the deletion in a transaction, as `ACancelledRequest_StillSaves…` holds its lock: 404 if it commits and 200 if it rolls back. Without the transaction, a test would rarely hit the moment.

Edge cases with a frontend test: the list fails after saving, and the product was deleted before the list loaded. By hand: 375 px with a long name.

## Risks

- **Exchanging two SKUs at the same instant can give 500.** If one person changes A to B while another changes B to A, each save can wait for the other. PostgreSQL detects it after about 1 second and stops one: that one is 500, and the other is 409. Nothing is saved in either. The form says that the changes may or may not have been saved, and saving again gives the normal error for a duplicate SKU. The spec doesn't list this case in AC23. The plan leaves it as it is, because it needs two people making opposite changes in the same milliseconds. Turning it into 409 is possible, but a deadlock doesn't say which value caused it.
- **The product is deleted between the save and the reading of the total:** 404. It is correct, because it no longer exists. No test forces this moment.
- **The database fails between the save and the reading of the total:** 500, although the change was saved. The message for this case says so.
- **The title "Product not found" is now something that the web app depends on.** Until now, it used only the status and the keys. A test on each side fixes it. The list of entries still treats any 404 as a deleted product; this story doesn't change it.
- **An edited description** has its line breaks changed from CR LF to LF, because browsers do it in a `textarea`. If the user doesn't touch it, it is saved as it was.
- **When the product takes long to load,** the focus moves to SKU even if the user is already in the list. AC24 asks for it, and it takes 5 seconds at most.
- **Deploy order (CVRA-25):** update the API before the web app. With an old API, "Edit" says that the product could not be loaded.
- **CVRA-19:** answer with `ProductNotFound()`, and put "Delete" next to "Edit". **CVRA-20:** adding entries locks the product for a moment, so check deadlocks again if one request changes both tables.
- **Not possible in the cloud:** Windows, Visual Studio and a real screen reader. The human does the checks at the end of the spec.

**Verified by running** on 2026-12-27, with a prototype of all of this in a throwaway copy, PostgreSQL 18, .NET 10 and Chrome:

| Checked | Result |
|---|---|
| Duplicate SKU in `ExecuteUpdateAsync` | The catch of a direct `PostgresException` gives 409. One `fail:` entry in the log; `POST` leaves two |
| 100 rounds of 8 changes to one product at once | 800 answers 200, each with its own values. The row was never a mix |
| 200 rounds of two products to one new SKU | Always one 200 and one 409 |
| Exchange of two SKUs at once, 1,500 rounds | 1,232 times two 409, and 268 times 409 and 500 (`40P01`, which EF Core wraps in `InvalidOperationException`) |
| Change while a deletion waits to commit | 404 after the commit, 200 after a rollback |
| Client gives up while the table is locked | The change is saved, and no exception is logged |
| Ids 99, 0, -1 and 2147483647; 2147483648, `abc` and 1.5 | 404 "Product not found"; 404 "Not Found" |
| `{}` for a missing product; for id 2147483648 | 400 with both keys; 404 |
| Total of 4,000,000,000; own SKU in another case; `id` and total in the body; unreadable requests | As in the contract |
| Existing tests with the prototype | 140 backend and 137 frontend tests pass without changes. Lint and format too |
| Chrome with the keyboard: open, cancel, save with Enter twice, deleted before and during, failed read and save | Focus, texts and status messages as designed |
| Chrome: SKU with a line break, added with SQL | Error on "Save". After typing one letter, or writing the same visible text over it, it is saved. The description kept its CR LF |
| Chrome, 375 px, name of 300 letters | No sideways scrolling |

**Only by reading or reasoning:** that `SaveChangesAsync` would mix two edits (EF Core's documented behavior), the deletion between the save and the total, and the old API.
