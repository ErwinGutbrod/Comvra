# CVRA-20: documentation

Draft for publishing to Confluence after the merge.

## Behavior

The stock entries of a product can now be added, changed and deleted from the screen. An open product has an "Add entry" button above its entries, and each entry has its own "Edit" and "Delete".

- The form and the confirmation open above the list, where those of a product open. Their titles name the product: Add entry to “Drill”, Edit entry of “Drill”, Delete this entry of “Drill”?
- "Edit" reads the entry again when it opens, so it can show newer values than the list. **The last save wins, without a warning**, and replaces the six values.
- "Delete" shows the six values of the entry, as they are in the list, and says: "This can't be undone." Nothing is sent yet. An entry can be deleted whatever its quantity.
- **After saving or deleting, the product stays open** and its total is loaded again. The list of products isn't loaded and stays on its page.
- After saving, the entries go to the page where the entry is now, and its row is highlighted. After deleting, they stay on the same page, or go to the new last page if that one no longer exists. No row is highlighted.
- The message appears next to "Add entry". If the product was closed meanwhile, or isn't on the page, it appears above the list.
- While any form or confirmation is open, of a product or an entry, every button that opens another one is hidden. Changing page, or opening another product, doesn't change what was typed or the entry that it is for.
- "Cancel" sends nothing. After an error that shows that the lists can be out of date, it also loads the entries and the total again.
- While saving or deleting, "Cancel" does nothing, and a double click sends only one request.
- When its last entry is deleted, a product says "This product has no entries.", has a total of 0, and can be deleted.

| Field | Required | Rule |
|---|---|---|
| Quantity | Yes | Whole number from 0 to 2147483647, without separators. With a serial number, only 0 or 1 |
| Cost, price | Yes | Per unit, from 0 to 9999999999.99, with at most 2 decimals |
| Expiry date | No | A complete date, from the year 1900 to 9999. It can be in the past |
| Serial number | No | At most 100 characters, in one line. Unique in the product, ignoring case, also against entries with quantity 0 |
| Location | No | At most 100 characters, in one line |

**In the cost and the price, a comma and a point both mean decimals**, whatever the language of the browser: `12,50` and `12.50` are the same. Thousands separators are never accepted, so `1.250` and `1,250` are errors. Nothing is corrected or rounded. "Edit" fills in the amounts with the decimal separator of the list, and without thousands separators.

The form shows every wrong field at once, without sending anything. The other messages are:

| Situation | Message | Form or confirmation |
|---|---|---|
| Added, changed, deleted | The entry was added to “Drill”. / The entry of “Drill” was saved. / The entry of “Drill” was deleted. | Closes |
| Deleting an entry or a product that no longer exists | This entry of “Drill” no longer exists. / “Drill” no longer exists. | Closes |
| Reading the entry for "Edit" | Loading entry… | Stays open |
| It can't be read | The entry could not be loaded. | Stays open, with "Try again" |
| The entry or the product was deleted before "Edit" | This entry no longer exists. / This product no longer exists. | Stays open, without fields |
| One of them was deleted while the form was open | This entry no longer exists, so the values can't be saved. / This product no longer exists, so the values can't be saved. | Stays open |
| The serial number exists | This product already has an entry with this serial number. | Stays open, in the field |
| The same, after a save of it without a clear answer | The same text, and: Your earlier attempt may have saved it. | Stays open, in the field |
| Adding without a serial number, no clear answer | The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first. | Stays open |
| Adding with a serial number, no clear answer | The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice. | Stays open |
| Changing, no clear answer | The changes may or may not have been saved. You can save them again. | Stays open |
| Deleting, no clear answer | The entry may or may not have been deleted. You can try again. | Stays open |
| The API rejects the request without naming a field | The entry was not saved. Check the values and try again. / The changes were not saved. Check the values and try again. / The entry was not deleted. | Stays open |

"No clear answer" means no connection, nothing in 5 seconds, a server error or an unexpected answer. After the warning that saving again can add it twice, the total loads again by itself, and also the entries if the product is open.

If the total or the entries can't be loaded after a change, the message stays, and each one shows its own error with "Try again". The total says "The total could not be loaded." An old total is never shown as if it were current.

With a keyboard:

- "Add entry" goes to the first field. "Edit" goes to the title, and then to the first field when the entry is loaded. "Delete" goes to the title, not to a button.
- After errors in fields, the position goes to the first wrong one. After the warning that saving again can add it twice, it goes to the warning, so pressing Enter again doesn't save.
- Saving and deleting go to "Add entry", so Enter starts the next entry. "Cancel" returns to the button that was used. If that button isn't on the page, both go to "Add entry" of that product, or else to "Add product".

## Technical details

| Path | What changed |
|---|---|
| `backend/src/Convra.Api/EntryEndpoints.cs` | New. The four new endpoints, and the list of entries, moved from `InventoryEndpoints.cs` |
| `backend/src/Convra.Api/EntryRequest.cs` | New. The fields of an entry, with their rules and error texts |
| `backend/src/Convra.Api/Paging.cs` | `FindPageAsync`, which finds the page of an item, for both lists |
| `backend/src/Convra.Api/Program.cs` | Strict JSON numbers in the whole API |
| `frontend/src/EntryForm.tsx`, `EditEntry.tsx`, `DeleteEntry.tsx` | New. The form, the loading before an edit, and the confirmation |
| `frontend/src/entryRules.ts` | New. The rules and texts of `EntryRequest.cs`, and how numbers are typed |
| `frontend/src/entryColumns.ts` | New. The columns of an entry, for the table, the confirmation and the names of the buttons |
| `frontend/src/useForm.tsx`, `useLoaded.ts`, `EditPanel.tsx`, `DeletePanel.tsx` | New. What the forms and confirmations of products and entries share, taken from the components of products |
| `frontend/src/Total.tsx` | New. Loads the total of one product after a change |
| `frontend/src/Products.tsx`, `Entries.tsx` | The buttons, which form is open, and what loads again after each change |
| `frontend/src/PagedList.tsx`, `usePagedList.ts` | `reload(pageOf, isQuiet)` |
| `frontend/src/api.ts` | `getEntry`, `createEntry`, `updateEntry` and `deleteEntry`. One internal function, `send`, makes every request |

There are no new packages, no migration and nothing new in `deploy/`. The products do the same as before.

### Endpoints of one entry

| Request | Success |
|---|---|
| `POST /products/{productId}/entries` | 201 with the entry, without a `Location` header |
| `GET /products/{productId}/entries/{entryId}` | 200 with the entry |
| `PUT /products/{productId}/entries/{entryId}` | 200 with the entry. The six values are replaced |
| `DELETE /products/{productId}/entries/{entryId}` | 204 without a body |

`POST` and `PUT` receive `application/json`:

```json
{"quantity":1,"cost":12.5,"price":20,"expiryDate":"2026-12-31","serialNumber":"SN-1","location":null}
```

The entry in an answer has the same fields as in the list, with its `id` first. An amount can have other zeros at the end than in the list, `12.5` or `12.50`: compare numbers, not texts.

A missing or blank optional text, and a missing date, are saved as null. An empty text as the date can't be read and gives 400. Unknown fields are ignored.

| Status | When | Keys of `errors` |
|---|---|---|
| 400 | `POST` and `PUT`: one or more fields break a rule, also if the product or the entry doesn't exist | One for each wrong field: `quantity`, `cost`, `price`, `expiryDate`, `serialNumber`, `location` |
| 400 | `POST` and `PUT`: the request can't be read. This includes `"5"` as a number, a quantity of `2.5`, `1.0` or `3000000000`, and a date that doesn't exist or isn't `YYYY-MM-DD` | No `errors` |
| 404 | The product doesn't exist. The title is "Product not found" | No `errors` |
| 404 | The product exists, but the entry doesn't or is of another product. The title is "Entry not found" | No `errors` |
| 404 | An id isn't a whole number, or doesn't fit in 32 bits. The title is "Not Found" | No `errors` |
| 409 | `POST` and `PUT`: another entry of the product has the serial number, ignoring case | `serialNumber` |
| 415 | `POST` and `PUT`: another content type | No `errors` |
| 500 | Anything else. The reason is only in the API log | No `errors` |

- **The database decides** about repeated serial numbers and missing products, because two requests can arrive at once. The API turns `ux_inventory_entries_product_serial_number` into the 409 and, when adding, `fk_inventory_entries_product` into "Product not found".
- **One statement:** changing and deleting are one `UPDATE` or `DELETE` that looks for the entry and its product. Two changes at once are never mixed.
- **Log:** a repeated serial number leaves two `fail:` entries when adding and one when changing. Adding to a missing product leaves two. This is expected.
- **Saving and deleting aren't canceled** if the browser stops waiting.

### Changes to existing endpoints

- `GET /products/{productId}/entries` accepts `pageOf`, the id of an entry. It works as in `GET /products`: the answer is the page that has the entry, and `page` is ignored. If the entry doesn't exist or is of another product, `page` is used.
- **JSON numbers are strict in the whole API:** `"5"` isn't a number. The older endpoints read no numbers from a body, so they accept the same as before. In the OpenAPI document, numbers are no longer "integer or string".

### Rules for later stories

| Story | Rule |
|---|---|
| All that receive numbers in JSON | Numbers are strict, from one setting in `Program.cs`. A number as text gives 400 without a key. Make a required number nullable (`int?`) with `[Required]`, so that a missing one gives its key and is never saved as 0 |
| All that add a rule that needs two fields | Use a validation attribute, as `OneUnitWithSerialNumber` does. `IValidatableObject` runs only when no field has an error, so its error would be missing from the answer |
| All that answer 404 | The web app also depends on the title "Entry not found". With "Product not found", they are the two exceptions to "never by the texts" |
| All that add `pageOf` to a list | Use `FindPageAsync` with the sorted ids. It reads all the ids of the list |
| All that add a form | Use `useForm`, and call `start` and `stop` as `EntryForm` does. **This replaces "follow `ProductForm`" (CVRA-17).** Use `EditPanel` if the values must be loaded first |
| All that ask for a confirmation | Use `DeletePanel`. **This replaces "follow `DeleteProduct`" (CVRA-19).** Give the element with the rule the id `delete-rule` |
| All that load one thing | Use `useLoaded`. Its function must be the same in every render, with `useCallback`, or it loads again each time |
| All that send a request from the web app | Use `send`, in `api.ts`. It has the limit of 5 seconds, and never throws |
| All that change the entries of a product | Call `refresh(productId, entryId, isQuiet)` in `Products`. It updates the total without loading the products, and the entries if the product is open. **This replaces "request the list again" (CVRA-16) for entries.** For a change in a product, still use `reload` |
| All that show a total after a change | Use `Total` with a new `key` for each change, so that a late answer can't replace a newer one |
| All that load a list again | `reload(pageOf, isQuiet)`. A quiet request doesn't announce "Loading…", which would replace the final message. Without `isQuiet`, it is quiet only when there is a `pageOf`. After deleting from a list that stays open, use `reload(undefined, true)`. After deleting a product, `reload(id)` still works |
| All that add a button that opens a form | Show it only when `onOpen` is given, so that it is hidden while another form is open |
| All that change a rule or a text of an entry | Change it in `EntryRequest.cs` and in `entryRules.ts`. The rules about separators are only in `entryRules.ts` |
| All that put an amount in a text field | Use `formatAmountToEdit`, not `formatMoney`, which adds thousands separators that the form rejects. Don't use `type="number"`, which hides what was typed when it is wrong |
| CVRA-21 | Fix the language of the browser. The names of an entry's "Edit" and "Delete" have its values with that format, such as "Edit entry: quantity 5, cost 1.00, price 2.00". Two equal entries have equal names: find them by their row, or by the ids `editEntry-<entry id>` and `deleteEntry-<entry id>` |
| CVRA-21 | After a change in an entry, wait for the message and the new total. The list of products isn't requested. To test "no clear answer", stop the API or delay the answer more than 5 seconds. A product can be deleted only after its entries |
| CVRA-25 | There is no new migration. Update the API before the web app. With an old API, "Add entry" says that the entry was not saved, "Edit" that it could not be loaded, and "Delete" that it was not deleted. All three are true. The previous web app sends no numbers, so it works with the new API |

**Older rules that this story completes:**

| From | Rule for CVRA-20 | Result |
|---|---|---|
| CVRA-14, CVRA-16 | Turn the constraint names into messages | Done |
| CVRA-14, CVRA-17 | Trim texts, set maximums, reject more than 2 decimals, and check numbers and dates in the form | Done |
| CVRA-14, CVRA-19 | Delete an entry with `Remove` on the context | Not needed: `ExecuteDeleteAsync` doesn't use `Product.Entries`. The warning about `Product.Entries` is still true for code that loads entities |
| CVRA-17 | Don't copy the message that saving again is safe | Done: only with a serial number |
| CVRA-18, CVRA-19 | Check for deadlocks if one request changes both tables or several rows | Not needed: each request changes one row of one table. The rule stays for later stories |
| CVRA-19 | A missing product when adding is `ProductNotFound()`, not 409 | Done |
| CVRA-19 | "The list of entries has no `pageOf`" | **No longer true** |

## User guide

For the Confluence "User guide" page.

**Add an entry**

1. Select the product's name, and press "Add entry", above its entries.
2. Write the quantity, and the cost and price of one unit. The expiry date, serial number and location are optional.
3. Press "Save". The product stays open with its new total, and the entry is highlighted.

To add another entry with the keyboard, press Enter after saving: the cursor is already on "Add entry".

Write amounts with a comma or a point for the decimals, and nothing for the thousands: `1250,50` or `1250.50`. With a serial number, the quantity can only be 0 or 1.

**Change an entry**

1. Select the product's name, and press "Edit" in the row of the entry.
2. Change the values. To take out or add stock, write the new quantity.
3. Press "Save". If its expiry date changed, the entry can move to another page. The list goes there.

If someone else changes the same entry while your form is open, your save replaces their changes.

When a batch is used up, you can keep it with quantity 0. It keeps its serial number, and its product can't be deleted.

**Delete an entry**

1. Select the product's name, and press "Delete" in the row of the entry.
2. Check the values above the list, and press "Delete" there. To keep the entry, press "Cancel".

**A deleted entry can't be recovered.**

| You see | What to do |
|---|---|
| The entry could not be loaded. | Press "Try again". If it continues, tell the person who runs Convra |
| The total could not be loaded. | Your change is saved. Press "Try again" next to it |
| This entry no longer exists. | Press "Cancel" to update the entries |
| This entry, or this product, no longer exists, so the values can't be saved. | Copy what you need, and press "Cancel" |
| This entry of “Drill” no longer exists. | Nothing: it was already deleted, by someone else or by your earlier attempt |
| Write the cost with only digits, and a comma or a point before at most 2 decimals. | Remove the thousands separator: write `1250`, not `1.250`. The price has the same message |
| This product already has an entry with this serial number. | Look for that entry, also among those with quantity 0. Capital and small letters are the same |
| The entry may or may not have been added. Saving again can add it twice. | Don't save again yet. Look for the entry in the product. If it is there, press "Cancel". If it isn't, wait a moment, reload the page and look again before you add it: reloading closes the form, so copy what you need first |
| The entry may or may not have been added. You can save again… | Press "Save" again, with the same serial number |
| The entry may or may not have been deleted. | Press "Delete" again: it is safe. Or press "Cancel" and look at the entries |
| The entry was not saved, or was not deleted. | Try again. If it continues, tell the person who runs Convra |
| The entry was added, but the entries could not be loaded | The entry is saved. Press "Try again" in the entries |

For developers, the messages are explained in [frontend/README.md](../../frontend/README.md#manage-the-entries-of-a-product), and the endpoints in [backend/README.md](../../backend/README.md#add-change-or-delete-an-entry).

## Known limits

- **Windows: not checked yet.** The human does the six checks at the end of the [spec](spec.md) before merging. Result: pending.
- **Not tested:** a real screen reader, and browsers other than Chromium on Linux.
- There is no history of changes, and a deleted entry can't be restored. An entry can't be moved to another product.
- An entry without a serial number can be added twice if the user saves again after no clear answer. The same happens if they change or remove the serial number before saving again.
- After no clear answer, the first request can finish after the entries were loaded again. Loading the page again shows the final result.
- "Not saved" and "not deleted" are about the last attempt. If an earlier one got no clear answer, it may have worked. "Cancel" loads the entries and shows the result. This comes from reading the code and wasn't tested.
- An amount copied from the list can have thousands separators, which the form rejects.
- An incomplete date that the user then removes keeps its error until the next "Save", which works.
- If a program sends an amount with more than about 28 digits, .NET rounds it before the rules check it. The form can't send one.
- Two equal entries without a serial number have buttons with the same name for screen readers.
- A product that someone else deleted stays in the list, with "This product no longer exists.", until the list loads again.
- If two people exchange the serial numbers of two entries at the same instant, one can get a 500, and nothing of theirs is saved. This wasn't tested.
- If Enter is held down on the confirmation's "Delete", the entry is deleted once, and then the empty "Add entry" form opens with its errors in place of the message. A normal press doesn't cause it.

## Test counts

Backend: 366 tests (55 unit and 311 integration). Frontend: 410 tests. All 41 acceptance criteria in the spec passed on Linux; see the [test report](test-report.md). The backend count is from the developers' run. The tester didn't repeat the suites.

## Publishing map

On 2026-12-28, the pages marked "Read" below were read again. Publish only after the merge, and link CVRA-20 and PR #14. In Confluence, link to the READMEs on develop in GitHub. Before publishing, update the Windows result in Known limits. The review of PR #14 found nothing that had to be fixed; its one optional finding was fixed.

**Edit as HTML, and keep the dates:** CVRA-14, CVRA-16, CVRA-17, CVRA-18, CVRA-19 and the Release notes. Reading them as Markdown drops their dates. The other pages marked "Read" lose nothing.

| Page | ID | Action |
|---|---|---|
| CVRA-20: Manage stock entries | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary, with the Windows result |
| User guide | 131092 | Read. Update; see below |
| Architecture | 65942 | Read. Update; see below |
| CVRA-19: Delete a product | 1343511 | Read. Update, HTML; see below |
| CVRA-18: Edit a product | 1376257 | Read. Update, HTML; see below |
| CVRA-17: Add a product | 360620 | Read. Update, HTML; see below |
| CVRA-16: Inventory list | 1212418 | Read. Update, HTML; see below |
| CVRA-14: Product and inventory data model | 360559 | Read. Update, HTML; see below |
| CVRA-11: .NET 10 API skeleton | 163893 | Read. Update; see below |
| Repository guide | 557089 | Read. Update "Run and check the web app"; see below |
| Release notes | 229573 | Read. Update, HTML: add CVRA-20 first under "Merged into develop, not yet released" |
| CVRA-10, CVRA-12, CVRA-13, CVRA-15 | 196777, 753665, 753699, 1081392 | Not read. No change expected: a search for "CVRA-20" doesn't find them |
| Agent development workflow, Development, Features, Operations, Convra (space home) | 458753, 163862, 196754, 458771, 65882 | Not read, for the same reason. Features only gets the new child page |

**User guide (131092):**

| Section | Outdated text | Change |
|---|---|---|
| See the entries of a product | "Its description, the "Edit" and "Delete" buttons and its entries open below it" | Add the "Add entry" button |
| After "Change a product" and "Delete a product" | - | Add "Add an entry", "Change an entry" and "Delete an entry" |
| Delete a product | "Only a product without entries can be deleted, and entries with quantity 0 also count." | Add: delete its entries first |
| Messages and problems | - | Add the rows of this document |
| Messages and problems | "This product no longer exists.": "In the form, press "Cancel" to update the list. In the entries, reload the page" | "In the entries or the total, reload the page" |
| Messages and problems | "Your earlier attempt may have saved it.": "look for the product in the list" | The product or the entry |
| Messages and problems | "The changes may or may not have been saved.": "look at the product in the list" | The product or the entry |
| Messages and problems | "This product can't be deleted because it has inventory entries.": "Press "Cancel". The product stays" | Add: to delete it, delete its entries first |
| Last paragraph | "Added with CVRA-16, CVRA-17, CVRA-18 and CVRA-19", and the links to their pages | Add CVRA-20 and its page |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with "CVRA-19 (PR #13) added deleting a product." | Add CVRA-20 with PR #14 |
| API | "It has six inventory endpoints." | Ten. Add the four of one entry, with their statuses. Link the new page |
| API | "`GET /products` also accepts `pageOf`, which finds the page of a product." | Both lists accept it |
| Database, rules | The row for CVRA-20: "Turn the constraint names into messages…" | Done. Keep the rule for all: checking first in the API isn't enough |
| Database, rules | The row for CVRA-20: "Trim text, save empty optional text as null…" | Done. Keep it for all, with `TextInput` |
| Database, rules | The row for CVRA-20: "Delete an entry with `Remove` on the context…" | Replace: entries are deleted with `ExecuteDeleteAsync`. Code that loads entities must not take an entry out of `Product.Entries` |
| Web app | "A form above the list adds and changes products. A product without entries can be deleted, after a confirmation." | Also entries. Link the new page |
| Rules for endpoints and screens | "CVRA-16, CVRA-17, CVRA-18 and CVRA-19 set these rules" | Add CVRA-20, and the rules of this document |
| Rules for endpoints and screens | "The only exception is the title "Product not found" of a 404" | Two exceptions: also "Entry not found" |
| Rules for endpoints and screens | The row for CVRA-20: "Handle the database's constraint errors…" | Done. Keep it for all that save |
| Rules for endpoints and screens | The row for CVRA-20: "After saving or deleting, request the list again…" | **Now wrong for entries.** Replace with the rule about `refresh` |
| Rules for endpoints and screens | "Follow `ProductForm`: a `useRef` flag against double clicks…" | Use `useForm`, which does all of it |
| Rules for endpoints and screens | "Follow `DeleteProduct`: put the keyboard position on the title, not on a button" | Use `DeletePanel`, which does it |
| Rules for endpoints and screens | The row for a deletion: "The list of entries has no `pageOf`" | **Now wrong.** Remove, and add the rule about `reload(pageOf, isQuiet)` |
| Rules for endpoints and screens | The rows for CVRA-20: "Use `TextInput` for the texts of an entry…", "Don't copy the message that saving again is safe…" and "If the product is deleted while an entry is added…" | Remove: they are done |
| Rules for endpoints and screens | The row for CVRA-20: "Adding an entry locks its product for a moment…" | Keep it for all: "If one request changes both tables, or several rows, check for deadlocks" |
| Rules for endpoints and screens | The row for CVRA-25: "CVRA-17, CVRA-18 and CVRA-19 added no migration…" | Add CVRA-20, the four endpoints of one entry, and `pageOf` in the list of entries |

**CVRA-19: Delete a product (1343511):** add a "Changed by CVRA-20" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Adding stock comes with CVRA-20." | CVRA-20 added adding, changing and deleting entries |
| Behavior | "While the confirmation or a form is open, "Add product", "Edit" and the list's "Delete" are hidden." | Since CVRA-20, also the buttons of the entries |
| Technical details | "The confirmation, its request and its messages", for `DeleteProduct.tsx` | Since CVRA-20, what it shares with the confirmation of an entry is in `DeletePanel.tsx` |
| Rules for later stories | "The list of entries has no `pageOf`" | **Now wrong.** It has one since CVRA-20 |
| Rules for later stories | "Follow `DeleteProduct`: put the keyboard position on the title, not on a button" | Since CVRA-20, use `DeletePanel` |
| Rules for later stories | The three rows for CVRA-20 | Done. The one about `Remove`: with `ExecuteDeleteAsync` instead |
| Known limits | "Until CVRA-20, entries can't be removed from the screen. A product that has had entries can be deleted only if they were removed with SQL." | **Now wrong.** Remove |

**CVRA-18: Edit a product (1376257):** add a "Changed by CVRA-20" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "CVRA-19 added deleting; adding stock comes with CVRA-20." | CVRA-20 added managing the entries |
| Behavior | "An open product has an "Edit" button, between its description and its entries." | Since CVRA-20, "Add entry" is also there, above the entries |
| Behavior | "Since CVRA-19, "Delete" is hidden too, and an open confirmation hides the three." | Since CVRA-20, also the buttons of the entries |
| Technical details | "Reads the product, and shows the title, the loading messages and the form", for `EditProduct.tsx` | Since CVRA-20, what it shares with an entry is in `EditPanel.tsx` and `useLoaded.ts` |
| Rules for later stories | "It is the exception to "never by the texts"" | Since CVRA-20, "Entry not found" is another |
| Rules for later stories | The row for CVRA-20: "Adding an entry locks its product for a moment…" | Done: no request changes both tables |

**CVRA-17: Add a product (360620):** add a "Changed by CVRA-20" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "adding stock comes with CVRA-20" | CVRA-20 added managing the entries |
| Behavior | "The message stays until "Add product" is pressed again or, since CVRA-18 and CVRA-19, "Edit" or "Delete" is pressed." | Since CVRA-20, also the buttons of the entries |
| Technical details | "The form, its messages and its keyboard position", for `ProductForm.tsx` | Since CVRA-20, what it shares with the form of an entry is in `useForm.tsx` |
| Changes to the lists | "`GET /products` accepts `pageOf`, the id of a product." | Since CVRA-20, the list of entries also accepts it, with the id of an entry |
| Rules for later stories | "Follow `ProductForm`: a `useRef` flag against double clicks…" | Since CVRA-20, use `useForm` |
| Rules for later stories | The two rows for CVRA-20 | Done |

**CVRA-16: Inventory list (1212418):** add a "Changed by CVRA-20" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "adding stock comes with CVRA-20" | CVRA-20 added managing the entries |
| Behavior | "The page doesn't update by itself." | Since CVRA-20, a change in an entry updates its total and entries. The changes of other people still need a reload |
| Technical details | "The two endpoints and the fields that they return", for `InventoryEndpoints.cs` | Since CVRA-20, those of the entries are in `EntryEndpoints.cs` |
| Endpoints | "Since CVRA-17, they also answer with `page`, and `GET /products` also accepts `pageOf`." | Since CVRA-20, both accept `pageOf` |
| Rules for later stories | "Since CVRA-18, the only exception is the title "Product not found" of a 404" | Since CVRA-20, also "Entry not found" |
| Rules for later stories | "Also done for CVRA-18; CVRA-20 does the same." | Also done for CVRA-20 |
| Rules for later stories | "Done for CVRA-17, CVRA-18 and CVRA-19.", in two rows | Also done for CVRA-20. In the second row: for entries, without loading the products, so the product stays open |

**CVRA-14: Product and inventory data model (360559):**

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "CVRA-20 will add the changes to entries." | CVRA-20 adds, changes and deletes entries. Link the new page |
| Behavior | "Extra decimals are rounded without an error: 1.005 is saved as 1.01." | Add: only with SQL. Since CVRA-20, the API rejects them |
| Rules for later stories | "Done for CVRA-17 and CVRA-18.", in two rows | Also done for CVRA-20 |
| Rules for later stories | "For CVRA-20: delete an entry with `Remove` on the context, not by taking it out of `Product.Entries`" | Done, with `ExecuteDeleteAsync`. The warning about `Product.Entries` stays for code that loads entities |
| Known limits | "Since CVRA-17, the API sets one for the texts of a product." | Since CVRA-20, also for those of an entry: 100 characters |

**CVRA-11: .NET 10 API skeleton (163893):** add a "Changed by CVRA-20" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "Since CVRA-19, it lists the six inventory endpoints; CVRA-16 added the first two, CVRA-17 the third, CVRA-18 the next two, and CVRA-19 the sixth." | Ten since CVRA-20, which added the last four |

**Repository guide (557089), "Run and check the web app":**

| Outdated text | Change |
|---|---|
| "The page shows "The products could not be loaded.", "The product could not be loaded." or "The entries could not be loaded."" | Add "The entry could not be loaded." and "The total could not be loaded." |
| "The form shows "The changes may or may not have been saved."" | No change: it is also true for an entry |
| No row for "The entry may or may not have been added." | Add it: check the API and the database as in the first row, then look at the entries of the product. Without a serial number, saving again can add it twice |
| No row for "The entry may or may not have been deleted." | Add it to the row of the product: pressing "Delete" again is safe |
| "The API log shows `fail:` entries after saving a product with a SKU that already exists: two when adding, one when changing…" | Add: the same for an entry with a repeated serial number, and two after adding an entry to a product that no longer exists |
| The last line links the pages of CVRA-16 to CVRA-19 | Add the new page |

The test counts in the pages of earlier stories are from those stories and stay.
