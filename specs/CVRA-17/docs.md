# CVRA-17: documentation

Draft for publishing to Confluence after the merge.

## Behavior

Products can now be added from the screen. "Add product", above the list, opens a form with SKU, name and description. Editing, deleting and adding stock come with CVRA-18 to CVRA-20.

- The form opens above the list, which stays visible and usable. It also opens while the list is loading, is empty or has failed.
- After saving, the form closes and a message confirms it: “Drill” was added. The list loads again, goes to the page where the new product is, highlights its row and scrolls to it. The product has total 0.
- The message stays until "Add product" is pressed again. The highlight goes away when the list changes page.
- "Cancel" closes the form without asking, and what was typed is lost.
- While saving, the button says "Saving…", and the fields and buttons can't be used. A double click or a second Enter sends only one request.
- After any error, the form keeps what was typed and can be used again. Changing a field removes its error.

| Field | Required | Maximum | Not allowed |
|---|---|---|---|
| SKU | Yes | 50 characters | Line breaks and other control characters |
| Name | Yes | 200 characters | Line breaks and other control characters |
| Description | No | 1,000 characters | Control characters, except tabs and line breaks |

- White space at both ends is removed and doesn't count. Spaces inside a value, and the case of the letters, are kept. Most emoji count as 2 characters.
- Text is never cut: if it is too long, the field shows an error.
- Two products can't have the same SKU, ignoring case: `ABC-1` is the same as `abc-1`. They can have the same name.
- The form and the API check the same rules. The form shows every wrong field at once, without sending a request.

| Situation | Message |
|---|---|
| Empty SKU or name | Enter a SKU. / Enter a name. |
| The SKU exists | A product with this SKU already exists. |
| The SKU exists, after a save of it without a clear answer | A product with this SKU already exists. Your earlier attempt may have saved it. |
| No clear answer: no connection, nothing in 5 seconds, a server error or an invalid answer | The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice. |
| The API rejects the request without naming a field | The product was not saved. Check the values and try again. |

After a save without a clear answer, "Cancel" also loads the list again, so that it shows the product if it was saved. If the product is saved but the list fails to load, the confirmation stays and only the list shows an error.

With a keyboard, the form starts in SKU. Enter saves from SKU and name, and adds a line in the description. The cursor goes to the first wrong field after an error in a field, and to "Add product" after saving or canceling.

## Technical details

| Path | What it is |
|---|---|
| `backend/src/Convra.Api/InventoryEndpoints.cs` | The new `POST /products`, and `pageOf` in `GET /products` |
| `backend/src/Convra.Api/ProductRequest.cs` | The fields of a product, with their rules and error texts |
| `backend/src/Convra.Api/TextInput.cs` | Trims text, and rejects control characters |
| `backend/src/Convra.Api/Program.cs` | Changes the keys of `errors` to JSON names |
| `backend/src/Convra.Api/Paging.cs` | Adds `page` to the answer |
| `frontend/src/ProductForm.tsx` | The form, its messages and its keyboard position |
| `frontend/src/productRules.ts` | The same rules and texts as `ProductRequest.cs` |
| `frontend/src/api.ts` | `createProduct`, and `pageOf` in `getPage` |
| `frontend/src/usePagedList.ts`, `PagedList.tsx` | `reload`, which repeats the page or goes to the page of a product |
| `frontend/src/Products.tsx`, `App.tsx` | The button, the confirmation and the highlighted row; the single status message |

There are no new packages, no migration and nothing new in `deploy/`.

### `POST /products`

The content type is `application/json`:

```json
{"sku":"AB-1","name":"Drill","description":null}
```

The answer is 201 with the saved product, with the same fields as in the list. It has no `Location` header, because one product has no address yet:

```json
{"id":46,"sku":"AB-1","name":"Drill","description":null,"totalQuantity":0}
```

A missing field, null and blank text are all empty. An empty description is saved as null. Unknown fields are ignored.

| Status | When | Keys of `errors` |
|---|---|---|
| 400 | One or more fields break a rule | One for each wrong field: `sku`, `name`, `description` |
| 400 | The request can't be read: malformed JSON, no body, or a number as the SKU | No `errors` |
| 409 | The SKU exists, ignoring case | `sku` |
| 415 | Another content type | No `errors` |
| 500 | Anything else. The reason is only in the API log | No `errors` |

- **Duplicates:** only the database decides, through `ux_products_sku`. The API doesn't check first, so two saves at the same time give one product and one 409. Each duplicate leaves two `fail:` entries in the log, which is expected.
- **Saving isn't canceled:** if the browser stops waiting, the save continues. This is why the form says that the product may have been saved.

### Changes to the lists

- `GET /products` accepts `pageOf`, the id of a product. The answer is the page that has it, and `page` is ignored. If the product doesn't exist, `page` is used. 0 or a negative number gives 400 with the key `pageOf`; text or a number above 2,147,483,647 gives 400 without `errors`.
- Both lists now also return `page`, the page of the answer: `{"items":[...],"totalCount":46,"page":2}`.

### Rules for later stories

| Story | Rule |
|---|---|
| All that validate a JSON body | The keys of `errors` are the JSON names that the client sent (`sku`, not `Sku`), in every 400 and 409. `Program.cs` does it for all endpoints. For a 409, build an `HttpValidationProblemDetails` with `nameof`, as `AddProductAsync` does. Don't use `[JsonPropertyName]`: this rule doesn't support it |
| All that save | Don't pass the request's cancellation token to `SaveChangesAsync`. Catch only the constraint that you expect, by its name, and let everything else give the general 500 |
| All that add a form | Follow `ProductForm`: a `useRef` flag against double clicks, `readOnly` and `aria-disabled` instead of `disabled`, and the cursor on the first wrong field. Release the flag only if the form stays open |
| All that announce messages | Return from the effect the function that `announce` gives. It clears the message only if another one hasn't replaced it |
| All that change a rule or a text of a product | Change it in `ProductRequest.cs` and in `productRules.ts`. A test on each side fixes the texts |
| CVRA-18 | Use the same rules, maximums and 409. Decide what happens with products that already exceed the maximums, which only SQL can add. After saving, `reload(id)` goes to the product's new place, but it also highlights the row |
| CVRA-19 | After deleting, call `reload()` without an id. If the last page is now empty, the list goes to the new last page |
| CVRA-20 | Use `TextInput` for the texts of an entry, and set its maximums. A value of the wrong type gives 400 without a key, so the form must check the numbers and dates before sending them |
| CVRA-20 | Don't copy the message that saving again is safe. An entry without a serial number has nothing unique, so saving it again can add it twice |
| CVRA-25 | There is no new migration. Update the API before the web app: the new web app needs `POST /products`, and `page` in the answer to `pageOf` |

The rule about ICU support in the cloud (CVRA-25 and CVRA-26, from CVRA-16) doesn't change. `pageOf` uses the same order by name.

## User guide

For the Confluence "User guide" page.

**Add a product**

1. Press "Add product", above the list.
2. Write the SKU, which is your own code for the product, and the name. The description is optional.
3. Press "Save". The list goes to the new product and highlights it. Its total is 0.

To leave without saving, press "Cancel". What you typed is lost. To add another product with the keyboard, press Enter after saving: the cursor is already on "Add product".

| You see | What to do |
|---|---|
| An error below a field | Correct that field and save again. The rest of what you typed is still there |
| A product with this SKU already exists. | Look for the product in the list, or use another SKU. Capital and small letters are the same: `ABC-1` is `abc-1` |
| The product may or may not have been saved. | Press "Save" again: the product can't be added twice. Or press "Cancel" and look for it in the list. If it continues, tell the person who runs Convra |
| Your earlier attempt may have saved it. | Press "Cancel" and look for the product in the list |
| The product was not saved. Check the values and try again. | Check what you typed and save again. If it continues, tell the person who runs Convra |
| “Drill” was added, but the products could not be loaded | The product is saved. Press "Try again" in the list |

A product can't be changed or deleted from the screen yet, so check the SKU and the name before you save.

For developers, the messages are explained in [frontend/README.md](../../frontend/README.md#add-a-product), and the endpoint in [backend/README.md](../../backend/README.md#add-a-product).

## Known limits

- **Not tested:** Windows; Visual Studio, including whether it pauses on the exception of a duplicate SKU; a real screen reader; and browsers other than Chromium. The human does the Windows checks at the end of the [spec](spec.md) before merging.
- In Chromium, a line break pasted into the SKU or the name becomes a space, without an error. The user sees it before saving.
- The form adds one product at a time and has no address of its own. The browser's Back button leaves the app, and what was typed is lost.
- Loading the list again closes the open product, and the user leaves the page that they were on.
- In a low window, the page scrolls to the new row, and the confirmation can be left out of view.
- If the data changes just after saving, the new product can appear without the highlight, or not appear if it was deleted.
- Only the API and the form apply the maximums and reject control characters. SQL can still save such texts, and the list shows them.
- With `pageOf`, the API reads the ids of all the products. In the plan's test with 100,000 products it took about 0.5 seconds, against 0.15 for a normal page. It happens only after saving.

## Test counts

Backend: 140 tests (17 unit and 123 integration). Frontend: 137 tests. All 24 acceptance criteria in the spec passed on Linux; see the [test report](test-report.md).

## Publishing map

All 16 pages of the Confluence space "Convra" were read on 2026-12-27. Publish only after the merge, and link CVRA-17 and PR #11. In Confluence, link to the READMEs on develop in GitHub.

Reading a page as Markdown can leave out its dates. Edit these as HTML, and keep the dates: CVRA-14, CVRA-16 and the Release notes.

| Page | ID | Action |
|---|---|---|
| CVRA-17: Add a product | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md`, with the Windows result |
| User guide | 131092 | Update. Outdated: "Products can't be added from the screen yet". Change it to: press "Add product". Add "Add a product" after "See the entries of a product", and its messages to "Messages and problems", without the paragraph for developers. In the last paragraph, "Added with CVRA-16", add CVRA-17 and its page |
| Architecture | 65942 | Update; see below |
| CVRA-16: Inventory list | 1212418 | Update; see below |
| CVRA-11: .NET 10 API skeleton | 163893 | Update. Add a "Changed by CVRA-17" note. Outdated: "Empty until the first business rule"; '"No test is available" and 0% coverage are expected for `Convra.Api.UnitTests` for now', which is no longer true; and "Since CVRA-16, it lists the two inventory endpoints", which are now three |
| CVRA-14: Product and inventory data model | 360559 | Update. Outdated: "CVRA-16 shows the products and entries, and CVRA-17 to CVRA-20 will change them": CVRA-17 now adds products. In "Rules for later stories", the two rows for CVRA-17, CVRA-18 and CVRA-20 are done for CVRA-17. After "The database sets no maximum length for text", add that the API does for products since CVRA-17 |
| Repository guide | 557089 | Update. No text is outdated. In "Run and check the web app", add a row for "The product may or may not have been saved": check the API and the database, then save again. Add a row for the two `fail:` entries of a duplicate SKU: nothing to do. In the last line of that section, link the new page |
| Release notes | 229573 | Update: add CVRA-17 first under "Merged into develop, not yet released". No other entry is outdated |
| CVRA-12: React and Vite frontend | 753665 | No change: it already sends readers to CVRA-16, and the `/api` rule and the settings are the same |
| CVRA-13: Local PostgreSQL | 753699 | No change: the database and `/health` are the same |
| CVRA-15: CI pipeline | 1081392 | No change: the checks are the same, and its test counts are from that story |
| CVRA-10: Repository structure and standards | 196777 | No change: "It contains no application code" is about that story |
| Agent development workflow | 458753 | No change: the workflow is the same |
| Development | 163862 | No change: it sends readers to the Repository guide |
| Features | 196754 | No change to its text: it only gets the new child page |
| Operations | 458771 | No change: nothing is deployed yet |
| Convra (space home) | 65882 | No change: it has only the template text |

**Architecture (65942):**

| Section | Outdated text | Change |
|---|---|---|
| Repository layout | The list of stories ends with "CVRA-16 (PR #10) added the inventory list" | Add CVRA-17 with PR #11 |
| API | "It has two inventory endpoints, which only read data" | Add `POST /products`, with 400 and 409 |
| API | "answer with `items` and `totalCount`" | Add `page`, and `pageOf` for the products |
| API | "For the inventory endpoints, see CVRA-16: Inventory list" | Link the new page too |
| Database, rules | The two rows for CVRA-17, CVRA-18 and CVRA-20: "Turn the constraint names into messages…" and "Trim text, save empty optional text as null…" | Leave CVRA-18 and CVRA-20, and point to what CVRA-17 did |
| Web app | "It only shows data." | It also adds products. Link the new page |
| Rules for endpoints and screens | "CVRA-16 set these rules" | CVRA-16 and CVRA-17 |
| Rules for endpoints and screens | "In a JSON body, the keys of `errors` are the C# names (`Name`), not the JSON names (`name`). CVRA-17 decides how to handle it, and the others do the same" | Replace with the first rule of this document |
| Rules for endpoints and screens | "CVRA-17 to CVRA-20", in two rows | "CVRA-18 to CVRA-20" |
| Rules for endpoints and screens | "A new product appears in its alphabetical place, which can be on another page" | Remove: `pageOf` solves it. Add the other rules of this document |

**CVRA-16: Inventory list (1212418):** add a "Changed by CVRA-17" note at the top, with the link to the new page.

| Section | Outdated text | Change |
|---|---|---|
| Behavior | "It only shows data: adding, changing and deleting come with CVRA-17 to CVRA-20" | CVRA-17 added adding; the rest comes with CVRA-18 to CVRA-20 |
| Endpoints | "answer with `items` and `totalCount`" | Since CVRA-17, also `page`; `GET /products` also accepts `pageOf` |
| Rules for later stories | "In a JSON body, the keys of `errors` are the C# names (`Name`)…" | Since CVRA-17 they are the JSON names. Link the new page |
| Rules for later stories | "CVRA-17 to CVRA-20", in two rows, and "A new product appears in its alphabetical place…" | Mark them as done for CVRA-17 |

Its test counts, 81 and 62, are from that story and stay.
