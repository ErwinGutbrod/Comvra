# CVRA-17: Add a product

## User story
As a user, I want to add a product so that I can start tracking it.

## Scope / Out of scope
In scope:
- An "Add product" button and a form with SKU (required), name (required) and description (optional).
- A `POST /products` endpoint that validates the data and saves the product.
- After saving, a confirmation, and the list showing the new product.
- The rule for matching API errors to form fields, which CVRA-18 and CVRA-20 will follow.
- The new endpoint in `backend/README.md` and the form in `frontend/README.md`.

Out of scope:
- Bulk import, which the ticket excludes.
- Editing (CVRA-18) and deleting (CVRA-19) products, and adding stock (CVRA-20). A new product has total 0.
- Search, and suggesting or generating SKUs.
- Changes to the tables. If the plan needs a migration, it must say so for approval.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q3).

Jira criterion 1, a saved product appears in the list:
- **AC1** Given the page, when "Add product" is pressed, then an empty form opens above the list, with "Save" and "Cancel". The list stays visible and usable (Q1).
- **AC2** Given a valid SKU and name, when "Save" is pressed, then one product is saved with total 0. The form closes and a message names the product and says that it was added (Q2).
- **AC3** Given 45 products and a new one whose alphabetical place is on page 2, when it is saved from page 1, then the list loads again and shows page 2, with the new product visible and highlighted (Q2).
- **AC4** Given an inventory without products, when the page is opened, then "Add product" is there with "There are no products yet." After the first product is saved, the table replaces that message.
- **AC5** Given spaces, tabs or line breaks at the start or end of a value, when it is saved, then they are removed. Spaces inside a value and the case of the letters are kept. A blank description is saved as null.
- **AC6** Given a valid request to the endpoint, when it is answered, then the status is 201 and the answer has the saved product, with the same fields as in the list.

Jira criterion 2, duplicate SKU:
- **AC7** Given a product with SKU `ABC-1`, when another is saved with `ABC-1`, `abc-1` or ` abc-1 `, then nothing is saved, and the SKU field shows "A product with this SKU already exists."
- **AC8** Given two requests with the same SKU at the same time, when both are answered, then exactly one product exists. One answer is 201 and the other is the duplicate error, never 500.
- **AC9** Given a duplicate SKU, when the endpoint answers, then the status is 409 and `errors` has the key `sku`.

Jira criterion 3, validation in the UI and the API:
- **AC10** Given a missing or blank SKU or name, when "Save" is pressed, then each wrong field shows its own error, all at once, and no request is sent.
- **AC11** Given a SKU of 50 characters, a name of 200 and a description of 1,000, counted after trimming, when they are saved, then they are accepted. With one more character, the field shows an error with its maximum and nothing is saved. Text is never cut without telling the user (Q3).
- **AC12** Given the rules of AC10 and AC11, when a request that breaks them is sent directly to the API, then the answer is 400, `errors` has one key for each wrong field, and nothing is saved. A missing field, null and blank text all count as empty.
- **AC13** Given any error about a field, when the API answers, then its key in `errors` is the JSON name that the client sent: `sku`, `name` or `description`, not the C# name `Sku`. The form shows each error next to its field. CVRA-18 and CVRA-20 follow the same rule.

Jira criterion 4, no double submission:
- **AC14** Given a save that hasn't been answered, when "Save" is clicked again, double-clicked, or Enter is pressed again, then only one request is sent. Until the answer, the button says "Saving…", and the fields and "Cancel" can't be used.
- **AC15** Given any error, when it is shown, then the form can be used again and "Save" works.

Errors, for all criteria:
- **AC16** Given any error, when it is shown, then the form stays open with everything that was typed. The error of a field goes away when that field is changed.
- **AC17** Given a save that gets no answer in 5 seconds, loses the connection, or gets a 5xx or an answer that can't be understood, when that happens, then the form says that the product may or may not have been saved, and that saving again is safe because a SKU can't be repeated. It never says that it was saved or that it wasn't.
- **AC18** Given the situation of AC17 and that the product was in fact saved, when the user saves again with the same SKU, then no second product is added. The duplicate error also says that the earlier attempt may have saved it.
- **AC19** Given the situation of AC17, when the user presses "Cancel", then the list loads again, so that it includes the product if it was saved.
- **AC20** Given a 4xx answer without an error for a known field, when it arrives, then the form says that the product was not saved. It never fails without a message.
- **AC21** Given an unexpected error in the API, when its answer is inspected, then it contains no internal details such as SQL or constraint names. The reason is in the API log.

All criteria:
- **AC22** Given only a keyboard, when the form is used, then:
  - Opening it puts the cursor in SKU. "Cancel" closes it and returns to "Add product".
  - Enter in SKU or name saves. Enter in the description adds a line.
  - After an error in a field, the cursor goes to the first wrong field. After saving, it goes to "Add product".
- **AC23** Given a screen reader, when the form is used, then each field has a label and says whether it is required, and its error is read with it. Saving, the confirmation and the general errors are announced through the page's single status message.
- **AC24** Given the finished code, when the documented test, build and check commands are run, then they pass, and the tests cover AC1 to AC23 where they can be automated.

## Edge cases
- **The product is saved but the list fails to load:** the confirmation stays, and the list shows its own error and "Try again". The user isn't told that saving failed.
- **The data changes between saving and loading the list:** the new product may have moved or been deleted. The confirmation stays and the list shows what exists, without an error.
- **An open product:** it stays open while the form is used, and closes when the list loads again (CVRA-16).
- **The list is loading, or failed to load:** "Add product" can still be used.
- **An answer that arrives after the 5 seconds:** the product may still be saved in the database. A second save at that moment gives one product, not two.
- **Same name, different SKU:** allowed. The two products are ordered by SKU.
- **Characters that can't be used:** line breaks and other control characters inside a SKU or name give an error for that field. The description accepts line breaks and tabs, but no other control characters. The API answers 400, not 500.
- **Emoji and similar characters** can count as two or more towards the maximum. The form and the API count the same way.
- **Unusual letters:** the database decides whether two SKUs differ only in case (CVRA-14), also when the browser would say otherwise.
- **Text that looks like HTML** is saved and shown as written.
- **A request that isn't valid JSON, or has a number as the SKU:** a 4xx answer in the usual error format, and nothing is saved.
- **Products that already exceed the maximums,** added with SQL: they are still shown. CVRA-18 decides what happens when they are edited.
- **Closing with "Cancel" or reloading the page:** what was typed is lost, without a question. Opening the form again shows it empty.
- **Narrow window:** the form fits without scrolling sideways.

## Open questions
Each has a recommendation, which the criteria above assume. Waiting for the human's answers.

1. **Where does the form open?** Recommended: above the list, on the same page, when "Add product" is pressed. The list stays visible, for example to check which SKUs exist.
   - Consequence: the list moves down while the form is open. The form has no address of its own, and the browser's Back button leaves the app, as with an open product.
   - Alternative: a window on top of the page, which keeps the list in place but covers it. A separate page needs navigation, which the app doesn't have yet.
2. **What does the user see after saving?** Recommended: the form closes, a message confirms it, and the list goes to the page where the new product is, with its row highlighted. The list is alphabetical, so otherwise the product could be on a page that the user isn't looking at.
   - Consequence: the user leaves the page that they were on. To add several products, they press "Add product" each time; the cursor is already there, so Enter is enough.
   - Alternative: the form stays open and empty, and the list stays on its page. It is faster for adding many products, but only the message shows that each one was added.
3. **What are the maximum lengths?** Recommended: SKU 50 characters, name 200 and description 1,000. They leave room for real codes and names, and stop a text pasted by mistake.
   - Consequence: CVRA-18 uses the same maximums. Raising one later is easy; lowering it can leave products that no longer comply. Only the API and the form apply them, so SQL can still save longer texts.
   - Alternative: other numbers, if your real SKUs or names are longer.

**What the human checks before merging:** on the Windows PC, with the database and the API running and the migrations applied:
1. With no products, press "Add product" and save one. See the confirmation, and the product in the list with total 0.
2. Save another with the same SKU in different case. See the error in the SKU field, with what you typed still there.
3. Save with SKU and name empty, and see both errors. Then add a product using only the keyboard.
4. With more than 20 products, add one whose place is on another page, and see that the list goes there.
5. Stop the API and press "Save". See the message that the product may or may not have been saved. Start the API, save again, and see the product only once.
