# CVRA-16: View the inventory list

## User story
As a user, I want to see my inventory so that I know what I have.

## Scope / Out of scope
In scope:
- The app's first real screen: a table of products with their total quantity, and the entries of the selected product.
- Two read-only API endpoints with pagination: the products with their totals, and the entries of one product.
- Loading, empty and error messages, and simple styles that make the tables readable, without a component library.
- In `backend/README.md`, the two endpoints and a command that adds example data. In `frontend/README.md`, the new screen.

Out of scope:
- Search and filters, which the ticket excludes, and sorting by clicking a column.
- Adding, changing or deleting data: CVRA-17 to CVRA-20. A seed feature: the README command is only for developers.
- Changes to the tables. If the plan needs a migration, for example for an index, it must say so for approval.
- Currency: it isn't stored (CVRA-14), so cost and price are shown without a symbol.

## Acceptance criteria (Given / When / Then)
These follow the recommended answers to the open questions, given as (Q1) to (Q6).

Jira criterion 1, products with their total:
- **AC1** Given products with entries, when the page is opened, then a table shows the SKU, name and total quantity of each product. The total is the sum of the quantities of all its entries.
- **AC2** Given a product without entries, or whose entries all have quantity 0, when the list is shown, then the product is there with total 0 (Q5).
- **AC3** Given two entries of 2,000,000,000 in one product, when the list is shown, then its total is exactly 4,000,000,000.
- **AC4** Given products named `banana`, `Apple` and `cherry`, when the list is shown, then the order is `Apple`, `banana`, `cherry`. Products with the same name are ordered by SKU (Q1).
- **AC5** Given 45 products, when the page is opened, then it shows the first 20 and "Page 1 of 3". "Next" and "Previous" reach every product exactly once, and are disabled on the last and first page. With 20 products or fewer, there are no paging controls (Q2).
- **AC6** Given the products endpoint or the entries endpoint, when a page is requested, then the answer has the items of that page and the total number of items. A page past the end has no items and isn't an error. An invalid page or page size is answered with 400, and entries of an unknown product with 404.

Jira criterion 2, entries of a product:
- **AC7** Given the list, when a product is selected, then its description, if any, and its entries appear directly under its row, with quantity, cost, price, expiry date, serial number and location. Empty optional fields show "-" (Q3, Q4).
- **AC8** Given an open product, when another is selected, then the first closes. Selecting the open product again, or changing the product page, closes it (Q3).
- **AC9** Given entries with and without an expiry date, when they are shown, then the soonest date is first and those without a date are last. More than 20 entries are paged as in AC5 (Q1, Q2).
- **AC10** Given an entry with cost 1234.5 and expiry date 2026-12-31, when it is shown, then the cost has 2 decimals and the date is December 31 in any time zone. Both use the format of the browser's language (Q4).
- **AC11** Given a product without entries, when it is selected, then a message says that it has no entries.

Jira criterion 3, empty inventory:
- **AC12** Given a migrated database without products, when the page is opened, then a message says that there are no products yet, instead of an empty table.

Jira criterion 4, loading and errors:
- **AC13** Given a request for products or entries that hasn't been answered, when the user looks at that part of the page, then it shows a loading message.
- **AC14** Given a request that fails, gets an unexpected answer, or gets no answer in 5 seconds, when that happens, then that part shows an error message and a "Try again" button that repeats the request. It never shows the empty message, stays on loading or goes blank. If only the entries fail, the product list stays usable.
- **AC15** Given an API error, when its answer is inspected, then it contains no internal details such as SQL. The reason is in the API log.
- **AC16** Given product A selected and then B before A's answer arrives, when A's answer arrives late, then only B's entries are shown. The same applies to changing pages quickly.

All criteria:
- **AC17** Given only a keyboard, when the page is used, then products, paging and "Try again" can be reached and used, with visible focus. A screen reader gets the table headers, whether a product is open or closed, and the loading, empty and error messages when they appear.
- **AC18** Given the new screen, when it is opened, then the "API status" line is gone. `/api/health` still answers as before (Q6).
- **AC19** Given a migrated local database, when a developer runs the README command for example data, in PowerShell or Linux, then the list shows a product with several entries and a product without entries.
- **AC20** Given the finished code, when the documented test, build and check commands are run, then they pass, and the tests cover AC1 to AC18 where they can be automated.

## Edge cases
- **Migrations not applied, or database stopped:** the page shows the error of AC14, not "no products yet". `/health` can still say "Healthy" when the tables are missing. `frontend/README.md` says to apply the migrations.
- **The current page no longer exists,** because products were deleted meanwhile: the screen goes to the last page that exists. It says that there are no products only when there are none at all.
- **The selected product was deleted meanwhile:** its part says that the product no longer exists. The rest of the list stays.
- **Data changes while the user looks:** the page doesn't update by itself; reloading does. Until then, a total can differ from the entries opened later, and a product can move to another page.
- **Long texts:** there are no maximum lengths yet, so long names, SKUs and locations wrap and don't hide the total. Text that looks like HTML is shown as written.
- **Narrow window:** a table that doesn't fit scrolls sideways without cutting off columns.
- **Expired entries:** they are shown like the others and count in the total. Highlighting them isn't in the ticket.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27.

1. **In what order are products and entries shown?** Recommended: products by name, ignoring case. Entries by expiry date, soonest first, because that is the stock to use first.
   - Consequence: a product added later (CVRA-17) appears in its alphabetical place, perhaps on another page, not at the top.
   - Alternative: newest first, which makes a known product harder to find without search.
2. **How many rows per page, and how does paging look?** Recommended: 20 rows, with "Previous", "Next" and "Page 1 of 3", for products and for entries.
   - Consequence: with hundreds of products, reaching the middle takes many clicks until search exists.
   - Alternative: 50 rows, with fewer clicks and more scrolling.
3. **Where do the entries appear?** Recommended: directly under the selected product's row, one product at a time. They are next to what was clicked, and the list stays visible.
   - Consequence: an open product has no address of its own. Reloading returns to page 1 with everything closed, and the browser's Back button leaves the app.
   - Alternative: a separate page per product, which can be linked and works with Back. It needs navigation between pages, which the app doesn't have yet.
4. **Which columns are shown, and in what format?** Recommended: SKU, name and total for products, and all six fields for entries. The description appears only when the product is open. Numbers and dates follow the browser's language.
   - Consequence: the same date reads 31/12/2026 in one browser and 12/31/2026 in another, although the page's text is in English. Cost is visible to everyone who opens the app, because there are no users or permissions.
   - Alternative: one fixed format for everyone, such as 2026-12-31 and 1,234.50.
5. **Are products and entries with quantity 0 shown?** Recommended: yes, both. A product with total 0 tells the user that it has run out, and CVRA-19 needs its empty entries to be visible, because they block deleting it.
   - Consequence: used-up batches stay in the list until someone deletes them.
6. **What happens to the "API status" line?** Recommended: remove it. The list now shows its own errors, and "Healthy" next to a failed list would be confusing when the tables are missing.
   - Consequence: it replaces what CVRA-12 delivered. A developer checks the API at `/api/health` instead.
   - Alternative: keep it as a small line at the bottom of the page.

**What the human checks before merging:** on the Windows PC, with the migrations applied:
1. Open the app with no products and see the empty message.
2. Run the README command for example data, reload, and open a product with entries and one without.
3. Stop the API, reload and see the error. Start the API and press "Try again".
