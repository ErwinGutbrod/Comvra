# CVRA-18: Edit a product

## User story
As a user, I want to edit a product so that its information stays correct.

## Scope / Out of scope
In scope:
- An "Edit" button in an open product, and a form with its SKU, name and description.
- A `PUT /products/{id}` endpoint that validates the data and saves the changes.
- A `GET /products/{id}` endpoint that reads one product, so that the form opens with current data (Q2).
- After saving, a confirmation, and the list showing the changes.
- The new endpoints in `backend/README.md` and the form in `frontend/README.md`.

Out of scope:
- Change history, which the ticket excludes.
- Deleting products (CVRA-19), and adding or changing entries (CVRA-20). The total isn't edited.
- Warning about changes made by someone else (Q2), and editing several products at once.
- Changing how a product is added (CVRA-17).
- Changes to the tables. If the plan needs a migration, it must say so for approval.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q3). They await the human's approval.

Jira criterion 1, the form is pre-filled with current data:
- **AC1** Given an open product, when its "Edit" button is pressed, then a form opens above the list, where "Add product" was, with "Save" and "Cancel". Its title names the product. The list stays visible and usable (Q1).
- **AC2** Given a product that was changed after the list was loaded, when "Edit" is pressed, then the form shows the values that are saved now, not the ones in the list. An empty description shows an empty field (Q2).
- **AC3** Given that the product is being read, when the form waits, then it says "Loading product…" and only "Cancel" can be used. After "Cancel", a late answer is ignored, also if another form has been opened.
- **AC4** Given that the product can't be read (an error, an invalid answer or no answer in 5 seconds), when that happens, then the form says "The product could not be loaded." with "Try again" and "Cancel". It never shows empty fields or old values.
- **AC5** Given a form that is open, for adding or editing, when the user looks at the list, then neither "Edit" nor "Add product" is shown until the form closes. Changing page or opening another product doesn't change the form or what was typed (Q3).

Jira criterion 2, saved changes persist after reload:
- **AC6** Given valid changes, when "Save" is pressed, then they are saved, the form closes and a message says that the product was saved, with its new name. After reloading the browser, the product still has the new values.
- **AC7** Given a new name whose alphabetical place is on another page, when it is saved, then the list loads again and shows that page, with the product visible and highlighted, as after adding. If the place doesn't change, the list shows the page that has the product, also highlighted.
- **AC8** Given a product with entries, when it is saved, then its id, entries and total quantity don't change. No product is added.
- **AC9** Given a form without changes, when "Save" is pressed, then it works like any other save, and the values stay the same.
- **AC10** Given a valid request to the endpoint, when it is answered, then the status is 200 and the answer has the saved product with the same fields as in the list, including its real total. The request replaces the three values, so a missing description is saved as null.

Jira criterion 3, the same validation as when adding:
- **AC11** Given the rules of CVRA-17 (required fields, maximums of 50, 200 and 1,000, trimming, and characters that can't be used), when the form or the API gets values that break them, then the texts are the same as when adding. The form shows every wrong field at once and sends nothing. The API answers 400 with one key in `errors` for each wrong field: `sku`, `name` or `description`. Nothing is saved.
- **AC12** Given a product with SKU `ABC-1`, when it is saved with `ABC-1` or `abc-1`, then it is accepted, and the new case is saved. A product is never a duplicate of itself.
- **AC13** Given another product with SKU `XYZ-1`, when this one is saved with `XYZ-1` or `xyz-1`, then nothing is saved, the answer is 409 with the key `sku`, and the SKU field shows "A product with this SKU already exists."
- **AC14** Given a product added with SQL that breaks the rules, when it is edited, then the form opens with its complete text. It can be saved only when every field meets the rules, including the fields that the user didn't change.

Jira criterion 4, a product that no longer exists:
- **AC15** Given a product that was deleted, when "Edit" is pressed, then the form says "This product no longer exists." without fields or "Try again".
- **AC16** Given a product that was deleted while the form was open, when "Save" is pressed, then the form says that the product no longer exists and that the changes can't be saved. What was typed stays, so that it can be copied. The product isn't created again.
- **AC17** Given the message of AC15 or AC16, when "Cancel" is pressed, then the form closes and the list loads again, without the product.
- **AC18** Given a product that doesn't exist, when it is read or valid values are saved through the API, then the answer is 404 in the usual error format. No other failure of the product's data, the connection or the server is shown as "no longer exists".

Other errors:
- **AC19** Given a save that gets no answer in 5 seconds, loses the connection, or gets a 5xx or an answer that can't be understood, when that happens, then the form says that the changes may or may not have been saved, and that they can be saved again. It doesn't say anything about repeated SKUs or adding twice. "Save" sends the same request safely, and "Cancel" loads the list again.
- **AC20** Given any other 4xx answer without an error for a known field, when it arrives, then the form says that the changes were not saved. After any error the form stays open with what was typed, and can be used again. Changing a field removes its error.
- **AC21** Given an unexpected error in the API, when its answer is inspected, then it contains no internal details such as SQL or constraint names. The reason is in the API log.

Requests at the same time:
- **AC22** Given a save that hasn't been answered, when "Save" is clicked again or Enter is pressed again, then only one request is sent. Until the answer, the button says "Saving…", and the fields and "Cancel" can't be used.
- **AC23** Given two requests at the same time, when both are answered, then:
  - Two valid changes to the same product: both are 200, and the product has the three values of one of them, never a mix (Q2).
  - Two products changed to the same new SKU: one is 200 and the other 409, never 500.
  - A change and the deletion of the same product: the change is 200 or 404, never 500.

All criteria:
- **AC24** Given only a keyboard, when the form is used, then:
  - "Edit" can be reached with Tab. Pressing it moves the keyboard position to the form, and to SKU once the product is loaded.
  - Enter in SKU or name saves. Enter in the description adds a line. After an error in a field, the cursor goes to the first wrong field.
  - "Cancel" returns to the "Edit" button that was used, or to "Add product" if that button is no longer on the page. After saving, the cursor goes to "Add product".
- **AC25** Given a screen reader, when the form is used, then "Edit" and the form say which product they are for. Each field has a label, says whether it is required, and its error is read with it. Loading, saving, the confirmation and the general errors are announced through the page's single status message.
- **AC26** Given the finished code, when the documented test, build and check commands are run, then they pass, and the tests cover AC1 to AC25 where they can be automated. The tests of adding a product still pass.

## Edge cases
- **Someone else changes the product while the form is open:** the last save wins, for all three values and without a warning (Q2).
- **The product is saved but the list fails to load:** the confirmation stays, and the list shows its own error and "Try again".
- **The product is deleted between saving and loading the list:** the confirmation stays and the list shows what exists, without an error.
- **The form shows newer values than the list:** the list keeps the old ones until it loads again. "Cancel" without a save doesn't load it.
- **Paging or closing the product while the form is open:** the form stays. The title still says which product it is.
- **A save without a clear answer, then different values:** the first save can still finish later and replace the second. This is very rare. Loading the page again shows what was saved.
- **A save without a clear answer, then a duplicate SKU:** the message is the normal one. Unlike when adding, the earlier attempt can't be the cause.
- **Hidden characters:** SQL can save a SKU or name with a line break or another control character, which the field doesn't show. "Save" shows the error, and typing the value again corrects it.
- **Spaces around a name, or a blank description,** saved with SQL: saving removes them, as when adding.
- **Exchanging the SKUs of two products:** one needs a temporary SKU first. The old SKU of a product can be used again as soon as the change is saved.
- **Values that aren't changed:** line breaks in the description, capital letters and spaces inside are kept as they were.
- **Invalid values for a product that doesn't exist:** the API answers 400, because it checks the values first. After correcting them, the answer is 404.
- **An id in the address that isn't a valid number:** 404. An id or a total in the body is ignored; the address decides which product is changed.
- **A request that isn't valid JSON, has a number as the SKU, or has another content type:** the same answers as when adding, and nothing is saved.
- **Text that looks like HTML** is shown and saved as written.
- **Closing with "Cancel" or reloading the page:** what was typed is lost, without a question, as when adding.
- **Narrow window:** the button and the form fit without scrolling sideways.

## Open questions
Awaiting the human's approval. The criteria above follow the recommendations.

1. **Where is "Edit", and where does the form open?** Recommended: the button is inside the open product, with its description and entries. The form opens above the list, in the same place as "Add product".
   - Consequence: editing takes two steps: open the product, then "Edit". For a product low in the list, the page moves up to the form, so the title says which product it is.
   - Alternative: an "Edit" button in every row. It saves a step, but adds a column to a narrow table and 20 more stops for the Tab key. Opening the form under the row keeps it near the product, but changing page would remove the form and what was typed.
2. **What is "current data", and what if two people edit the same product?** Recommended: the form reads the product again when it opens, and the last save wins.
   - Consequence: opening takes a moment and can fail, and the API needs a second new endpoint, `GET /products/{id}`. If someone else saves while the form is open, your save replaces their three values and nobody is told.
   - Alternative: also refuse the save and warn if the product changed after the form was opened. Nothing is lost silently, but it needs another message and a way to continue, for something that should be rare with few users. Using the values already in the list needs no reading, but they can be hours old, and saving would bring them back.
3. **What happens with "Edit" on another product while a form has unsaved text?** Recommended: "Edit" and "Add product" are hidden while a form is open. The user finishes with "Save" or "Cancel" first.
   - Consequence: nothing is lost by pressing the wrong button, but changing to another product takes one more step.
   - Alternative: change to the other product at once and lose what was typed, or ask first, which needs a confirmation that the app doesn't have yet.

**What the human checks before merging:** on the Windows PC, with the database and the API running, the migrations applied and some products with entries:
1. Open a product, press "Edit", change its name and description, and save. See the confirmation and the highlighted row. Reload the browser: the changes are there, and the total is the same.
2. Change only the case of the SKU, and see that it is saved. Then use the SKU of another product, and see the error in the field.
3. Open the page in two tabs. Change a product in the first. In the second, without reloading, press "Edit" and see the new values.
4. Press "Edit" on a product without entries, delete it with SQL, and press "Save". See the message that it no longer exists. Press "Cancel", and see the list without it.
5. Stop the API and press "Save" in an open form. See the message that the changes may or may not have been saved. Start the API and save again.
