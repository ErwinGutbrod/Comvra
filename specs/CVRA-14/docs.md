# CVRA-14: documentation

Draft for publishing to Confluence after the merge.

## Behavior

The database can now store products and their inventory entries, in two tables with their rules. Nothing uses them yet: there are no inventory endpoints or screens (CVRA-16 to CVRA-20), and `/health` and the web page work as before.

An inventory entry is a **batch**: a quantity received together, with one cost, price, expiry date and location. A product can have many entries.

| Table | Field | Required | Rule |
|---|---|---|---|
| Product | SKU | Yes | Unique, ignoring case. Not blank, no spaces at the start or end |
| Product | Name | Yes | Not blank |
| Product | Description | No | Text |
| Entry | Product | Yes | An existing product |
| Entry | Quantity | Yes | Whole number, 0 or more |
| Entry | Cost, price | Yes | Per unit, 0 or more, 2 decimals. The currency isn't stored |
| Entry | Expiry date | No | Date without time. Past dates are allowed |
| Entry | Serial number | No | Not blank, no spaces at the start or end. Unique within the product, ignoring case. When set, the quantity is 0 or 1 |
| Entry | Location | No | Text |

- PostgreSQL enforces these rules, also for writes that don't use the API. A write that breaks one fails and saves nothing.
- The SKU and serial number keep the case in which they were written.
- A product with entries can't be deleted, even if their quantity is 0. A product without entries can.
- Extra decimals are rounded without an error: 1.005 is saved as 1.01.
- The API never creates or changes tables. A developer applies the migrations with a command.
- `/health` says "Healthy" even when the tables are missing, because it only checks that the database answers.

## Technical details

| Path | What it is |
|---|---|
| `backend/src/Convra.Api/Data/Product.cs`, `InventoryEntry.cs` | The two entities |
| `backend/src/Convra.Api/Data/ConvraDbContext.cs` | Tables, columns and rules |
| `backend/src/Convra.Api/Data/Migrations/` | The first migration, `CreateProductsAndInventoryEntries` |
| `backend/src/Convra.Api/Database.cs` | Registers the context on the existing `NpgsqlDataSource`, so there is still one connection string |
| `dotnet-tools.json` | Pins `dotnet-ef`, the migration tool |
| `backend/tests/Convra.Api.IntegrationTests/DataModelTests.cs`, `MigrationTests.cs` | Tests of the rules and of the migration |
| `backend/tests/Convra.Api.IntegrationTests/DatabaseFixture.cs` | Now also applies the migrations to the temporary test database |

### Tables

| Table | Columns |
|---|---|
| `products` | `id`, `sku`, `name`, `description`, `sku_key` |
| `inventory_entries` | `id`, `product_id`, `quantity`, `cost`, `price`, `expiry_date`, `serial_number`, `location`, `serial_number_key` |

- PostgreSQL generates the ids, and fills `sku_key` and `serial_number_key` with the lowercase values. The unique indexes use these two columns, which is how case is ignored. They aren't in the C# classes.
- Quantity is `integer`. Cost and price are `numeric(12,2)`, up to 9,999,999,999.99. The expiry date is `date`.
- "Blank" and "spaces" include tabs, line breaks and the no-break space.

### Constraints

Later stories turn these names into messages for the user.

| Name | Rule | Error code |
|---|---|---|
| `pk_products`, `pk_inventory_entries` | Primary keys | `23505` |
| `ux_products_sku` | SKU unique, ignoring case | `23505` |
| `ck_products_sku` | SKU not blank, no spaces at the start or end | `23514` |
| `ck_products_name` | Name not blank | `23514` |
| `fk_inventory_entries_product` | The product exists, and can't be deleted while it has entries | `23503` |
| `ux_inventory_entries_product_serial_number` | Serial number unique in the product, ignoring case | `23505` |
| `ck_inventory_entries_quantity`, `ck_inventory_entries_cost`, `ck_inventory_entries_price` | 0 or more | `23514` |
| `ck_inventory_entries_serial_number` | Serial number not blank, no spaces at the start or end | `23514` |
| `ck_inventory_entries_serial_number_quantity` | With a serial number, the quantity is 0 or 1 | `23514` |

A missing required value gives `23502` with the column name.

### Rules for later stories

| Story | Rule |
|---|---|
| CVRA-17, CVRA-18, CVRA-20 | Turn the constraint names into messages. Checking first in the API isn't enough when two people save at once |
| CVRA-17, CVRA-18, CVRA-20 | Trim text, save empty optional text as null, and set maximum lengths. CVRA-20 also rejects more than 2 decimals and amounts above the maximum |
| Any that finds a product by exact SKU | Compare `EF.Property<string>(p, "SkuKey")` with the lowercase value (`ToLowerInvariant()`), which uses the index |
| CVRA-19 | Turn `fk_inventory_entries_product` into the message. Delete an entry with `Remove` on the context, not by taking it out of `Product.Entries`, which EF Core rejects |
| CVRA-25 | Apply the migrations before the rollout. The published API doesn't contain the tool, so use a migration bundle or similar |
| All that change the model | Add a new migration. Don't change one that is already in develop |
| All that update the EF Core packages | Keep `Microsoft.EntityFrameworkCore.Design`, `Microsoft.EntityFrameworkCore.Relational` and `dotnet-ef` on the same version |
| All backend stories | In tests, use `DatabaseFixture.CreateApi()`, and `ResetAsync()` before each test that uses data |

## User guide

For developers. The commands are in the [Tables section](../../backend/README.md#tables) of `backend/README.md`, so they aren't repeated here.

To create or update the tables:

1. Create `.env` and start the database, if you haven't.
2. On Windows, stop the API.
3. Install the tool and restore the packages, once per clone and after their versions change.
4. Apply the migrations. The command worked if it ends with "Done.". Running it again is safe.

Repeat step 4 after you create or reset the database, and after you get code with a new migration. The command uses the port and password in `.env`, so a port other than 5432 needs nothing else.

| Problem | What to do |
|---|---|
| The command says that `POSTGRES_PASSWORD` is not set | Create `.env`, or set the password in it |
| The command fails with `NETSDK1004` | Restore the packages: step 3 |
| The log shows a `fail:` line about `__EFMigrationsHistory` | Nothing, if the command ends with "Done.". It is expected the first time |
| The command can't write its files on Windows | Stop the API, which locks them, and try again |
| The command uses another database than the one in `.env` | Check the `POSTGRES_*` and `ASPNETCORE_ENVIRONMENT` variables of your shell. They have priority over `.env` |
| The tests say that the model has changes without a migration | Add a migration |

## Known limits

- **The Windows check is pending the human.** The steps are in "Pending the human, before the merge" in [test-report.md](test-report.md#pending-the-human-before-the-merge). If the result arrives before the merge, record it there, under AC9, and here. If it arrives later, record it only in Known limits and Test summary on the Confluence page for CVRA-14.
- **Not tested:** Visual Studio, undoing the migration, and a migration bundle. Undoing the migration deletes both tables and their data.
- The database sets no maximum length for text. A very long SKU or serial number (about 2,700 bytes) is rejected with error `54000`, because it doesn't fit in the index.
- `NaN` as a cost or price passes the "0 or more" rule. Only hand-written SQL can save it, and the API couldn't read it.
- For unusual letters, PostgreSQL and .NET can differ on what is the same letter in another case. PostgreSQL decides.
- Fractional quantities and more than one currency aren't supported.
- Nothing runs the tests on pull requests yet (CVRA-15).

## Publishing map

Pages in the Confluence space "Convra", checked on 2026-12-27. Publish only after the merge, and link CVRA-14 and PR #7. In Confluence, link to `backend/README.md` on develop in GitHub.

| Page | ID | Action |
|---|---|---|
| CVRA-14: Product and inventory data model | none | **Create** under Features (196754): Behavior, Technical details, Known limits, and a test summary taken from the final `test-report.md`, with the Windows result or that it is still pending |
| Architecture | 65942 | Update. In "Database", replace "It has no tables yet." with the two tables, what an entry is, and that migrations are applied by command, never by the API. Replace the CVRA-14 row, now done, with one for all stories: EF Core uses the existing `NpgsqlDataSource`. Add the rules for later stories, and link the new page. In "Repository layout", add `dotnet-tools.json` and name CVRA-14 with PR #7 |
| Repository guide | 557089 | Update. After "Run the local database", add "Create or update the tables" with the User guide section. In step 3 of "Run the local database", point to it. Under "Run and check the API", say that the tests also apply the migrations to their temporary database |
| CVRA-13: Local PostgreSQL | 753699 | Update. "There are no tables or inventory features yet (CVRA-14)" is outdated: add a "Changed by CVRA-14" note at the top that links the new page, and change the sentence to say that CVRA-14 added the tables. Say in the CVRA-14 row of the rules that it is done |
| Release notes | 229573 | Update: add CVRA-14 first under "Merged into develop, not yet released". Keep the dates of the other entries, which a Markdown read of the page leaves out |
| CVRA-11: .NET 10 API skeleton | 163893 | No change: it says that there are no inventory features or endpoints, which is still true |
| CVRA-12: React and Vite frontend | 753665 | No change: the web app and the meaning of "Healthy" are the same |
| CVRA-10: Repository structure and standards | 196777 | No change: it describes that story's files, and the rules are the same |
| Features | 196754 | No change to its text: it only gets the new child page |
| Development | 163862 | No change: it sends readers to the Repository guide |
| User guide | 131092 | No change: it is for using Convra, and there are no inventory features yet |
| Operations | 458771 | No change: nothing is deployed yet. CVRA-25 will add how migrations run there |
| Agent development workflow | 458753 | No change: the workflow is the same |
| Convra (space home) | 65882 | No change: it has only the template text |
