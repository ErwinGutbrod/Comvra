# CVRA-19: documentation

Draft for publishing to Confluence after the merge. The human's checks on Windows are pending: add their result before publishing.

## Behavior

A product without entries can now be deleted from the screen. An open product has a "Delete" button, next to "Edit". Adding stock comes with CVRA-20.

- "Delete" opens a confirmation above the list, where the forms open: Delete “Drill”? It says: "This can't be undone. Only a product without inventory entries can be deleted." Nothing is sent yet.
- **Only a product without entries can be deleted.** Entries with quantity 0 also count, so a product with a total of 0 can be blocked. Deleting a product never deletes its entries.
- The user learns that entries block the deletion only after confirming, because the database decides at that moment.
- While the confirmation or a form is open, "Add product", "Edit" and the list's "Delete" are hidden. Changing page or opening another product doesn't change the product that will be deleted.
- After deleting, the confirmation closes, a message confirms it, and the list loads again. It stays on the same page, or goes to the new last page if that one no longer exists. No row is highlighted.
- "Cancel" sends nothing. After an error, it also loads the list again.
- While deleting, the button says "Deleting…" and "Cancel" does nothing. A double click sends only one request.

| Situation | Message | Confirmation |
|---|---|---|
| Deleted | “Drill” was deleted. | Closes |
| It was already deleted | “Drill” no longer exists. | Closes |
| It has entries | This product can't be deleted because it has inventory entries. Entries with quantity 0 also count. | Stays open |
| No clear answer: no connection, nothing in 5 seconds, a server error or an unexpected answer | The product may or may not have been deleted. You can try again. | Stays open |
| The API rejects the request for another reason | The product was not deleted. | Stays open |

The name in the confirmation and the messages is the one in the list, which can be out of date.

With a keyboard, "Delete" moves the position to the title of the confirmation, not to a button, so pressing Enter twice doesn't delete. After an error, the position stays on the button. "Cancel" returns to the list's "Delete", or to "Add product" if that button is no longer on the page. Deleting goes to "Add product".

## Technical details

| Path | What changed |
|---|---|
| `backend/src/Convra.Api/InventoryEndpoints.cs` | The new `DELETE /products/{productId}`, and `Conflict(key, text)`, which builds every 409 |
| `frontend/src/DeleteProduct.tsx` | New. The confirmation, its request and its messages |
| `frontend/src/api.ts` | `deleteProduct` |
| `frontend/src/Products.tsx` | The "Delete" button, and one function, `finish`, that ends adding, editing and deleting |

There are no new packages, no migration and nothing new in `deploy/`.

### DELETE /products/{productId}

The request has no body.

| Status | When | `errors` |
|---|---|---|
| 204 | The product was deleted. There is no body | - |
| 404 | The product doesn't exist. The title is "Product not found" | Absent |
| 404 | The id isn't a whole number, or doesn't fit in 32 bits. The title is "Not Found" | Absent |
| 409 | The product has at least one entry, with any quantity | `entries` |
| 500 | Anything else. The reason is only in the API log | Absent |

- **The database decides:** the API sends one `DELETE` with `ExecuteDeleteAsync` and doesn't check first. `fk_inventory_entries_product` blocks it when there are entries. An entry is never left without its product.
- **Log:** a blocked deletion leaves one `fail:` entry, which is expected.
- **Deleting isn't canceled:** if the browser stops waiting, the deletion continues. Trying again is safe: it gives 404 if the first request did delete the product.
- **Web app:** it recognizes "has entries" by 409 and the key `entries`, and shows its own text.

### Rules for later stories

The rules of CVRA-17 and CVRA-18 don't change, except the first one here.

| Story | Rule |
|---|---|
| All that load the product list after a deletion | Call `reload(id)` with the id of the deleted product. **This replaces the rule of CVRA-17, "call `reload()` without an id".** Without an id, "Loading products…" replaces the final message for screen readers. `GET /products` ignores an id that doesn't exist and uses `page`. The list of entries has no `pageOf` |
| All that delete data | Use one `ExecuteDeleteAsync`, without the request's cancellation token. 0 rows means 404. It throws `PostgresException` directly, as `ExecuteUpdateAsync` does |
| All that answer 409 | Use `Conflict(key, text)`, with `nameof` for the key |
| All that ask for a confirmation | Follow `DeleteProduct`: put the keyboard position on the title, not on a button |
| CVRA-20 | If the product is deleted while an entry is added, `fk_inventory_entries_product` fails with 23503. Answer with `ProductNotFound()`, not with a 409 |
| CVRA-20 | A deletion and a new entry of the same product wait for each other. If one request changes several rows, check for deadlocks |
| CVRA-20 | Delete an entry with `Remove` on the context, not by taking it out of `Product.Entries`. This rule of CVRA-14 was assigned to CVRA-19, which deletes no entries |
| CVRA-25 | There is no new migration. Update the API before the web app: with an old API, "Delete" says that the product was not deleted, which is true |

## User guide

For the Confluence "User guide" page.

**Delete a product**

1. Select the product's name, and press "Delete", next to "Edit".
2. Check the name in the question above the list, and press "Delete" there. To keep the product, press "Cancel".

**A deleted product can't be recovered.** Only a product without entries can be deleted, and entries with quantity 0 also count.

| You see | What to do |
|---|---|
| “Drill” no longer exists. | Nothing: it was already deleted, by someone else or by your earlier attempt |
| This product can't be deleted because it has inventory entries. | Press "Cancel". The product stays |
| The product may or may not have been deleted. | Press "Delete" again: it is safe. Or press "Cancel" and look for the product in the list. If it continues, tell the person who runs Convra |
| The product was not deleted. | Try again. If it continues, tell the person who runs Convra |
| “Drill” was deleted, but the products could not be loaded | The product is deleted. Press "Try again" in the list |

For developers, the messages are explained in [frontend/README.md](../../frontend/README.md#delete-a-product), and the endpoint in [backend/README.md](../../backend/README.md#delete-a-product).

## Known limits

- **Pending:** the four checks on Windows at the end of the [spec](spec.md), which the human does.
- **Not tested:** a real screen reader, and browsers other than Chromium on Linux. After deleting the last product, "There are no products yet." follows the message and could cut it off.
- Until CVRA-20, entries can't be removed from the screen. A product that has had entries can be deleted only if they were removed with SQL.
- There is no way to restore a product, and only one can be deleted at a time.
- If Enter is held down on the confirmation's "Delete", the product is deleted once, and then the empty "Add product" form opens with its errors in place of the message. Adding and editing do the same. A normal press doesn't cause it.
- After no clear answer and "Cancel", the first request can still delete the product after the list loads. This wasn't tested on the screen. Loading the page again shows the result.
- Loading the list closes the open product, as in CVRA-17.

## Test counts

Backend: 200 tests (17 unit and 183 integration). Frontend: 246 tests. All 20 acceptance criteria in the spec passed on Linux; see the [test report](test-report.md).

## Publishing map

On 2026-12-27, the pages that the CVRA-18 map marked as affected were read again, and the new CVRA-18 page. The others weren't. Publish only after the merge, and link CVRA-19 and PR #13. In Confluence, link to the READMEs on develop in GitHub.

Reading as Markdown drops the dates of some pages. Edit these as HTML, and keep the dates: CVRA-14, CVRA-16, CVRA-17, CVRA-18 and the Release notes.

| Page | ID | Action |
|---|---|---|
| CVRA-19: Delete a product | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary, with the Windows result |
| User guide | 131092 | Update; see below |
| Architecture | 65942 | Update; see below |
| CVRA-18: Edit a product | 1376257 | Update, HTML; see below |
| CVRA-17: Add a product | 360620 | Update, HTML; see below |
| CVRA-16: Inventory list | 1212418 | Update, HTML; see below |
| CVRA-14: Product and inventory data model | 360559 | Update, HTML; see below |
| CVRA-11: .NET 10 API skeleton | 163893 | Update. Add a "Changed by CVRA-19" note. Outdated: "Since CVRA-18, it lists the five inventory endpoints": six since CVRA-19 |
| Repository guide | 557089 | Update "Run and check the web app"; see below |
| Release notes | 229573 | Update, HTML: add CVRA-19 first under "Merged into develop, not yet released" |
| CVRA-10, CVRA-12, CVRA-13, CVRA-15 | 196777, 753665, 753699, 1081392 | No change expected, from the CVRA-18 map |
| Agent development workflow, Development, Features, Operations, Convra (space home) | 458753, 163862, 196754, 458771, 65882 | No change expected. Features only gets the new child page |

**User guide (131092):**

| Section | Outdated text | Change |
|---|---|---|
| See the entries of a product | "Its description, the "Edit" button and its entries open below it" | The "Edit" and "Delete" buttons |
| Add a product | "A product can't be deleted from the screen yet." | Remove. After "Change a product", add "Delete a product" |
| Messages and problems | - | Add the rows of this document |
| Last paragraph | "Added with CVRA-16, CVRA-17 and CVRA-18", and the links to their pages | Add CVRA-19 and its page |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with CVRA-18 | Add CVRA-19 with PR #13 |
| API | "It has five inventory endpoints" | Six. Add `DELETE /products/{productId}`, with 204, 404 and 409. Link the new page |
| Database, rules | The row for CVRA-19: "Turn `fk_inventory_entries_product` into the message. Delete an entry with `Remove`…" | The first part is done. Give the second part to CVRA-20 |
| Web app | "Nothing can be deleted yet." | A product without entries can be deleted, after a confirmation. Link the new page |
| Rules for endpoints and screens | "CVRA-16, CVRA-17 and CVRA-18 set these rules" | Add CVRA-19, and the rules of this document |
| Rules for endpoints and screens | "For a 409, build an `HttpValidationProblemDetails` with `nameof`, as `AddProductAsync` does" | Use `Conflict(key, text)`, with `nameof` for the key |
| Rules for endpoints and screens | "CVRA-19 and CVRA-20", in two rows | Only CVRA-20 |
| Rules for endpoints and screens | "Don't pass the request's cancellation token to `SaveChangesAsync` or `ExecuteUpdateAsync`" | Add `ExecuteDeleteAsync`, with the same exception as `ExecuteUpdateAsync` |
| Rules for endpoints and screens | The row for CVRA-19: "After deleting, call `reload()` without an id" | **Now wrong.** Replace with the rule of this document |
| Rules for endpoints and screens | The row for CVRA-19: "Put "Delete" next to "Edit"…" | Remove: it is done |
| Rules for endpoints and screens | The row for CVRA-25: "CVRA-17 and CVRA-18 added no migration…" | Add CVRA-19, and `DELETE /products/{productId}` |

**CVRA-18: Edit a product (1376257):** add a "Changed by CVRA-19" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Deleting and adding stock come with CVRA-19 and CVRA-20" | CVRA-19 added deleting; adding stock comes with CVRA-20 |
| Behavior | "While a form is open, for adding or editing, "Edit" and "Add product" are hidden" | Since CVRA-19, "Delete" is hidden too, and an open confirmation hides the three |
| Rules for later stories | The row for CVRA-19 | Mark it as done |

**CVRA-17: Add a product (360620):** add a "Changed by CVRA-19" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "deleting and adding stock come with CVRA-19 and CVRA-20" | CVRA-19 added deleting; adding stock comes with CVRA-20 |
| Rules for later stories | "For a 409, build an `HttpValidationProblemDetails` with `nameof`, as `AddProductAsync` does" | Since CVRA-19, use `Conflict(key, text)` |
| Rules for later stories | The row for CVRA-19: "After deleting, call `reload()` without an id" | **Now wrong.** Done, but with the id of the deleted product. Link the new page for the reason |

**CVRA-16: Inventory list (1212418):** add a "Changed by CVRA-19" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "deleting and adding stock come with CVRA-19 and CVRA-20" | CVRA-19 added deleting; adding stock comes with CVRA-20 |
| Rules for later stories | "Done for CVRA-17 and CVRA-18", in two rows | Also done for CVRA-19 |

**CVRA-14: Product and inventory data model (360559):**

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "CVRA-19 and CVRA-20 will add the other changes" | CVRA-19 deletes products; CVRA-20 will add the changes to entries. Link the new page |
| Rules for later stories | The row for CVRA-19 | The message is done. "Delete an entry with `Remove`…" is now for CVRA-20 |

**Repository guide (557089), "Run and check the web app":**

| Outdated text | Change |
|---|---|
| No row for "The product may or may not have been deleted." | Add it: check the API and the database as in the first row, then press "Delete" again. It is safe |
| "The API log shows `fail:` entries after saving a product with a SKU that already exists…" | Add: one after trying to delete a product with entries. It is also expected |
| The last line links the pages of CVRA-16 to CVRA-18 | Add the new page |

The test counts in the pages of earlier stories are from those stories and stay.
