# CVRA-18: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Products can now be changed from the screen. An open product has an "Edit" button, between its description and its entries. It opens the form of CVRA-17 with the product's SKU, name and description. Deleting and adding stock come with CVRA-19 and CVRA-20.

- The form opens above the list, where "Add product" was. Its title says which product it is: Edit “Drill”. The list stays visible and usable, and changing page or opening another product doesn't change the form.
- The form reads the product again when it opens, so it can show newer values than the list.
- While a form is open, for adding or editing, "Edit" and "Add product" are hidden.
- After saving, the form closes and a message confirms it: “Drill” was saved. The list loads again, goes to the page where the product is now, highlights its row and scrolls to it.
- The id, the entries and the total don't change. Saving without changes is allowed.
- **The last save wins, without a warning.** If someone else changes the product while the form is open, the save replaces their three values.
- The rules and their messages are the same as when adding. A product can keep its own SKU or change only its case. The SKU of another product is rejected.
- A product that breaks the rules, which only SQL can add, opens with its complete text. It can be saved only when every field meets the rules, also the ones that the user didn't change.

"Cancel", "Saving…", a double click and the errors in fields work as in CVRA-17. The other messages are:

| Situation | Message |
|---|---|
| Reading the product | Loading product… |
| It can't be read: no connection, nothing in 5 seconds, a server error or an invalid answer | The product could not be loaded. |
| It was deleted before "Edit" | This product no longer exists. |
| It was deleted while the form was open | This product no longer exists, so the changes can't be saved. |
| A save without a clear answer, for the same reasons | The changes may or may not have been saved. You can save them again. |
| The API rejects the changes without naming a field | The changes were not saved. Check the values and try again. |

"Cancel" loads the list again after a save without a clear answer, or when the product no longer exists.

With a keyboard, "Edit" moves the position to the form's title, and then to SKU when the product is loaded. "Cancel" returns to "Edit", or to "Add product" if that button is no longer on the page. Saving goes to "Add product".

## Technical details

| Path | What changed |
|---|---|
| `backend/src/Convra.Api/InventoryEndpoints.cs` | The new `GET` and `PUT /products/{productId}` |
| `frontend/src/EditProduct.tsx` | New. Reads the product, and shows the title, the loading messages and the form |
| `frontend/src/ProductForm.tsx` | Accepts a `product` to change. Without it, it adds one, as before |
| `frontend/src/api.ts` | `getProduct` and `updateProduct` |
| `frontend/src/Products.tsx` | The "Edit" button, which form is open, and the keyboard position after it closes |

There are no new packages, no migration and nothing new in `deploy/`.

### Endpoints

Both answer 200 with the product, with the same fields as in the list and its real total:

```json
{"id":46,"sku":"AB-1","name":"Big drill","description":null,"totalQuantity":12}
```

`PUT` receives the same body as `POST /products`, and replaces the three values: a missing description is saved as null. An `id` or a total in the body is ignored.

| Status | When | `errors` |
|---|---|---|
| 400 | `PUT`: a field breaks a rule, or the request can't be read | As in `POST /products` |
| 404 | The product doesn't exist. The title is "Product not found" | Absent |
| 404 | The id isn't a whole number, or doesn't fit in 32 bits. The title is "Not Found" | Absent |
| 409 | `PUT`: another product has the SKU, ignoring case | `sku` |
| 415 | `PUT`: another content type | Absent |
| 500 | Anything else. The reason is only in the API log | Absent |

- **Order:** the values are checked before the product. Wrong values for a product that doesn't exist give 400.
- **Missing product:** the web app says "no longer exists" only for a 404 with the title "Product not found". Any other 404 can come from a wrong address or a proxy.
- **One `UPDATE`:** `PUT` writes the three values with `ExecuteUpdateAsync`, so two changes at once are never mixed.
- **Duplicates:** the database decides, as when adding. A duplicate leaves one `fail:` entry in the log; when adding, it leaves two.
- **Saving isn't canceled:** if the browser stops waiting, the save continues.

### Rules for later stories

The rules of CVRA-17 don't change. These are new:

| Story | Rule |
|---|---|
| All that answer 404 for a product | Use `ProductNotFound()`. The web app depends on its title: don't change it without changing `api.ts`. It is the exception to "never by the texts" |
| All that change data | To replace several values, use one `ExecuteUpdateAsync`, without the request's cancellation token. It throws `PostgresException` directly, not inside a `DbUpdateException` as `SaveChangesAsync` does |
| All that open a form from the list | Hide the buttons that open a form while one is open. Close the form, load the list and move the keyboard position in `Products`, inside `flushSync` |
| CVRA-19 | Put "Delete" next to "Edit". A change at the same time as the deletion already gives 200 or 404 |
| CVRA-20 | Adding an entry locks its product for a moment. If one request changes both tables, check for deadlocks |
| CVRA-25 | There is no new migration. Update the API before the web app: with an old API, "Edit" says that the product could not be loaded |

## User guide

For the Confluence "User guide" page.

**Change a product**

1. Select the product's name, and press "Edit", below its description.
2. Change the SKU, the name or the description. The total can't be changed here.
3. Press "Save". The list goes to the product and highlights it.

To leave without saving, press "Cancel". What you typed is lost. While a form is open, you can't open another one: save or cancel first.

If someone else changes the same product while your form is open, your save replaces their changes.

| You see | What to do |
|---|---|
| The product could not be loaded. | Press "Try again". If it continues, tell the person who runs Convra |
| This product no longer exists. | In the form, press "Cancel" to update the list. In the entries, reload the page |
| This product no longer exists, so the changes can't be saved. | Copy what you need, and press "Cancel" |
| The changes may or may not have been saved. | Press "Save" again: it is safe. Or press "Cancel" and look at the product in the list. If it continues, tell the person who runs Convra |
| The changes were not saved. Check the values and try again. | Check what you typed and save again. If it continues, tell the person who runs Convra |
| “Drill” was saved, but the products could not be loaded | The changes are saved. Press "Try again" in the list |

For developers, the messages are explained in [frontend/README.md](../../frontend/README.md#edit-a-product), and the endpoints in [backend/README.md](../../backend/README.md#add-or-change-a-product).

## Known limits

- **Not tested:** a real screen reader, Windows, and browsers other than Chromium on Linux. The human's five checks on Windows, at the end of the [spec](spec.md), have no recorded result yet.
- There is no history of changes, and nobody is told when a save replaces someone else's.
- To exchange the SKUs of two products, give one of them a temporary SKU first.
- If two people exchange the SKUs of two products at the same instant, one can get a 500 instead of a 409. Nothing is saved, and saving again gives the normal message.
- After a save without a clear answer, the first save can finish late and replace a second one with other values. This is very rare and wasn't tested. Loading the page again shows what was saved.
- A SKU or name saved with SQL can have a hidden line break. "Save" shows the error, and typing in the field corrects it.
- The limits of the form in CVRA-17 also apply: no address of its own, and loading the list closes the open product.

## Test counts

Backend: 179 tests (17 unit and 162 integration). Frontend: 194 tests. All 26 acceptance criteria in the spec passed on Linux; see the [test report](test-report.md).

## Publishing map

All 17 pages of the Confluence space "Convra" were read on 2026-12-27. Publish only after the merge, and link CVRA-18 and PR #12. In Confluence, link to the READMEs on develop in GitHub.

Reading as Markdown drops the dates of some pages. Edit these as HTML, and keep the dates: CVRA-14, CVRA-16, CVRA-17 and the Release notes.

| Page | ID | Action |
|---|---|---|
| CVRA-18: Edit a product | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary, with the Windows result if there is one |
| User guide | 131092 | Update; see below |
| Architecture | 65942 | Update; see below |
| CVRA-17: Add a product | 360620 | Update; see below |
| CVRA-16: Inventory list | 1212418 | Update; see below |
| CVRA-14: Product and inventory data model | 360559 | Update. Outdated: "CVRA-18 to CVRA-20 will add the other changes": CVRA-18 now changes products. In "Rules for later stories", the two rows that say "Done for CVRA-17" are also done for CVRA-18 |
| CVRA-11: .NET 10 API skeleton | 163893 | Update. Add a "Changed by CVRA-18" note. Outdated: "it lists the three inventory endpoints", which are now five |
| Repository guide | 557089 | Update "Run and check the web app". Add "The product could not be loaded." to the row of the messages that could not be loaded, and a row for "The changes may or may not have been saved": check the API and the database, then save again. Outdated: "two `fail:` entries": it is one when changing. Link the new page in the last line |
| Release notes | 229573 | Update: add CVRA-18 first under "Merged into develop, not yet released" |
| CVRA-10, CVRA-12, CVRA-13, CVRA-15 | 196777, 753665, 753699, 1081392 | No change: nothing in them is affected |
| Agent development workflow, Development, Features, Operations, Convra (space home) | 458753, 163862, 196754, 458771, 65882 | No change. Features only gets the new child page |

**User guide (131092):**

| Section | Outdated text | Change |
|---|---|---|
| See the entries of a product | "Its description and entries open below it" | Add the "Edit" button |
| Add a product | "A product can't be changed or deleted from the screen yet, so check the SKU and the name before you save." | "A product can't be deleted from the screen yet." After this section, add "Change a product" |
| Messages and problems | "This product no longer exists." with "Reload the page to update the list" | Replace with the row of this document, and add the other rows |
| Last paragraph | "Added with CVRA-16 and CVRA-17" | Add CVRA-18 and its page |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with CVRA-17 | Add CVRA-18 with PR #12 |
| API | "It has three inventory endpoints" | Five. Add `GET` and `PUT /products/{productId}`, with 400, 404 and 409. Link the new page |
| Database, rules | The two rows for CVRA-18 and CVRA-20 | Leave only CVRA-20 |
| Web app | "A form above the list adds products. Nothing can be changed or deleted yet." | The form adds and changes products. Nothing can be deleted yet. Link the new page |
| Rules for endpoints and screens | "CVRA-16 and CVRA-17 set these rules" | Add CVRA-18, and the rules of this document |
| Rules for endpoints and screens | "Clients decide by the status and the keys of `errors`, never by the texts" | Add the exception: the title "Product not found" |
| Rules for endpoints and screens | "CVRA-18 to CVRA-20", in two rows | "CVRA-19 and CVRA-20" |
| Rules for endpoints and screens | "Don't pass the request's cancellation token to `SaveChangesAsync`" | Add `ExecuteUpdateAsync`, and its different exception |
| Rules for endpoints and screens | The row for CVRA-18 | Remove: it is done |
| Rules for endpoints and screens | The row for CVRA-25: "CVRA-17 added no migration…" | Add that CVRA-18 didn't either, and that the web app also needs `GET` and `PUT /products/{productId}` |

**CVRA-17: Add a product (360620):** add a "Changed by CVRA-18" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Editing, deleting and adding stock come with CVRA-18 to CVRA-20" | CVRA-18 added editing; the rest comes with CVRA-19 and CVRA-20 |
| Technical details | The link to `backend/README.md#add-a-product` | `#add-or-change-a-product`: the section has a new name |
| POST /products | "It has no `Location` header, because one product has no address yet" | It still has none, because no client needs it. Since CVRA-18, a product has an address |
| Rules for later stories | The row for CVRA-18 | Mark it as done. Products above the maximums open complete, and must be corrected to be saved |
| Rules for later stories | The row about `SaveChangesAsync` | Link the new page for `ExecuteUpdateAsync` |

**CVRA-16: Inventory list (1212418):** add a "Changed by CVRA-18" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "changing, deleting and adding stock come with CVRA-18 to CVRA-20" | CVRA-18 added changing; the rest comes with CVRA-19 and CVRA-20 |
| Rules for later stories | "never by the texts" | Add the exception: the title "Product not found" |
| Rules for later stories | "CVRA-18 and CVRA-20 do the same", and "Done for CVRA-17" in two rows | Also done for CVRA-18 |

The test counts in the pages of earlier stories are from those stories and stay.
