# CVRA-14: Create the product and inventory entry data model

> **Not confirmed yet:** the ticket asks what differs between entries, and says to confirm it before starting. This draft assumes **batches**. The human must confirm or change that in open question 1 when approving this spec.

## User story
As a user, I want products and their stock entries stored separately so that the same item can have different data.

## Scope / Out of scope
In scope:
- The product and inventory entry tables, with their rules enforced by the database.
- EF Core in the API, using the existing database connection, and the first migration.
- A documented command to apply migrations locally, and integration tests.

Out of scope:
- Endpoints, screens and error messages: CVRA-16 to CVRA-20.
- Applying migrations in Kubernetes: CVRA-25.
- Stock movement history, which the ticket excludes. Sample data, which the ticket doesn't ask for, although the CVRA-13 spec expected it here.

Nothing changes on the web page. The plan must list every file outside `backend/` for approval. Expected: `dotnet-tools.json` in the root, which pins the version of the migration tool, because the documented commands run from there.

### Data
This table assumes the recommended answers to the open questions.

| Table | Field | Required | Rule |
|---|---|---|---|
| Product | SKU | Yes | Unique, ignoring case. Not blank, no spaces at the start or end |
| Product | Name | Yes | Not blank |
| Product | Description | No | Text |
| InventoryEntry | Product | Yes | An existing product |
| InventoryEntry | Quantity | Yes | Whole number, 0 or more |
| InventoryEntry | Cost, price | Yes | Per unit, 0 or more, 2 decimals |
| InventoryEntry | Expiry date | No | Date without time. Past dates are allowed |
| InventoryEntry | Serial number | No | Not blank. Unique within the product, ignoring case. When set, the quantity is 0 or 1 |
| InventoryEntry | Location | No | Text |

## Acceptance criteria (Given / When / Then)
"Rejected by the database" means that the write fails and saves nothing even when it is sent as SQL, without the API's code.

Jira criterion 1, product:
- **AC1** Given a migrated database, when a product is saved with a SKU, a name and a description, or without the description, then it reads back with the same values. A missing or blank SKU or name is rejected by the database.
- **AC2** Given a product with SKU `ab-1`, when another is saved with `ab-1` or `AB-1`, then it is rejected by the database. A SKU with spaces at the start or end is also rejected. The SKU keeps the case in which it was written.

Jira criterion 2, inventory entry:
- **AC3** Given a product, when two entries with different quantity, cost, price, expiry date and location are saved for it, then both read back with their own values. An entry with only the required fields is also saved.
- **AC4** Given no matching product, when an entry is saved, then it is rejected by the database.
- **AC5** Given an entry with a serial number, when its quantity is more than 1, or when another entry of the same product uses that serial number, then it is rejected by the database. Another product can use the same serial number, and many entries can have none.
- **AC6** Given a product with at least one entry, when the product is deleted, then it is rejected by the database and the entries stay. A product without entries can be deleted.

Jira criterion 3, no negatives:
- **AC7** Given a product, when an entry is added or changed with -1 as quantity, or -0.01 as cost or price, then it is rejected by the database, for each field separately. 0 is accepted in all three.

Jira criterion 4, migration:
- **AC8** Given an empty database, when the documented command is run, then it creates both tables with all the rules above. Running it again changes nothing and succeeds.
- **AC9** Given the root `.env` with a port other than 5432, when the command is run from the repository root, in Windows PowerShell or Linux, then it uses that database and needs no other setting. Without a password, it fails with the message that names `POSTGRES_PASSWORD`.
- **AC10** Given the code and the migration, when they are compared with EF Core's own check, then the model has no change that is missing from the migration.
- **AC11** Given a database without the tables, when the API starts, then it doesn't create or change any table, and `/health` answers as before.

Connection, tests and documentation:
- **AC12** Given the running API, when EF Core uses the database, then it goes through the existing `NpgsqlDataSource`. There is no second connection string.
- **AC13** Given Docker running, when `dotnet test backend` is run, then all tests pass and cover AC1 to AC8 and AC10 to AC12. They create the tables with the migration, in the temporary database only. The build, lint and format checks still pass.
- **AC14** Given `backend/README.md`, when a developer reads it, then it explains how to install the tool, apply the migrations, and add a new one, and that this must be repeated after a reset or after getting code with a new migration.

## Edge cases
- **Too many decimals:** PostgreSQL rounds them without an error: 1.005 is saved as 1.01, and -0.004 as 0.00. CVRA-20 must reject more than 2 decimals in the API.
- **Two saves with the same SKU at once:** checking first in the API isn't enough. The database rule decides, and CVRA-17 and CVRA-18 must turn its error into a clear message.
- **Entries with quantity 0:** they are allowed, so a used-up batch can stay in the list. They still block deleting the product (question 5).
- **Migrations not applied:** `/health` still says "Healthy", because it only checks that the database answers. The features added from CVRA-16 on would fail until the command is run.
- **Total quantity:** it is calculated from the entries (CVRA-16), not stored in the product.

## Open questions
None is answered yet. Approving the spec accepts the recommendations of questions 2 to 7. **Question 1 needs an explicit answer.**

1. **What is an entry: a batch, a variant or a serialized unit?** Assumed, not confirmed: a **batch**, meaning a quantity received together that shares cost, price, expiry date and location. It fits all the fields in the ticket, and a serialized item is a batch of 1 with its serial number.
   - With variants (size, color): entries need attributes that tell them apart, in a `jsonb` column or a variant table. Each variant may also need its own SKU.
   - With serialized units only: every entry is one unit, so the serial number becomes required and the quantity is always 1 or disappears. Adding 50 items means 50 entries.
2. **Which fields are required?** Recommended: SKU, name, quantity, cost and price. Description, expiry date, serial number and location are optional, because many items have no expiry date or serial number. The forms in CVRA-17 and CVRA-20 follow this.
3. **Is quantity whole, and how is money stored?** Recommended: whole numbers, and cost and price per unit with 2 decimals, in one currency that isn't stored.
   - Consequence: selling by weight (1.5 kg) or in several currencies isn't possible without a later migration.
4. **When are two SKUs or serial numbers the same?** Recommended: ignore case, so `ab-1` and `AB-1` are the same, and reject spaces at the start and end. A serial number is unique within its product, not in the whole inventory, because different makers can use the same number.
5. **When can a product be deleted?** Recommended: only when it has no entries, even if their quantity is 0. The database then never deletes entries by itself.
   - Consequence: in CVRA-19, the user must delete the remaining entries first.
   - Alternative: count only entries with quantity above 0 as stock, and delete the empty ones together with the product.
6. **Add the optional `jsonb` column now?** Recommended: no. Nothing in CVRA-16 to CVRA-20 uses it, and it can be added later without changing existing data. With variants in question 1, this could change.
7. **How are migrations applied?** Recommended: only with an explicit command, `dotnet ef database update`; the API never applies them at startup. CVRA-25 needs them to run before the rollout and to stop it on failure.
   - Consequence: developers run one more command after creating or resetting the database, or getting a new migration.
   - Alternative: apply them at startup in Development only. It saves that step, but local and deployed behavior differ.

**What the human checks before merging:** on the Windows PC, with its own port in `.env`, run the documented command and see that it succeeds.

Checked on 2026-12-27 with a temporary prototype in the cloud session (.NET SDK 10.0.116, PostgreSQL 18 in Docker, Linux; Windows not checked):
- `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.4 is the latest 10.x on nuget.org. It needs Npgsql 10.0.4, the version the project already has, and EF Core 10.0.15 or later within 10.x.
- `dotnet ef` 10.0.16 created and applied a migration through the existing `NpgsqlDataSource`. It read the root `.env` with port 15432, and without a password it failed with the message in AC9.
- PostgreSQL rejected a SKU that differs only in case, a SKU with a space at the start, a negative quantity, a serial number with quantity 2, and deleting a product with an entry. It rounded extra decimals as described above.
- EF Core also built a migration bundle, the option that CVRA-25 mentions. The bundle wasn't run.
