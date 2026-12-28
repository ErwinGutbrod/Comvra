# CVRA-20: plan

## Approach

Four new endpoints for one entry, `pageOf` in the list of entries, and three new components: the form, the loading before an edit, and the confirmation. **No new packages, no migration, nothing in `deploy/`, and no files outside `backend/`, `frontend/` and `specs/`.**

| Choice | Reason |
|---|---|
| The database decides about serial numbers and missing products. The API turns the constraint names into answers | Checking first leaves a moment in which someone else can save |
| Changing and deleting are one `UPDATE` or `DELETE` that looks for the entry **and** its product | An entry of another product is simply 0 rows. Two changes at once are never mixed |
| JSON numbers are strict in the whole API, with one line in `Program.cs` | See below |
| After a change, the web app asks for the product again with the existing `GET /products/{id}`, and shows only its new total | See below |
| `pageOf` for entries works as for products: read the ids in order and find the position | The order is written once. With 10,000 entries it took 10 to 19 ms, against 4 ms without it |
| What the forms and panels of products and entries have in common moves to shared code | Copying it would repeat about 250 lines about focus, double clicks and messages. The existing tests of products protect the change |

**Why strict numbers in the whole API.** ASP.NET accepts `"5"` as a number by default. Both options reject it: `[JsonNumberHandling(Strict)]` on the new type, which is the narrowest, or the setting for every endpoint. With the first one, the OpenAPI document still says that a string is accepted, which would be false. With the second one it is right. The existing endpoints read no numbers from a body, so their behavior doesn't change. Only their description does: numbers are no longer "integer or string".

**Why the total is loaded by itself.** Loading the products again would remove the table, which closes the open product. Instead, `ProductTable` remembers which products have had changes in their entries. The row of each one shows a small `Total` component, which loads its own total and has its own "Try again". Each change creates a new `Total` and cancels the old one, so an older answer can't win. When the list loads again, the table is new and uses the totals of the list. If the list is loading when a save ends, its answer can have the old total, so it is requested again. Rejected: adding the total to the list of entries, which doesn't help when the product is closed, and keeping the old list on the screen while it loads again, which can move the open product to another page.

## API contract and data changes

Fixed: backend and frontend are built in parallel from it.

### Requests and answers

| Request | Success |
|---|---|
| `POST /products/{productId}/entries` | **201** with the entry, without a `Location` header |
| `GET /products/{productId}/entries/{entryId}` | **200** with the entry |
| `PUT /products/{productId}/entries/{entryId}` | **200** with the entry. The six values are replaced |
| `DELETE /products/{productId}/entries/{entryId}` | **204** without a body |

`POST` and `PUT` receive `application/json`:

```json
{"quantity":1,"cost":12.5,"price":20,"expiryDate":"2026-12-31","serialNumber":"SN-1","location":null}
```

An entry in an answer has the same fields as in the list:

```json
{"id":46,"quantity":1,"cost":12.5,"price":20,"expiryDate":"2026-12-31","serialNumber":"SN-1","location":null}
```

- The answers to `POST` and `PUT` have the values of the request, with the texts trimmed. An amount is the same number as in the list, but it can be written with other zeros at the end: `12.5` and `12.50`. Compare numbers, not texts.
- A missing or null optional field is saved as null. So is a blank text. An empty `expiryDate` (`""`) is not a date: the web app sends null.
- Unknown fields, such as `id`, are ignored.

### Rules and texts

Both sides use these texts. The form decides only by the status, the keys, and the two titles of 404.

| Key | Rule | Text |
|---|---|---|
| `quantity` | Missing or null | Enter a quantity. |
| | Below 0 | The quantity can't be negative. |
| | Above 1 with a serial number | The quantity can only be 0 or 1 with a serial number. |
| `cost`, `price` | Missing or null | Enter a cost. / Enter a price. |
| | Below 0 | The cost can't be negative. |
| | Above 9,999,999,999.99 | The cost can be at most 9999999999.99. |
| | More than 2 decimals. `12.500` has only one | The cost can have at most 2 decimals. |
| `expiryDate` | Before 1900-01-01 | Enter a complete date from the year 1900 on, or leave it empty. |
| `serialNumber` | More than 100 characters, after trimming | The serial number can have at most 100 characters. |
| | Control characters or line breaks | The serial number has line breaks or other characters that can't be used. |
| | 409: another entry of the product has it | This product already has an entry with this serial number. |
| `location` | As the serial number, without the 409 | The location can have… / The location has… |

`price` has the texts of `cost` with its own name. Trimming, length and control characters are the ones of the [CVRA-17 plan](../CVRA-17/plan.md). The maximum has no thousands separators, because the form would reject them.

### Errors, in the order of the checks

| Status | When | `title` | `errors` |
|---|---|---|---|
| 404 | An id in the address isn't a whole number, or is outside 32 bits | Not Found | Absent |
| 415 | `POST` and `PUT`: another content type | Unsupported Media Type | Absent |
| 400 | `POST` and `PUT`: the request can't be read. This includes a wrong type, `"5"`, a quantity of `2.5`, `1.0` or `3000000000`, an amount above the limits of .NET such as `1e30`, and a date that doesn't exist or isn't `YYYY-MM-DD` | Bad Request | Absent |
| 400 | `POST` and `PUT`: one or more fields break a rule, also if the product or the entry doesn't exist | One or more validation errors occurred. | One key per wrong field |
| 404 | The product doesn't exist | **Product not found** | Absent |
| 404 | The product exists, but the entry doesn't or is of another product | **Entry not found** | Absent |
| 409 | `POST` and `PUT`: the serial number is repeated in the product, ignoring case | Conflict | `serialNumber` |
| 500 | Anything else | An error occurred while processing your request. | Absent, and no details |

### `GET /products/{productId}/entries`: new `pageOf`

The id of an entry, from 1 to 2,147,483,647. It works as in `GET /products`: the answer is the page that has that entry, and `page` is ignored. If the entry doesn't exist or is of another product, `page` is used. 0 or a negative number gives 400 with the key `pageOf`. Text or a number above the maximum gives 400 without `errors`. The rest of the answer doesn't change.

The web app calls `GET /api/products/1/entries?page=1&pageSize=20&pageOf=46`, in this order.

### Data changes

None. CVRA-14 already created the constraints.

## Backend / deploy tasks

Only backend-dev, only in `backend/`. Nothing in `deploy/`.

**B1. Strict numbers**, in `Program.cs`: `ConfigureHttpJsonOptions` with `NumberHandling = JsonNumberHandling.Strict`, and a comment with the reason.

**B2. `EntryRequest.cs`**: a **`public`** record, as `ProductRequest`.
- `int? Quantity`, `decimal? Cost`, `decimal? Price` and `DateOnly? ExpiryDate`. They can be null so that a missing number is an error and never 0. The two texts are trimmed with `TextInput.Clean`.
- Existing attributes where they are enough: `[Required]`, `[Range]`, `[StringLength]` and `[NoControlCharacters]`. For the date, `[Range(typeof(DateOnly), "1900-01-01", "9999-12-31", ParseLimitsInInvariantCulture = true)]`.
- Two small attributes: one for amounts, which gives the first text of the table that applies, and one for the quantity with a serial number, which reads the serial number from `ValidationContext.ObjectInstance`. **Don't use `IValidatableObject`** for that rule: it runs only when no field has an error, so AC17 would lose one.

**B3. `pageOf`**, in `Paging.cs` and `InventoryEndpoints.cs`: move the search of the products to one function that receives the sorted ids, and use it in both lists.

**B4. The endpoints**, in `InventoryEndpoints.cs`. If the file gets hard to read, move those of entries to `EntryEndpoints.cs`. Never pass the cancellation token.
- **`POST`**: add and `SaveChangesAsync`. Don't read the product first. The errors arrive as a `PostgresException` **inside** a `DbUpdateException`.
- **`PUT`**: one `ExecuteUpdateAsync` with the six values. **`DELETE`**: one `ExecuteDeleteAsync`. Both look for the id **and** the product id. A `PostgresException` arrives **directly**.
- **`GET`**: the same projection as the list, written once.
- When no entry is found, look for the product: `EntryNotFound` if it exists, or the existing `ProductNotFound()`. If the product is deleted between the two queries, both answers are true and neither is 500.
- Describe the statuses in the OpenAPI document: `POST` 201, 400, 404, 409; `GET` 200, 404; `PUT` 200, 400, 404, 409; `DELETE` 204, 404.

| Constraint | Request | Answer |
|---|---|---|
| `ux_inventory_entries_product_serial_number` | `POST`, `PUT` | 409, with `Conflict(nameof(EntryRequest.SerialNumber), …)` |
| `fk_inventory_entries_product` (23503) | `POST` | `ProductNotFound()` |
| Any other, such as `ck_…` | - | The general 500. The validation has already rejected these values, so it would be a defect |

**B5. Tests**: new `EntryRequestTests.cs` in the unit tests, and `AddEntryTests.cs`, `EditEntryTests.cs` and `DeleteEntryTests.cs` in the integration tests. Share the invalid cases in `TestHelpers.cs`. In `InventoryTests.cs`, add `pageOf` for entries and the new lines of the OpenAPI test. No existing assertion changes.

**B6. `backend/README.md`**: the endpoints in the table; `pageOf` for entries; a section "Add, change or delete an entry" with the fields, the limits, and that a deleted entry can't be recovered; that numbers must be JSON numbers. In "Errors", the `fail:` entries in the log: two when adding a repeated serial number or to a missing product, and one when changing.

## Frontend tasks

Only frontend-dev, only in `frontend/`. F1 and F2 change the code of products without changing what it does: run the existing tests after each one, before going on.

**F1. Requests**, in `src/api.ts`: move the 5 seconds and the reading of the body, now repeated in each function, to one internal function. Add `getEntry`, `createEntry`, `updateEntry` and `deleteEntry`, which never throw. The results of the product functions don't change.

| Answer | `getEntry` | Save | Delete |
|---|---|---|---|
| Expected status, with a valid entry (204 needs no body) | `ready` | `saved` | `deleted` |
| 404 "Product not found" | `productNotFound` | `productNotFound` | `productNotFound` |
| 404 "Entry not found" | `entryNotFound` | `entryNotFound` | `entryNotFound` |
| Any other 4xx | `error` | `rejected`, with the known keys and whether it is 409 | `rejected` |
| Anything else | `error` | `unknown` | `unknown` |

**F2. Shared code**, taken from the components of products:

| New | From | Contains |
|---|---|---|
| `useForm.tsx` | `ProductForm` | What was typed, errors, one save at a time, "Saving…", focus on the first wrong field |
| `useLoaded.ts` | `EditProduct` | Loading once, "Try again", and ignoring late answers. `Total` also uses it |
| `EditPanel.tsx` | `EditProduct` | The title, the messages while loading, and the form when it is ready |
| `DeletePanel.tsx` | `DeleteProduct` | The confirmation: focus on the title, one request, "Deleting…", errors |

`ProductForm`, `EditProduct` and `DeleteProduct` keep their properties and texts.

**F3. Rules**, in new `src/entryRules.ts`, and `src/format.ts`:
- Trim with `trimText`. The first rule that fails gives the error:

| Field | Accepted | If not |
|---|---|---|
| Any number | - | Empty: "Enter a …". Starts with `-` and a digit: "… can't be negative." |
| Quantity | `^\d+$` | Write the quantity as a whole number, without separators. |
| | Up to 2147483647 | The quantity can be at most 2147483647. |
| | 0 or 1 with a serial number | The text of the contract |
| Cost, price | `^\d+([.,]\d{1,2})?$` | Write the cost with only digits, and a comma or a point before at most 2 decimals. |
| | Up to 9999999999.99 | The text of the contract |
| Expiry date | `validity.badInput` is false, and the year has 4 digits and is 1900 or later | The text of the contract |
| Texts | As in the contract | The texts of the contract |

- To edit an amount: `value.toFixed(2)`, with a comma if the list uses a comma. Don't use `toLocaleString`, which in some languages writes digits that the form rejects.

**F4. The form**, in new `src/EntryForm.tsx`, for adding and editing:
- The six fields in the order of the table. Quantity, cost and price are text inputs with `inputMode`, **not `type="number"`**, which hides what was typed when it is wrong. The date is `type="date"` with `max="9999-12-31"`, so that the year has 4 digits.
- An incomplete date has the value `""`. Read `validity.badInput` from the input when saving, before anything is sent.
- A change in the serial number also removes the error of the quantity, only if it is the one about the serial number.
- After `unknown` when adding without a serial number: show the warning, move the focus to it (`tabIndex={-1}`), and load the entries and the total again, without announcing it. After any other general error, the focus stays.
- Remember the serial numbers whose result was `unknown`, as `ProductForm` does with the SKUs.
- `onCancel(isListOld)`: true after a 409, a missing product or entry, `unknown`, or a rejection without a known field. Not after a 400 with field errors.

**F5. `EditEntry.tsx` and `DeleteEntry.tsx`**, on top of the shared panels. The confirmation shows the six values in a `dl`, with the formats of the list. The title is described by the values and the rule, so a screen reader reads them together.

**F6. The lists**, in `PagedList.tsx`, `usePagedList.ts` and `Entries.tsx`:
- `reload(pageOf?, isQuiet?)`. A quiet request doesn't announce "Loading…". Without the second value it is quiet when there is a `pageOf`, as now. "Try again" is never quiet. This replaces `isRetry`.
- `Entries` receives a `ref` and `onOpen`. With `onOpen`, the table has a seventh column with "Edit" and "Delete", whose title "Actions" is only for screen readers. The row with the id of `pageOf` has the class `new`. **Don't scroll to it**: with 20 entries, that would hide the message next to "Add entry" (AC38).

**F7. The screen**, in `Products.tsx`, new `Total.tsx` and `styles.css`:
- Three new kinds of form: `addEntry`, `editEntry` and `deleteEntry`, with the product, and the entry in the last two. All of them hide every button that opens a form, as now.
- "Add entry" is below "Edit" and "Delete" of the product and above the entries. The ids are `addEntry-<product id>`, `editEntry-<entry id>` and `deleteEntry-<entry id>`.
- `ProductTable` gives `Products` a `ref` with the open product and `refresh(productId, entryId?, isQuiet?)`. It creates a new `Total` for that product and, if it is the open one, loads its entries again. If there is no table, because the list is loading or failed, `Products` calls `list.reload(undefined, isQuiet)`, **without `pageOf`**, so the list stays on its page.
- **After saving or deleting**, in one `flushSync`: close the form, set the message, and refresh quietly, with the id of the entry only after saving. The message goes next to "Add entry" if that product is open, or above the list if not. Then focus "Add entry" of that product, or "Add product", and scroll the message into view with `block: 'nearest'`.
- **"Cancel"**, in one `flushSync`: close the form and, if `isListOld`, refresh, this time announcing it. Then focus the button that was used, or "Add entry" of that product, or "Add product".
- `Total` shows "Loading…", which isn't announced, then the total or its error. The error is announced. "Try again" moves the focus to the name of the product. The text needs `white-space: normal`, because the cell doesn't wrap.
- `.scrolls` needs `position: relative`. Without it, the hidden title "Actions" makes the whole page scroll sideways.

**F8. Exact texts:**

| Situation | Text |
|---|---|
| Button, with its name | Add entry, with the name Add entry to “Drill” |
| Buttons of an entry | Edit and Delete, with the names Edit entry: quantity 5, cost 1.00, price 2.00, expiry date 12/31/2026, serial number SN-1, location Shelf A. Without the empty values |
| Titles | Add entry to “Drill” / Edit entry of “Drill” / Delete this entry of “Drill”? |
| Fields | Quantity (required), Cost per unit (required), Price per unit (required), Expiry date (optional), Serial number (optional), Location (optional) |
| Edit: waiting, error, missing | Loading entry… / The entry could not be loaded. / This entry no longer exists. / This product no longer exists. |
| Waiting | Saving… / Deleting… |
| Added, saved, deleted | The entry was added to “Drill”. / The entry of “Drill” was saved. / The entry of “Drill” was deleted. |
| Missing when deleting | This entry of “Drill” no longer exists. / “Drill” no longer exists. |
| Missing when saving | This entry no longer exists, so the values can't be saved. / This product no longer exists, so the values can't be saved. |
| `unknown`, adding without a serial number | The entry may or may not have been added. Saving again can add it twice. Check the entries of the product first. |
| `unknown`, adding with one | The entry may or may not have been added. You can save again: with the same serial number, it won't be added twice. |
| 409 after it, same serial number | This product already has an entry with this serial number. Your earlier attempt may have saved it. |
| `unknown`, editing | The changes may or may not have been saved. You can save them again. |
| `unknown`, deleting | The entry may or may not have been deleted. You can try again. |
| `rejected` without a known field | The entry was not saved. Check the values and try again. / The changes were not saved. Check the values and try again. / The entry was not deleted. |
| Rule of the confirmation | This can't be undone. |
| Total | Loading… / The total could not be loaded. / This product no longer exists. |

**F9. Tests**: new `entryRules.test.ts`, `EntryForm.test.tsx`, `EditEntry.test.tsx`, `DeleteEntry.test.tsx` and `Entries.flow.test.tsx`, which has the flows on the whole page, because `App.test.tsx` already has 1,260 lines. Add cases to `api.test.ts` and `format.test.ts`. jsdom doesn't know incomplete dates: use `Object.defineProperty(input, 'validity', { value: { badInput: true } })`.

**Two existing tests in `App.test.tsx` must change.** No other existing assertion may:

| Test | Change | Why |
|---|---|---|
| "shows the description and the entries below the product" | The table has a seventh column: "Actions", with "Edit" and "Delete" in each row | AC5 and AC9 |
| "shows "Edit" only in an open product, between its description and entries" | After "Delete" comes "Add entry", and then the entries | AC1 |

**F10. `frontend/README.md`**: new section "Manage the entries of a product": the steps, how amounts are typed, the limits, and the messages above with what to do. In "Inventory list", the new buttons and the error of the total.

## Order of the work

Backend and frontend don't share files and can run at the same time. In each one, follow the order of the numbers. The frontend tests use simulated answers.

## Test strategy

| AC | Backend test | Frontend test | By hand, in Chromium |
|---|---|---|---|
| AC1 | - | Opens empty above the list, with and without entries; title | Look |
| AC2, AC3 | Saved only in its product; only required values; zeros | One `POST` with the right body; closes; message; "-" | Reload the browser |
| AC4 | Exact 201, no `Location` | - | - |
| AC5 | - | Values of the answer, not of the list; waiting, error, "Try again", both 404 | Change with SQL, then "Edit" |
| AC6, AC8 | Six values replaced, others the same; missing optional fields become null; missing required ones 400 | One `PUT`; emptied fields send null; saving without changes | - |
| AC7 | 20 changes at once, each with its own values: never mixed | - | - |
| AC9 | - | No request; title, six values, rule | Look |
| AC10 | 204, empty body, others the same; quantity 5 and 0 | One `DELETE`; closes; message | - |
| AC11 | The second deletion: 404 | "Entry not found": closes, message | Two tabs |
| AC12 | The product can be deleted after its last entry | "This product has no entries.", total 0 | Yes |
| AC13 | Total after adding, changing and deleting | New total in the row; the product stays open; no request for the list of products | - |
| AC14 | `pageOf`: three groups of dates, page sizes, missing id, entry of another product, wrong values | Page of the answer and highlight; after deleting, same page or the new last one, no highlight | 45 entries |
| AC15 | - | Total fails, entries fail, both: message stays, no old total, each "Try again". A late older total is ignored | Yes |
| AC16, AC17 | Unit tests of every rule and limit. Every wrong field at once, exact keys and texts, both environments, nothing saved | Every error at once, no request, values stay. Errors of the API in each field | - |
| AC18, AC19 | 2 decimals, `12.500`, maximums and one more | Every row of the table in the spec, in `en-US` and `es-AR`; maximums | Both separators |
| AC20 | - | `en-US` and `es-AR`, up to the maximum; saving sends the same amounts | es-AR |
| AC21 | - | `badInput`, year 27, years with 5 digits | Partial date, 30 February, one part removed |
| AC22 | 400 `quantity`, also with other errors; a blank serial number doesn't count | Error; changing either field removes it, but not another error | - |
| AC23 | Other case, quantity 0, another product, its own, only its case; `POST` and `PUT` | 409 in the field | - |
| AC24 | Every value in the contract: exact 400. Null and missing: keys. OpenAPI: the numbers aren't strings | - | - |
| AC25 | The four requests: missing product, missing entry, entry of another product, ids 0, -1, above 32 bits and text. 400 before 404 | 404 with "Not Found" or HTML: never "no longer exists" | - |
| AC26 | - | Both 404 when saving; product missing when deleting | Delete with SQL |
| AC27 | A cancelled request still saves, and logs no exception | 500, no connection, wrong body, 5 seconds: warning, focus, entries and total requested, status keeps the warning. Closed product: no request for its entries | Stop the API, press Enter again |
| AC28 | - | Text; the 409 with the added text, only for the same serial number | - |
| AC29 | The same cancelled request for `PUT` and `DELETE` | Text; trying again works | Stop the API |
| AC30 | - | 400 without keys, 409 without a known key | - |
| AC31 | - | No request; product, both pages stay. After each error of the list, entries and total load | - |
| AC32 | - | With each of the six forms, no button opens another. Change page and open another product: form, values and ids of the request stay | - |
| AC33 | - | Product closed, on another page, another one open, and list still loading: message above, list stays | Yes |
| AC34 | - | Double click and Enter twice: one request; "Cancel" does nothing | Slowed answer |
| AC35 | See below | - | - |
| AC36 | Database without tables, both environments, four requests. No constraint name in the 409 and the 404 | - | - |
| AC37 | - | Every focus in the spec, with and without the button on the page | Keyboard only |
| AC38 | - | Where the message is | The last product of a page, window of 600 px high |
| AC39 | - | Names, labels, descriptions, and the sequence of status messages | Accessibility tree |
| AC40 | - | - | 375 px: form, confirmation with a long name, table **with its buttons**, and error of the total |
| AC41 | The commands of both READMEs, also run by CI | Same | - |

**AC35**, in the integration tests: 20 rounds of each of its four cases, with the answers of the spec. Also one deletion of the product held in a transaction while an entry is added: 404 if it commits, and 201 if it rolls back.

Edge cases with a frontend test: a text that looks like HTML, and a product name that is one long word.

## Risks

- **An error of the total or the entries replaces the message in the status of screen readers.** The message stays on the screen. "Loading…" never replaces it. In AC27 the focus also moves to the warning, so it is read anyway. The list of products works the same way today.
- **An incomplete date that the user deletes keeps its error until the next "Save".** Chromium doesn't tell the page that the field is empty now. The text says that it can be left empty, and saving works.
- **An amount with more than 28 digits in the JSON is rounded by .NET before the rules see it.** `1.` followed by 33 zeros and a 1 is saved as 1. Only another program could send it; the form can't. The plan accepts it, because avoiding it needs our own reader of numbers.
- **Two equal batches have equal names for their buttons.** Nothing that the user knows tells them apart, except their row.
- **A product that someone else deleted stays in the list,** with "This product no longer exists.", until the list loads again. The spec asks only for the entries and the total.
- **The changes to the components of products** could break them. That is why F2 comes before the new forms and their tests must pass first.
- **No clear answer:** the first request can finish after the entries load again. The spec accepts it.
- **Exchanging two serial numbers at the same instant** can give 500, as in CVRA-18.
- **Deploy order (CVRA-25):** update the API before the web app. With an old API, "Add entry" says that the entry was not saved, which is true.
- **Not possible in the cloud:** Windows, Visual Studio, Firefox, Safari and a real screen reader. The human does the checks at the end of the spec.

**Verified by running** on 2026-12-28, with a prototype of all of this in a throwaway copy, PostgreSQL 18, .NET 10 and Chromium:

| Checked | Result |
|---|---|
| `"5"`, 2.5, 1.0 and 3000000000; cost `"5"` and `1e30`; six wrong dates | 400 without `errors` |
| Missing and null numbers; six wrong fields; quantity 2 with a serial number and two other errors | 400 with every key |
| Strict numbers on the type, on each property, and in the whole API | All reject `"5"`. Only the last one corrects the OpenAPI document |
| 1,000 amounts, from 0.00 to 9,999,999,999.99, written as JavaScript numbers, saved and read | All exact |
| 150,000 amounts in JavaScript in each of `es-AR` and `en-US`: read, put in the field, read back and written as JSON | All exact |
| The two 404, for the four requests; 400 before 404; ids that aren't numbers | As in the contract |
| 200 rounds of each case of AC35 | Never 500. Add and delete product: 201 and 409 in 19, 404 and 204 in 181. Serial number: always one saved and one 409. Change and deletion: 200 in 64, 404 in 136. Two deletions: always 204 and 404 |
| `pageOf` with 10,000 entries | Right page, in 10 to 19 ms |
| Log of a repeated serial number and of a missing product | Two `fail:` entries when adding, one when changing |
| Dates in Chromium | Partial, 02/30, and one part removed: `badInput`. Year 27: `0027-12-31`. Deleting a partial date sends no event |
| Flows in Chromium, with `StrictMode` | Total, page, highlight, focus and status messages as designed for adding, changing and deleting, the last entry, an unknown result, a total or entries that fail, a closed product, another page, a list that is loading, and a product deleted meanwhile |
| Enter again on the warning of AC27 | Nothing is sent |
| Message for the last product of a page, 600 px high | Visible |
| 375 px | No sideways scrolling, after the two styles in F7 |
| Existing tests with the prototype | All the backend tests pass. In the frontend, only the two in F9 fail |

**Only by reading or reasoning:** the 409 with the added text (AC28), the change held in a transaction, the cancelled requests for entries, the deletion that empties the last page (an existing test covers it for products), and other browsers.
