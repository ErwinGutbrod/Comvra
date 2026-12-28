# CVRA-20: Manage a product's stock entries

## User story
As a user, I want to add, edit and delete stock entries so that each batch, variant or unit of a product is tracked.

## Scope / Out of scope
In scope:
- In an open product, an "Add entry" button, and "Edit" and "Delete" buttons for each entry.
- A form for adding and editing an entry, and a confirmation before deleting one.
- The product's total up to date after each change, without closing the product.
- Endpoints under `/products/{productId}/entries` to add, read one, change and delete.
- The new endpoints in `backend/README.md`, and the form and confirmation in `frontend/README.md`.

Out of scope:
- Stock movement history, which the ticket excludes. A deleted entry can't be recovered, and nobody can see who changed what.
- Adding or removing a quantity ("take 3 out"). The user writes the new quantity.
- Moving an entry to another product, and changing several entries at once.
- Currencies, fractional quantities, and separate fields for variants. An entry is a batch (CVRA-14).
- Changes to the tables. The rules are already in the database (CVRA-14), so no migration is expected. If the plan needs one, it must say so for approval.

**The fields of an entry.** The rules that are new in this story depend on (Q3) and (Q5):

| Field | Required | Rule |
|---|---|---|
| Quantity | Yes | Whole number from 0 to 2,147,483,647. With a serial number, only 0 or 1 |
| Cost, price | Yes | Per unit, from 0 to 9,999,999,999.99, with at most 2 decimals. More decimals are rejected, not rounded |
| Expiry date | No | A real date from the year 1900 to 9999. Past dates are allowed (Q5) |
| Serial number | No | At most 100 characters, in one line. Unique within the product, ignoring case (Q5) |
| Location | No | At most 100 characters, in one line (Q5) |

Texts follow the rules of CVRA-17: white space at both ends is removed, blank is the same as empty, and control characters are rejected.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q5). "Form" means the form for adding or editing an entry.

Jira criterion 1, an entry can be added to a product:
- **AC1** Given an open product, with or without entries, when "Add entry" is pressed, then an empty form opens above the list, where the other forms open. Its title names the product (Q1).
- **AC2** Given a form with valid values, when it is saved, then the entry is added to that product only, and the form closes. A message says that it was added, with the name of the product. After reloading the browser, the entry is still there with the same values.
- **AC3** Given only a quantity, a cost and a price, when the form is saved, then the entry is added, and the other fields show "-". A cost, a price or a quantity of 0 is accepted.
- **AC4** Given an existing product, when an entry is added through the API, then the answer is 201 with the saved entry, with the same fields as in the list.

Jira criterion 2, an entry can be edited:
- **AC5** Given an entry in an open product, when its "Edit" is pressed, then the form opens with its current values, read again from the API. While reading, if it fails, or if the entry no longer exists, it behaves as "Edit" of a product does (CVRA-18).
- **AC6** Given an open form with changes, when it is saved, then all six values of that entry are replaced, and the form closes with a message. Other entries don't change. Emptying an optional field removes its value. Saving without changes is allowed.
- **AC7** Given two people editing the same entry, when both save, then the last save wins, without a warning. The values of the two are never mixed.
- **AC8** Given an existing entry, when it is read or changed through the API, then the answer is 200 with the entry. A field left out of a change is treated as empty: optional ones are removed, and required ones give 400.

Jira criterion 3, an entry can be deleted after confirmation:
- **AC9** Given an entry in an open product, when its "Delete" is pressed, then nothing is sent. A confirmation opens above the list, with "Delete" and "Cancel". It names the product, shows the six values of the entry, and says that deleting can't be undone (Q1).
- **AC10** Given the confirmation, when its "Delete" is pressed, then only that entry is deleted, whatever its quantity. The confirmation closes and a message says that the entry was deleted, with the name of the product. The API answers 204 without a body.
- **AC11** Given an entry that no longer exists, when its deletion is confirmed, then the confirmation closes and a message says that the entry no longer exists.
- **AC12** Given a product with one entry, when that entry is deleted, then the product says "This product has no entries." and its total is 0. The product can then be deleted (CVRA-19).

Jira criterion 4, the product total updates accordingly:
- **AC13** Given an open product, when one of its entries is added, changed or deleted, then without reloading the browser its row shows the new total, which is the sum of the quantities of all its entries on all pages. The product stays open, and the list of products stays on its page (Q2).
- **AC14** Given an entry that was added or changed, when its product is open, then the entries go to the page where that entry is now, in the usual order by expiry date, and its row is highlighted. After a deletion, they stay on the same page, or go to the new last page if that one no longer exists. No row is highlighted (Q2).
- **AC15** Given a change that was saved, when the entries or the total can't be loaded afterwards, then the message that it was saved stays. The screen says what could not be loaded, with "Try again", and doesn't show an old total as if it were current.

Jira criterion 5, negative values are rejected:
- **AC16** Given a negative quantity, cost or price, when the form is saved, then nothing is sent, and the field says that it can't be negative. The API rejects it too, with 400 and the key of the field.

Other values that are rejected:
- **AC17** Given a form with one or more wrong values, when it is saved, then nothing is sent, every wrong field shows its error at once, and what was typed is kept. The API checks the same rules, and answers 400 with one key in `errors` for each wrong field: `quantity`, `cost`, `price`, `expiryDate`, `serialNumber` or `location`.
- **AC18** Given a cost or a price, when it is typed, then it is read as follows, whatever the language of the browser (Q3):

  | Typed | Result |
  |---|---|
  | `12,50`, `12.50`, `12,5` or `12` | Accepted: 12 and a half, or 12 |
  | `1250,50` or `1250.50` | Accepted: one thousand two hundred fifty and a half |
  | `1.250` or `1,250` | Rejected: it could be a thousand or three decimals |
  | `1.250,50`, `1,250.50`, `1 250` | Rejected: thousands separators aren't used |
  | `12,`, `,50`, `1e3`, `$12`, `abc` | Rejected |

  The error says to write only digits, with a comma or a point before at most 2 decimals. Nothing is ever corrected or rounded without telling the user.
- **AC19** Given a quantity, when it isn't negative (AC16) but has anything other than digits, such as `1.000`, `1,000` or `2,5`, then it is rejected, and the error says to write a whole number without separators. A quantity, cost or price above its maximum is rejected with an error that gives the maximum.
- **AC20** Given an entry with amounts, when "Edit" opens it, then the fields use the decimal separator that the list uses, without thousands separators. Saving them unchanged saves exactly the same amounts.
- **AC21** Given an incomplete date or one that doesn't exist, when the form is saved, then the field shows an error. It is never saved as "no date".
- **AC22** Given a serial number and a quantity above 1, when the form is saved, then the quantity says that it can only be 0 or 1 with a serial number. Changing either field removes that error. The API answers 400 with the key `quantity`.
- **AC23** Given a serial number that another entry of the product has, ignoring case and also if that entry has quantity 0, when it is saved, then nothing is saved, and the field says that the product already has an entry with it. The API answers 409 with the key `serialNumber`. The same serial number in another product is accepted, and an entry can keep its own or change only its case.
- **AC24** Given a request with a value of the wrong type, such as text in place of a number (also `"5"`), a quantity of 2.5 or 3,000,000,000, or a date that isn't `YYYY-MM-DD`, when it is sent to the API, then the answer is 400 and nothing is saved. It can come without a key, as in CVRA-17. A missing or null quantity, cost or price gives 400 with its key, and is never saved as 0.

Missing products and entries:
- **AC25** Given a request to add, read, change or delete, when the product doesn't exist, then the answer is 404 with the existing title "Product not found". When the product exists but the entry doesn't, or the entry belongs to another product, it is 404 with the title "Entry not found", and nothing changes. An id that isn't a valid number also gives 404. Values are checked first, so wrong values give 400 even then.
- **AC26** Given an open form, when it is saved and the entry or the product no longer exists, then the form stays open with what was typed. It says which of the two no longer exists, and that the values can't be saved. If the product no longer exists when a deletion is confirmed, the confirmation closes and a message says so. No other failure is shown as "no longer exists".

No clear answer (nothing in 5 seconds, no connection, a 5xx or an answer that isn't expected):
- **AC27** Given an entry without a serial number, when adding it gets no clear answer, then the form stays open with what was typed. It says that the entry may or may not have been added, that saving again can add it twice, and to check the entries of the product first. If the product is open, its entries and total load again by themselves. The keyboard position moves to this warning, so pressing Enter again doesn't save (Q4).
- **AC28** Given an entry with a serial number, when adding it gets no clear answer, then the form says that it may or may not have been added, and that saving again with the same serial number won't add it twice. If the next save gives 409 for that serial number, the error adds that the earlier attempt may have saved it.
- **AC29** Given a change or a deletion that gets no clear answer, when that happens, then the form or the confirmation stays open and says that it may or may not have been done, and that it can be tried again. That is safe: the change gives the same values, and a deletion that was already done gives AC11.
- **AC30** Given any other 4xx answer without a known field, when it arrives, then the form or the confirmation says that nothing was saved or deleted, and it can be used again.

Cancelling, and other buttons:
- **AC31** Given an open form or confirmation, when "Cancel" is pressed, then it closes without asking, nothing is sent, and the open product, the page of its entries and the page of products stay as they were. After an error that shows that the lists can be out of date (AC23, and AC26 to AC30), the entries and the total also load again.
- **AC32** Given any open form or confirmation, of a product or an entry, when the user looks at the list, then every button that opens another one is hidden until it closes. Changing page, or opening or closing a product, doesn't change the form, what was typed, or the entry and product that it is for.
- **AC33** Given a product that was closed, or isn't on the page any more, when its form or confirmation finishes, then the list stays as the user left it. The message is shown above the list.

Requests at the same time:
- **AC34** Given a save or a deletion that hasn't been answered, when its button or Enter is pressed again, then only one request is sent. Until the answer, the button says "Saving…" or "Deleting…", and the fields and "Cancel" can't be used.
- **AC35** Given two requests at the same time, when both are finished, then none of these gives 500:
  - Adding an entry and deleting its product: either the entry is added and the deletion is 409, or the product is deleted and adding is 404. An entry is never left without its product.
  - Adding or changing two entries of a product to the same serial number: one is saved and the other is 409.
  - Changing and deleting the same entry: the deletion is 204, and the change is 200 or 404.
  - Two deletions of the same entry: one is 204 and the other 404.
- **AC36** Given an unexpected error in the API, when its answer is inspected, then it contains no internal details such as SQL or constraint names. The reason is in the API log.

All criteria:
- **AC37** Given only a keyboard, when entries are managed, then:
  - "Add entry" moves the position to the first field, and "Edit" to the title and then to the first field when the entry is loaded. "Delete" moves it to the title of the confirmation, not to a button.
  - After errors in fields, it goes to the first wrong field. After other errors, it stays in the form or the confirmation.
  - After saving or deleting, it goes to "Add entry" of that product, so Enter opens the form for the next entry. "Cancel" returns to the button that was used. If that button isn't on the page, it goes to "Add entry", or else to "Add product".
- **AC38** Given a message after saving or deleting, when it appears, then it can be seen without scrolling: next to "Add entry" if the product is open, or else above the list.
- **AC39** Given a screen reader, when entries are managed, then every field has a label and its error is read with it. "Add entry" says for which product it is, and each "Edit" and "Delete" says for which entry. Waiting, errors and final messages are announced through the page's single status message, and "Loading…" texts don't replace the final message or the warning in AC27.
- **AC40** Given a narrow window, when the form, the confirmation or the entries are shown, then the page doesn't scroll sideways. The table of entries can scroll inside its own area, as it does now.
- **AC41** Given the finished code, when the documented test, build and check commands are run, then they pass, and the tests cover AC1 to AC40 where they can be automated. The tests of products still pass.

## Edge cases
- **Used-up batches:** an entry with quantity 0 stays in the list, keeps its serial number and blocks the deletion of its product. If the unit comes back, the user edits that entry.
- **Two equal batches without a serial number:** both are accepted. They can be two real deliveries.
- **The entry changed after the list was loaded:** "Delete" still deletes it. The confirmation shows the values of the list, which can be old.
- **Changing the expiry date** can move the entry to another page. AC14 applies.
- **Someone else changes other entries:** the total includes them after the next change or load, so it can differ from what the user expects.
- **The price is lower than the cost, or the date is in the past:** accepted without a warning.
- **`12.500` in a JSON number** is accepted as 12.5, because the value has only one decimal. In the form, `12.500` is rejected, because a person could mean twelve thousand five hundred.
- **An entry added with SQL that breaks these rules,** such as a location that is too long: "Edit" shows it complete, and it can be saved only when every field meets the rules, as in CVRA-18.
- **No clear answer, and the first request finishes late:** the entries that load again in AC27 can still be without it. Loading the page again shows the final result.
- **No clear answer because the API stopped:** the entries also show their error, with "Try again". The warning stays in the form.
- **Two people exchange the serial numbers of two entries at the same instant:** one can get a 500 and nothing of theirs is saved, the same known limit as the SKUs in CVRA-18.
- **Reloading the browser with a form open:** it closes, and what was typed is lost.
- **A text that looks like HTML:** it is shown as written.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27.

1. **Where do the entry form and the confirmation open?** Recommended: above the list, in the same place as those of a product.
   - Consequence: there is one place for every form, and changing page doesn't lose what was typed. For a product low in the list, the page moves up to the form and back down after saving, so the title names the product.
   - Alternative: inside the open product, above its entries. It is nearer and the other entries stay in view, but changing page or opening another product would remove the form and what was typed, unless those buttons are blocked while it is open.
2. **What happens to the open product after saving or deleting?** Recommended: it stays open with its new total. The entries go to the saved entry and highlight it, and Enter on "Add entry" starts the next one.
   - Consequence: adding several entries is quick. Today, loading the products again closes the open product, so this needs a new way to update the total. Finding the page of an entry also needs a small addition to the API, like the one for products.
   - Alternative: load the products again as after editing a product, which is less work. The product closes, and the user must open it again after every entry. Another option is a form that stays open for the next entry, which is quicker for many entries but needs one more button and makes it less clear that the entry was saved.
3. **How are cost and price typed?** Recommended: a comma or a point both mean decimals, in any browser, and thousands separators are never accepted.
   - Consequence: `12,50` and `12.50` are the same. `1.250` is rejected with an explanation, so one thousand two hundred fifty is typed `1250`. The list still shows it as `1.250,00` in a browser in Spanish, so an amount copied from the list can be rejected.
   - Alternative: follow the language of the browser and accept its thousands separators. Amounts copied from the list would work, but `1.250` would be 1250 in one browser and an error or 1.25 in another. A browser in English on a PC in Argentina could then save a wrong price without a warning.
4. **What does the user see when adding an entry gets no clear answer?** Recommended: a warning that saving again can add it twice, with the form still open and the entries loaded again to check. With a serial number, the message says that saving again is safe.
   - Consequence: the user decides, and nothing typed is lost. A double entry is still possible if they don't check, or if the first request finishes late. It can be deleted.
   - Alternative: give each attempt a hidden code, so that the database never adds it twice. Saving again would always be safe, but it needs a new column and a migration. It can be added later if this happens often.
5. **What are the limits of serial number, location and expiry date?** Recommended: 100 characters for each text, and dates from the year 1900.
   - Consequence: long codes and places such as "Warehouse 2, aisle 4, shelf B" fit, and the table stays readable. The limit of 1900 catches a year typed as `27`, which a browser can read as the year 27.
   - Alternative: longer texts, such as 200 characters, which make the table harder to read. They can be raised later without changing data, but not lowered easily. Without a first year, a mistyped date is saved and the entry goes to the top as the first to expire.

**What the human checks before merging:** on the Windows PC, with the database and the API running, the migrations applied, and the browser in its usual language:
1. Open a product and add three entries in a row, one with every field and one with only quantity, cost and price. See that the product stays open and that the total and the highlighted row are right each time. Reload the browser: they are still there.
2. Type a cost of `12,50`, then `12.50`, and see the same amount in the list. Type `1.250`, `-1` and `12,505`, and see an error each time. Edit an entry with decimals and save it unchanged: the amounts are the same.
3. Add an entry with a serial number and quantity 2, and see the error. Use the serial number of another entry of the product in another case, and see the error.
4. Edit a quantity, and see the new total. Press "Delete" on an entry, then "Cancel": nothing changed. Delete all the entries of a product, and then delete the product.
5. Open the page in two tabs with the same entry. Delete it in the first. In the second, try to delete it, and see that it no longer exists.
6. Open the form, stop the API and save an entry without a serial number. See the warning that saving again can add it twice. Start the API, check the entries and save again: the entry is there once.
