# CVRA-19: plan

## Approach

One new endpoint, `DELETE /products/{id}`, and one new component with the confirmation. **No new packages, no migration, nothing in `deploy/`, and no files outside `backend/`, `frontend/` and `specs/`.**

| Choice | Reason |
|---|---|
| The deletion is one `DELETE`, with `ExecuteDeleteAsync`. The database decides if there are entries | Checking first would leave a moment in which someone can add an entry. One statement can't, and 0 rows is simply 404 |
| The web app recognizes "has entries" by 409 **and** the key `entries`, and shows its own text | Clients decide by the status and the keys, never by the texts |
| After deleting, the list loads with `reload(product.id)`, the id that no longer exists | See below |
| The state of the form gets a third kind, `delete` | Hiding the buttons, returning the focus and removing the old message already depend on that state |

**Why `reload` with the deleted id.** `reload()` without an id announces "Loading products…", which would replace "“Drill” was deleted." for screen readers. With an id, the list is already quiet while it loads. The API ignores an id that doesn't exist and uses `page`, which is its documented behavior. So the list stays on its page, or goes to the new last page, and highlights nothing. `PagedList.tsx` and `usePagedList.ts` need no code change, and "Cancel" still uses `reload()` and announces the loading. Rejected: a new option for a quiet reload, which is more code for the same result.

## API contract and data changes

Fixed: backend and frontend are built in parallel from it.

### `DELETE /products/{id}`

The request has no body. **204**: deleted, without a body. Otherwise:

| Status | When | `title` | `errors` |
|---|---|---|---|
| 404 | The id in the address isn't a whole number, or is outside 32 bits | Not Found | Absent |
| 404 | The product doesn't exist. 0 and negative ids are here | **Product not found** | Absent |
| 409 | The product has at least one entry, with any quantity | Conflict | `entries`: "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count." |
| 500 | Anything else | An error occurred while processing your request. | Absent, and no details |

```json
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.10","title":"Conflict","status":409,"errors":{"entries":["This product can't be deleted because it has inventory entries. Entries with quantity 0 also count."]},"traceId":"00-..."}
```

### Data changes

None. `fk_inventory_entries_product` already blocks the deletion. It was created as `NO ACTION`, so PostgreSQL 18 gives the code 23503. (`RESTRICT` would give 23001 in this version.) The code uses the constraint name, not the code.

## Backend / deploy tasks

Only backend-dev, only in `backend/`. Nothing in `deploy/`.

**B1. The endpoint**, in `InventoryEndpoints.cs`: `MapDelete("/products/{productId:int}", …)`, with 404 and 409 in the OpenAPI document.
- `ExecuteDeleteAsync()` **without the cancellation token**. 0 rows: `ProductNotFound()`. Otherwise `TypedResults.NoContent()`.
- Catch `PostgresException` with `ConstraintName` `fk_inventory_entries_product`. It is thrown directly, as in `ExecuteUpdateAsync`. Everything else goes on to the general 500.
- Don't open a transaction or read the product first.

**B2. The 409**: turn the body of `DuplicateSku()` into `Conflict(key, text)`, used by both. The key is `nameof(Product.Entries)`: `Program.cs` already changes it to `entries`. The answer for a duplicate SKU doesn't change.

**B3. Tests**: new `DeleteProductTests.cs`, and the new line in the OpenAPI test in `InventoryTests.cs`. Move `WaitForBlockedQueryAsync` from `EditProductTests.cs` to `TestHelpers.cs` instead of copying it.

**B4. `backend/README.md`**: the endpoint in the table (204, 404, 409); a short "Delete a product" after "Add or change a product": only without entries, also with quantity 0, and it can't be undone. In "Errors": `errors` can also have the key `entries`, and a blocked deletion leaves **one** `fail:` entry in the log, which is expected.

## Frontend tasks

Only frontend-dev, only in `frontend/`.

**F1. The request**, in `src/api.ts`: new `deleteProduct(id)`, with the same 5 seconds. It never throws:

| Answer | Result |
|---|---|
| 204 | `deleted` |
| 404 with the title "Product not found" | `notFound` |
| 409 with the key `entries` in `errors` | `hasEntries` |
| Any other 4xx, also if its body can't be read | `rejected` |
| Anything else: another 2xx, 3xx, 5xx, no connection, 5 seconds | `unknown` |

**F2. The confirmation**, in new `src/DeleteProduct.tsx`, with `product`, `announce`, `onDeleted(wasMissing)` and `onCancel(isListOld)`:
- A `div` with the class `form`, `role="group"` and `aria-labelledby` the title. The title is an `h2` with `tabIndex={-1}` that takes the focus when it opens. Its `aria-describedby` is the paragraph with the rule, so that a screen reader reads both.
- "Delete" and "Cancel" are `type="button"`. While waiting, both have `aria-disabled`, not `disabled`, which loses the keyboard position in Chromium. The first says "Deleting…".
- A `useRef` allows only one request, as in `ProductForm`. After `deleted` or `notFound` it stays busy, because a click can arrive before the panel is removed.
- One status text: "Deleting…" or the error, which is also shown. A new attempt removes the error first, so the same error is announced again.
- After an error, the focus stays on the button. `onCancel` gets true when an error is shown.

**F3. The screen**, in `src/Products.tsx` and `styles.css`:
- The state becomes `{ kind: 'add' } | { kind: 'edit' | 'delete'; product: Product }`, or undefined when closed.
- `showSaved` becomes one function for the four results: in one `flushSync`, close the form, set the message and call `reload(id)`. Then focus "Add product". Say in a comment why it uses the id of a deleted product.
- `cancel` looks for `edit-<id>` or `delete-<id>`, by the kind. Nothing else changes in it.
- `ProductTable` gets one `onOpen` in place of `onEdit`. "Delete" goes just after "Edit" in the page, with the id `delete-<id>` and the name `Delete “Drill”`. Without `onOpen`, there is neither.
- Styles: `.edit` becomes `.action`, for both buttons, with a margin to the right and below. Don't add a container, because the edit test checks what is before "Edit".
- In `PagedList.tsx`, correct only the comments that say that the id is of a new item.

**F4. Exact texts:**

| Situation | Text |
|---|---|
| Button in the list | Delete, with the name Delete “Drill” |
| Title | Delete “Drill”? |
| Rule, always visible | This can't be undone. Only a product without inventory entries can be deleted. |
| Buttons | Delete, Cancel |
| Waiting | Deleting… |
| `deleted` | “Drill” was deleted. |
| `notFound` | “Drill” no longer exists. |
| `hasEntries` | This product can't be deleted because it has inventory entries. Entries with quantity 0 also count. |
| `unknown` | The product may or may not have been deleted. You can try again. |
| `rejected` | The product was not deleted. |

**F5. Tests**: new `DeleteProduct.test.tsx`, `deleteProduct` in `api.test.ts`, and the whole flow in `App.test.tsx`. **One existing assertion must change:** in "shows "Edit" only in an open product…", the element after "Edit" is now "Delete", and the entries come after it. No other existing test may change.

**F6. `frontend/README.md`**: new section "Delete a product" after "Edit a product", with the steps, the rule and the messages above with what to do. In "Inventory list" and "Edit a product", mention the "Delete" button.

## Order of the work

Backend and frontend don't share files and can run at the same time. In each one, follow the order of the numbers. The frontend tests use simulated answers.

## Test strategy

| AC | Backend test | Frontend test | By hand, in Chromium |
|---|---|---|---|
| AC1 | - | "Delete" opens the panel with its title, rule and buttons; no request | Look |
| AC2 | - | No "Add product", "Edit" or list "Delete" while it is open. Change page and open another product: the panel and the id of the request stay | - |
| AC3 | Other products and their entries stay the same | One `DELETE`, with the right id | - |
| AC4 | - | 409 with `entries`: text, panel stays | Total 5 and total 0 |
| AC5 | Quantities 5 and 0, in both environments: exact 409, everything stays | - | - |
| AC6 | The product is gone from the list and the database | Panel closes, message with the name, list without it | Reload the browser |
| AC7 | - | Same page; last page gone; no products left; no highlighted row, also after adding one | 41 products |
| AC8 | 204, empty body. The SKU can be used again | - | - |
| AC9 | The second deletion: 404 | Message, panel closes, list loads | Two tabs |
| AC10 | 99, 0, -1, above 32 bits, text: 404 and its title | 404 with "Not Found", HTML or no body: "not deleted" | - |
| AC11 | - | "Cancel": no request, no loading; page and open product stay | - |
| AC12 | A cancelled request still deletes, and logs no exception | 500, 200, no connection, 5 seconds: text. Try again with 204, 404 and 409 | Stop the API and recover |
| AC13 | - | 400, and 409 without `entries` | - |
| AC14 | - | After each error, both buttons work, and "Cancel" loads the list | - |
| AC15 | Database without tables, in both environments: no details, reason in the log. No constraint name in the 409 | - | - |
| AC16 | - | Double click: one request. "Deleting…", "Cancel" does nothing | Slowed answer |
| AC17 | See below | - | - |
| AC18 | - | Focus on the title; after an error; "Cancel" to "Delete" or to "Add product"; after deleting | Keyboard only: Tab order, Enter twice, Enter held down |
| AC19 | - | Names, description, and the sequence of status messages: no "Loading products…" after the final one, but yes after "Cancel" | Accessibility tree |
| AC20 | The commands of both READMEs, also run by CI | Same | - |

**AC17**, in the integration tests:
- 20 rounds of two deletions at once: always one 204 and one 404.
- 20 rounds of a deletion and a `PUT` at once: 204, and 200 or 404.
- A deletion while another connection holds a new entry in a transaction: 409 if it commits, and 204 if it rolls back. Then check that no entry is left without its product. The new entry uses SQL, because the endpoint comes with CVRA-20.
- `AChange_WaitsForADeletion` already covers a change that waits for a deletion.

Edge cases with a frontend test: the list fails after deleting, and the message stays; a name that looks like HTML. By hand: 375 px with a long name.

## Risks

- **When the last product is deleted, "There are no products yet." follows the message in the status**, soon after it. The same happens with an error of the list, and already happens after adding. Both are true and useful, so the plan keeps them. Screen readers normally read polite messages in order, but this can't be checked in the cloud: listen to it when testing by hand. If the first one is cut off, the change is small: don't announce the empty text after a deletion.
- **Loading with an id reads all the product ids in the API**, as after adding and editing. It is the same cost.
- **The text about entries is in both sides.** If one changes, the other still works.
- **No clear answer, then "Cancel":** the deletion can finish after the list loads. The spec accepts it.
- **Deploy order (CVRA-25):** update the API before the web app. With an old API, "Delete" says that the product was not deleted, which is true.
- **CVRA-20:** a deletion waits for an entry that is being added, and the reverse. In the second case the entry gives 23503 on `fk_inventory_entries_product`: answer it with `ProductNotFound()`. A request that changes several rows must be checked for deadlocks again.
- **Not possible in the cloud:** Windows, Visual Studio and a real screen reader. The human does the checks at the end of the spec.

**Verified by running** on 2026-12-27, with a prototype in a throwaway copy, PostgreSQL 18 and .NET 10:

| Checked | Result |
|---|---|
| Product with an entry of quantity 0, in Production | The catch of a direct `PostgresException` gives the 409 above, with the key `entries`. One failed command in the log |
| Ids 99, 0 and -1; 2147483648 and `abc` | 404 "Product not found"; 404 "Not Found" |
| 300 rounds of two deletions at once | Always 204 and 404 |
| 300 rounds of a deletion and a `PUT` | 204 always; the change was 200 in 10 and 404 in 290 |
| 300 rounds of a deletion and a new entry with SQL | 289 times 409 with the entry saved, 11 times 204 with the entry rejected (23503). No entry without its product |
| Code 23503 for the deletion in PostgreSQL 18 | An existing test in `DataModelTests.cs` checks it, and passes |
| Status messages (jsdom, StrictMode) | Deleting: the message, without "Loading products…", then the empty text if no product is left. "Cancel" after an error: "Loading products…" |
| Focus (jsdom) | On the title when opening, and on "Add product" after deleting and after "Cancel" with an error |
| Existing tests with the prototype | All the backend tests pass. In the frontend, only the assertion in F5 fails |

**Only by reading or reasoning:** that a deadlock isn't possible with one product per request (each request locks only one product, and the rounds above had none), the last page that no longer exists after a deletion (an existing test covers it after adding), the keyboard in a real browser, and the layout.
