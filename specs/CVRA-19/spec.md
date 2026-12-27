# CVRA-19: Delete a product

## User story
As a user, I want to delete a product so that my list only has what I track.

## Scope / Out of scope
In scope:
- A "Delete" button next to "Edit" in an open product, and a confirmation before deleting.
- A `DELETE /products/{id}` endpoint.
- The reason on the screen when a product can't be deleted.
- After deleting, a message, and the list without the product.
- The new endpoint in `backend/README.md` and the confirmation in `frontend/README.md`.

Out of scope:
- Restoring a product or soft delete, which the ticket excludes. A deleted product can't be recovered.
- Deleting entries (CVRA-20). Deleting a product never deletes its entries.
- Deleting several products at once.
- Changes to the tables. The rule that blocks the deletion is already in the database (CVRA-14), so no migration is expected. If the plan needs one, it must say so for approval.

**When a product can be deleted:** only when it has no entries, even if their quantity is 0. This was approved in CVRA-14 (question 5) and is stricter than the ticket's "with stock". Until CVRA-20 manages entries, the app can delete only products that never had entries, unless they were removed with SQL.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q3).

Jira criterion 1, deletion requires confirmation:
- **AC1** Given an open product, when its "Delete" button is pressed, then nothing is deleted or sent. A confirmation opens above the list, where the forms open, with "Delete" and "Cancel". It names the product, and says that deleting can't be undone and that only a product without entries can be deleted (Q1, Q3).
- **AC2** Given an open confirmation or form, when the user looks at the list, then "Add product", "Edit" and the list's "Delete" are hidden until it closes. Changing page or opening another product doesn't change the confirmation or the product that it deletes.
- **AC3** Given the confirmation, when its "Delete" is pressed, then only that product is deleted. Other products and all entries stay the same.

Jira criterion 2, a product with entries can't be deleted, and the reason is shown:
- **AC4** Given a product with at least one entry, when the deletion is confirmed, then nothing is deleted, and the confirmation says "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count." This is the same for a total of 5 and for a total of 0 with only used-up entries.
- **AC5** Given a product with entries, when its deletion is requested through the API, then the answer is 409 in the usual error format, with the key `entries` in `errors`. The product and its entries stay.

Jira criterion 3, a deleted product disappears from the list:
- **AC6** Given a product without entries, when the deletion is confirmed, then the confirmation closes, a message says that the product was deleted, with its name, and the list loads again without it. After reloading the browser, it is still gone.
- **AC7** Given a deleted product, when the list loads again, then it stays on the same page. If that page no longer exists, it shows the new last page. If there are no products left, it says "There are no products yet." No row is highlighted.
- **AC8** Given a product without entries, when its deletion is requested through the API, then the answer is 204 without a body.
- **AC9** Given a product that someone else already deleted, when the deletion is confirmed, then the confirmation closes, a message says that the product no longer exists, with its name, and the list loads again without it (Q2).
- **AC10** Given an id that doesn't exist, when its deletion is requested through the API, then the answer is 404 with the same title as when reading or editing. An id that isn't a valid number also gives 404. No other failure is shown on the screen as "no longer exists".

Jira criterion 4, cancelling changes nothing:
- **AC11** Given a confirmation that hasn't been used, when "Cancel" is pressed, then it closes, nothing is sent, and the product, its entries, the page and the open product stay as they were.

Errors:
- **AC12** Given a deletion that gets no answer in 5 seconds, loses the connection, or gets a 5xx or an answer that isn't expected, when that happens, then the confirmation says that the product may or may not have been deleted, and that it can be tried again. "Delete" sends the request again safely: AC4, AC6 or AC9 then applies.
- **AC13** Given any other 4xx answer, when it arrives, then the confirmation says that the product was not deleted.
- **AC14** Given a confirmation that shows an error (AC4, AC12 or AC13), when the user continues, then both buttons can be used. "Cancel" closes it and loads the list again, because the list can be out of date.
- **AC15** Given an unexpected error in the API, when its answer is inspected, then it contains no internal details such as SQL or constraint names. The reason is in the API log.

Requests at the same time:
- **AC16** Given a deletion that hasn't been answered, when "Delete" is pressed again, then only one request is sent. Until the answer, the button says "Deleting…" and "Cancel" can't be used.
- **AC17** Given two requests for the same product at the same time, when both are finished, then the deletion never gives 500, and:
  - Two deletions: one is 204 and the other 404.
  - A deletion and a change: the deletion is 204, and the change is 200 or 404.
  - A deletion and a new entry: either the product is deleted and the entry isn't added, or the deletion is 409 and both stay. An entry is never left without its product.

All criteria:
- **AC18** Given only a keyboard, when a product is deleted, then:
  - The list's "Delete" comes after "Edit" with Tab. Pressing it moves the keyboard position to the title of the confirmation, not to a button, so pressing Enter twice doesn't delete.
  - After an error, the keyboard position stays in the confirmation.
  - "Cancel" returns to the "Delete" button that was used, or to "Add product" if that button is no longer on the page. After AC6 or AC9, it goes to "Add product".
- **AC19** Given a screen reader, when a product is deleted, then the list's "Delete" and the confirmation say which product they are for. Waiting, errors and the final message are announced through the page's single status message. "Loading products…" doesn't replace the final message.
- **AC20** Given the finished code, when the documented test, build and check commands are run, then they pass, and the tests cover AC1 to AC19 where they can be automated. The tests of adding and editing still pass.

## Edge cases
- **The product changed after the list was loaded:** it is still deleted. The confirmation and the message use the name in the list, which can be the old one.
- **The list shows a total of 0, but someone has added an entry:** AC4 applies. After "Cancel", the list shows the new total.
- **No clear answer, and the first request did delete it:** trying again gives 404, so the message says that it no longer exists (AC9), which is true in both cases.
- **No clear answer, then "Cancel":** the first request can still finish after the list loads. Loading the page again shows the final result.
- **The product is deleted but the list fails to load:** the message that it was deleted stays, and the list shows its own error and "Try again".
- **Someone else has the product open or is editing it:** they see the existing messages that it no longer exists (CVRA-16, CVRA-18).
- **The same SKU again:** a new product can use it as soon as the old one is deleted. The new product has another id, so an old request can't delete it.
- **Reloading the browser with the confirmation open:** it closes and nothing is deleted.
- **A long name, or one that looks like HTML:** it is shown as written, and the confirmation fits a narrow window without scrolling sideways.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27.

1. **What does the confirmation look like?** Recommended: a small panel above the list, in the same place as the "Add product" and "Edit" forms.
   - Consequence: it works like the forms that the app already has, and it has room for the reason or an error. For a product low in the list, the page moves up, so the panel names the product.
   - Alternative: ask inside the open product, which is nearer, but changing page would remove the question and its answer. A dialog over the page is harder to miss, but it is a new kind of element to build and test. The browser's own question is the least work, but it can't show the reason or "Deleting…", and it looks different in each browser.
2. **What does the user see if someone else already deleted the product?** Recommended: the panel closes and a message says "“Name” no longer exists.", with the list up to date. The API answers 404.
   - Consequence: the user gets what they wanted without another step, and the message is true even if their own earlier attempt deleted it.
   - Alternative: say "was deleted", as in a normal deletion. It is simpler, but it hides that someone else did it. Keeping the panel open with an error, as "Edit" does, needs one more click for nothing.
3. **When is the user told that entries block the deletion?** Recommended: the panel always states the rule, and the reason appears after confirming.
   - Consequence: with entries, the user confirms and only then sees that it isn't possible. The answer is always current, because the database decides.
   - Alternative: check when the panel opens, and don't offer "Delete" if there are entries. It saves a click, but opening has to wait and can fail, and the check after confirming is still needed. Using the total in the list isn't enough: it can be old, and it is 0 for used-up entries.

**What the human checks before merging:** on the Windows PC, with the database and the API running, the migrations applied, and some products with and without entries:
1. Add a product, open it and press "Delete". Press "Cancel", and see that nothing changed. Press "Delete" again and confirm: see the message and the list without it. Reload the browser: it is still gone.
2. Try to delete a product with entries, and see the reason. Set the quantity of all its entries to 0 with SQL, and see the same reason.
3. Open the page in two tabs, with the same product without entries open in both. Delete it in the first. Delete it in the second, and see that it no longer exists.
4. Open the confirmation for a product without entries, stop the API and confirm. See the message that it may or may not have been deleted. Start the API and try again: the product is deleted.
