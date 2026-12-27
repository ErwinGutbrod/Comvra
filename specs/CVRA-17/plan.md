# CVRA-17: plan

## Approach

One new endpoint, one new parameter on `GET /products`, and a form above the list. **No new packages, no migration, nothing in `deploy/`, and no files outside `backend/`, `frontend/` and `specs/`.**

| Choice | Reason |
|---|---|
| The names in `errors` become JSON names in one place, for every answer: `CustomizeProblemDetails` | Endpoints add nothing for it, so CVRA-18 and CVRA-20 get it for free, for 400 and 409 |
| The request type trims each value when it is read, and the validation attributes see the trimmed value | Lengths are counted after trimming, and the rules stay as simple attributes |
| The database decides about duplicates: save, and turn the error of `ux_products_sku` into 409. No check before | It is correct when two people save at once, and with unusual letters |
| The list finds the page of the new product: `GET /products?pageOf=12` | See below |
| The form replaces the "Add product" button while it is open | One button with that name at a time, and focus returns to it naturally |
| While saving, the fields are `readOnly` and the buttons `aria-disabled`, not `disabled` | With `disabled`, Chromium loses the keyboard position (CVRA-16) |

**Where the page comes from.** The position depends on the order, the page size and the moment, so it belongs to the request for the list, not to the 201, whose body is only the product (AC6). With `pageOf`, the API reads the ids with the same sorted query that returns the list and finds the product in them. The order is therefore written once. It is one request, so "Try again" and the 5 seconds work as they do today. Rejected: a header in the 201 (it would need the page size), a second endpoint (one more request that can fail), and counting the products that go before (it writes the order twice).

## API contract and data changes

Fixed: backend and frontend are built in parallel from it.

### `POST /products`

Content type `application/json`:

```json
{"sku":"AB-1","name":"Drill","description":null}
```

| Field | Required | Rules, after trimming |
|---|---|---|
| `sku` | Yes | At most 50. No control characters or line breaks |
| `name` | Yes | At most 200. No control characters or line breaks |
| `description` | No | At most 1,000. Tabs and line breaks are allowed, other control characters aren't |

- **Trimming** removes Unicode white space (`White_Space`) at both ends, including the no-break space and U+0085. A missing field, null and blank text are the same: empty. An empty description is saved as null.
- **Length** counts UTF-16 units: `Length` in C#, `length` in JavaScript. Most emoji count as 2.
- **Control characters** are the Unicode category Cc, including NUL. U+2028 and U+2029 count as line breaks.
- Unknown fields, such as `id`, are ignored.

**201**: the saved product, with the fields of the list. `totalQuantity` is 0. There is no `Location` header, because one product has no address yet.

```json
{"id":46,"sku":"AB-1","name":"Drill","description":null,"totalQuantity":0}
```

**Errors**, in the existing problem details format:

| Status | When | `errors` |
|---|---|---|
| 400 | One or more fields break a rule | One key per wrong field: `sku`, `name`, `description` |
| 400 | Not JSON, no body, `null`, a number as the SKU, or half of an emoji (a lone surrogate) | Absent |
| 409 | The SKU exists, ignoring case | `sku` |
| 415 | Another content type | Absent |
| 500 | Anything else | Absent, and no details |

```json
{"type":"https://tools.ietf.org/html/rfc9110#section-15.5.10","title":"Conflict","status":409,"errors":{"sku":["A product with this SKU already exists."]},"traceId":"00-..."}
```

These are the texts of the errors. The form uses the same ones for its own checks, and shows the first text of each key that the API sends. It decides only by the status and the keys.

| Field | Empty | Too long | Characters |
|---|---|---|---|
| `sku` | Enter a SKU. | The SKU can have at most 50 characters. | The SKU has line breaks or other characters that can't be used. |
| `name` | Enter a name. | The name can have at most 200 characters. | The name has line breaks or other characters that can't be used. |
| `description` | - | The description can have at most 1,000 characters. | The description has characters that can't be used. |

### `GET /products`: new `pageOf`

| Parameter | Type | Default | Limits |
|---|---|---|---|
| `pageOf` | Product id | None | 1 to 2,147,483,647 |

- With `pageOf`, the answer is the page that has that product, and `page` is ignored. If the product doesn't exist, `page` is used as always. It isn't an error.
- 0 or a negative number gives 400 with the key `pageOf`. Text, an empty value or a number above the maximum gives 400 without `errors`.
- **Both lists** now also return `page`, the page of the answer: `{"items":[...],"totalCount":46,"page":2}`. It is the last field.

The web app calls `GET /api/products?page=1&pageSize=20&pageOf=46`, in this order, and leaves `pageOf` out otherwise.

### Data changes

None.

## Backend / deploy tasks

**B1. JSON names in `errors`**, in `Program.cs`: in `AddProblemDetails`, set `CustomizeProblemDetails`. When the problem is an `HttpValidationProblemDetails`, replace each key with `JsonNamingPolicy.CamelCase.ConvertName(key)`. Names of parameters such as `pageSize` don't change. Say in a comment that `[JsonPropertyName]` isn't supported by this rule.

**B2. Request and rules**, in new `ProductRequest.cs` and `TextInput.cs`:
- `ProductRequest` is a **`public`** record: validation skips internal types without a warning. Its three properties are `string?`, so that a missing or null field reaches the validation.
- Each property trims when it is set: `public string? Sku { get; init => field = TextInput.Clean(value); }`. `Clean` returns null for blank text and `value.Trim()` otherwise.
- Attributes: `[Required]` and `[StringLength]`, with the contract's texts, and a small one of our own for control characters, which can allow tabs and line breaks. It needs no code for lone surrogates: the JSON reader rejects them first.

**B3. `POST /products`**, in `InventoryEndpoints.cs`:
- Add the product and call `SaveChangesAsync()` **without the cancellation token**: a browser that stops waiting must not undo the save.
- Catch only `DbUpdateException` whose inner `PostgresException` has `ConstraintName` `ux_products_sku`, and return `TypedResults.Problem(new HttpValidationProblemDetails(...))` with status 409, title "Conflict" and the key `nameof(ProductRequest.Sku)`. Everything else goes on to the general 500.
- Return `TypedResults.Created((string?)null, product)`, and describe 400 and 409 in the OpenAPI document.

**B4. `pageOf`**, in `InventoryEndpoints.cs` and `Paging.cs`:
- Add `[Range(1, int.MaxValue)] int? pageOf = null`. If it has a value, read the ids with the existing sorted query (`products.Select(p => p.Id)`), find the index, and use `index / pageSize + 1` as the page. Then call `ReadPageAsync` as now.
- Add `int Page` as the last field of `PageResponse<T>`.

**B5. Tests**:
- New `ProductRequestTests.cs` in the unit test project, its first tests: trimming, limits, and characters.
- New `AddProductTests.cs` in the integration tests, with the cases of the test strategy.
- In `InventoryTests.cs`, update the four assertions with the exact fields of a list, and add the cases of `pageOf`.

**B6. `backend/README.md`**:
- The endpoint with its limits and errors, `pageOf`, and `page` in the answers.
- The rule for `errors`: its keys are the JSON names.
- A duplicate SKU leaves two `fail:` entries in the log. This is expected.
- Remove the paragraph that says that the unit test project has no tests.

## Frontend tasks

**F1. Requests**, in `src/api.ts`:
- `getPage` accepts an optional `pageOf`, and its `ready` answer has `page`. With `pageOf`, take it from the body and check that it is a whole number from 1; otherwise it is the page that was requested. The check for "an existing page without items" uses this page.
- New `createProduct(values)`, which never throws and has the same 5 seconds:

| Answer | Result |
|---|---|
| 201 with a valid product | `saved`, with the product |
| Any 4xx, even with an unreadable body | `rejected`, with the first text of each known key, and whether it was 409 |
| Anything else: 5xx, another 2xx, a wrong body, no connection, 5 seconds | `unknown` |

**F2. Reload the list**, in `usePagedList.ts` and `PagedList.tsx`:
- The request is now `{ page, pageOf? }`, and `goTo(page, pageOf?)` sets it. The hook returns `pageOf`, and as `page` the one of the answer when there is one. The rule "past the last page" also uses the page of the answer.
- `PagedList` accepts a `ref` with one function, `reload(pageOf?)`, made with `useImperativeHandle`: it repeats the current page, or looks for a product. "Try again" keeps `pageOf`.
- `children` also receives `pageOf`. The row to highlight is the one with that id, so no other state is needed, and going to another page removes the highlight.

**F3. One status message**, in `App.tsx`: `announce(text)` now returns a function that clears the message **only if it is still the current one**. Every caller returns it from its effect. While a request with `pageOf` loads, `PagedList` doesn't announce "Loading products…", which would cut off the confirmation. An error is still announced.

**F4. The form**, in new `src/ProductForm.tsx`, with its rules in new `src/productRules.ts`:
- Trim with `/^\p{White_Space}+|\p{White_Space}+$/gu`, **not** `trim()`: it differs from the API for U+0085 and U+FEFF. Find control characters with `\p{Cc}`, and lone surrogates with `\p{Surrogate}`, both with the `u` flag. A lone surrogate gives the "Characters" error of its field.
- Check all the fields and show every error at once. No `maxLength`, which would cut the text, and no `required`, which would show the browser's own messages: use `noValidate`.
- **One request:** a `useRef` flag, set before the request and cleared after the answer. State alone is too late for a double click.
- Labels: "SKU (required)", "Name (required)" and "Description (optional)", with `aria-invalid` and `aria-describedby` for the error. The first two are `input` and the last one a `textarea`, which gives the behavior of Enter without code.
- Focus: `autoFocus` on SKU. After field errors, on the first wrong field. If the focus is already there, a screen reader wouldn't read the new error, so announce its text in the status message. After a general error, it stays where it is.
- Changing a field clears only its error. The general error stays until the next "Save".
- Remember the SKUs whose result was `unknown`. A 409 for one of them, ignoring case, adds the text of AC18. If there is any, "Cancel" calls `reload()`.

| Situation | Text |
|---|---|
| Waiting, on the button and announced | Saving… |
| Saved | “Drill” was added. |
| `unknown` | The product may or may not have been saved. You can save again: a SKU can't be repeated, so it won't be added twice. |
| `rejected` without a known field | The product was not saved. Check the values and try again. |
| 409 after `unknown` with the same SKU | A product with this SKU already exists. Your earlier attempt may have saved it. |

**F5. The screen**, in `Products.tsx` and `styles.css`:
- "Add product" is above the list in every state of the list. When the form closes, the button appears with `autoFocus`; not on the first load.
- After saving: close the form, show the confirmation below the button, and call `reload(product.id)`. The confirmation stays until "Add product" is pressed again.
- The new row has a background and a bar at its left, so that it doesn't depend only on color. When it appears, `scrollIntoView({ block: 'nearest' })` makes it visible.
- Fields use the full width, up to a maximum, so that 375 px has no sideways scrolling.

**F6. Tests**: new `ProductForm.test.tsx` for the form, new `productRules.test.ts`, more cases in `api.test.ts`, and the whole flow in `App.test.tsx`. Existing changes: two `ready` answers in `api.test.ts` have `page`, and the empty list now has one button. jsdom has no `scrollIntoView`, so the tests define it.

**F7. `frontend/README.md`**: how to add a product, the messages above and what to do, and that the list goes to the new product.

## Test strategy

| AC | Backend test | Frontend test | By hand, in Chromium |
|---|---|---|---|
| AC1 | - | Opens empty, list still there | Look |
| AC2, AC6 | 201 with the exact body, and the row in the database | Closes, confirmation | - |
| AC3 | `pageOf`: 45 products and a new one on page 2, equal names, other page sizes, a missing product, and the 400 cases. The page is the same as in the normal list, also in a database with the C locale | Request with `pageOf`, page 2, highlighted row, scroll; highlight gone on another page | Real API and 45 products |
| AC4 | - | Empty list, then the table | Empty database |
| AC5 | Spaces, tabs, line breaks, no-break space, U+0085; inside and case kept; null description | The same trimming | - |
| AC7, AC9 | Three forms of the SKU, 409, key `sku`, one row | Error in the SKU field, values kept | - |
| AC8 | 20 requests at once: one 201, the others 409, one row | - | - |
| AC10, AC11 | See AC12 | All errors at once, no request; the maximums and one more, with emoji and spaces around | - |
| AC12, AC13 | Missing, null, blank, too long, NUL and other control characters: exact keys, no rows. 400 and 409, in both environments | A text of the API next to its field | - |
| AC14 | - | Double click and Enter twice before React updates: one request. "Saving…", `readOnly`, "Cancel" does nothing | Slowed answer |
| AC15, AC16 | - | Each kind of error, then save again | - |
| AC17 | A cancelled request still saves, and logs no exception | 5 seconds, no connection, 500, HTML, 201 with a wrong body | Stop the API and recover |
| AC18, AC19 | - | 409 with the extra text; not for another SKU; "Cancel" loads the list | - |
| AC20 | Malformed JSON, number, no body, 415: a problem without `errors` | 400 without `errors`, or with an unknown key | - |
| AC21 | Database without tables: exact fields, reason in the log. The 409 has no constraint name | - | - |
| AC22, AC23 | - | Focus in every case, labels, descriptions, and the sequence of status messages | Keyboard only, accessibility tree |
| AC24 | The commands of both READMEs, also run by CI | Same | - |

Edge cases with a frontend test: the list fails after saving, the product was deleted before the list loaded, and the form while the list loads or fails. With a backend test: the same name with another SKU, unusual letters, and HTML as text. By hand: 375 px.

## Risks

- **Not possible in the cloud:** Windows, Visual Studio and a real screen reader. The human does the checks at the end of the spec.
- **Visual Studio and duplicates.** The exception is caught in our code, so with the default settings Visual Studio shouldn't pause. It does if "break when thrown" is on for it. This wasn't tested. If it pauses, turn that off; the answer is correct either way.
- **A pasted line break in SKU or name** never reaches the app, because the browser changes it in any one-line field. In Chromium a space replaces it: `AB` + line break + `C` becomes `AB C`. The error for line breaks then appears only through the API. The user sees the changed text before saving.
- **In a low window, the page scrolls down to the new row,** and the confirmation can be left above the visible part. The keyboard position is still on "Add product", and the message is announced.
- **`pageOf` sorts all the products once more.** With 100,000 products it took about 0.5 s, against 0.15 s for a normal page. It runs only after saving.
- **The new product can move between the queries** if someone else changes data then. The page is shown without a highlight, and nothing fails.
- **The texts are written twice,** in C# and TypeScript. A test on each side fixes them.
- **CVRA-18 and CVRA-20:** reuse `TextInput`, the rule for `errors`, the maximums and the form's rules. CVRA-20's numbers sent as text would give 400 without a key, so its form must send correct types.

**Verified** on 2026-12-27 with a prototype in a throwaway copy, PostgreSQL 18, and .NET 10:

| Checked | Result |
|---|---|
| Keys without B1, and with it | `Sku`; then `sku` for 400 and 409. `pageOf` and `page` don't change |
| Missing, null, blank, too long, NUL, U+0085, U+2028 | 400 with a key for every wrong field, in one answer |
| Malformed JSON, number, no body, `null`, array, lone surrogate, invalid UTF-8; other content type | 400 without `errors`; 415. Same in Development and Production |
| White space in .NET `Trim`, PostgreSQL `\s` with `pg_c_utf8`, and JavaScript `White_Space` | The same 25 characters, comparing every UTF-16 unit except surrogates. Control characters are also the same in .NET and JavaScript |
| 25 and 26 emoji as SKU | 201 and 400 |
| 20 saves of one SKU at once | One 201 and nineteen 409 |
| Client gives up while the database is locked, and saves again | The first is saved, the second gets 409, and the cancellation logs no exception |
| Stopped database | 500 in 0.02 s, without details |
| Existing frontend tests with the prototype | Only the three changes in F6 were needed |
| Chromium, 45 products, keyboard: open, empty save, save with Enter twice and a double click | One POST, page 2, row highlighted and visible, focus as in AC22, status "Saving…" and then the confirmation |
| Chromium: duplicate, "Cancel", "Next", stopped API | Focus and messages as designed. The highlight goes away on the next page |

**Corrected during the implementation**, without changing the approved behavior of the screen:
- `pageOf` above the maximum: the contract asked for the key `pageOf`, but the parameter is an `int?`, so .NET rejects the number before the validation, like text. The web app only sends ids that the API gave it.
- A field error is also announced when the focus doesn't move. Without this, a duplicate SKU after pressing Enter in SKU could be silent for a screen reader (AC23).
