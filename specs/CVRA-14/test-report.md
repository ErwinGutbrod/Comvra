# CVRA-14: test report

**Final result: 14 of 14 criteria pass on Linux, and there are no open defects. On Windows, the human reported on 2026-12-27 that the tables are listed correctly.**

Run on 2026-12-27 at commit c51bb7e, in a fresh clone on Linux with Docker 29.10.2, Compose 5.8.1 and .NET SDK 10.0.116. The steps in `backend/README.md` were followed as written, with port 15433 in `.env`. No tests were added.

"SQL" means a command sent with `psql` to the Compose database, after the documented migration command. All 31 writes that must fail were rejected with the expected error code and constraint or column, and the data was the same after each one.

| Criterion | Result | Evidence |
|---|---|---|
| AC1 | Pass | SQL: products with and without a description read back the same. A missing SKU or name gave `23502`; an empty or blank one gave `23514`. Also automated |
| AC2 | Pass | SQL: `ab-1` and `AB-1` gave `23505` on `ux_products_sku`, also when changing another product to `AB-1`. A space at the start or end gave `23514`. `Cd-2` kept its case. Also automated |
| AC3 | Pass | SQL: two entries of one product read back with their own values in every field, and one with only the required fields was saved. A missing required field gave `23502`. Also automated |
| AC4 | Pass | SQL: product 99 gave `23503`, in a new entry and in a change. Also automated |
| AC5 | Pass | SQL: a serial number with quantity 2 gave `23514`, in a new entry and in a change. `sn-1` and `SN-1` in the same product gave `23505`. Another product could use `sn-1`, quantity 0 was accepted with a serial number, and one product had three entries without one. Also automated |
| AC6 | Pass | SQL: deleting a product with entries gave `23503` and the entries stayed, also when its only entry had quantity 0. A product without entries was deleted. Also automated through EF Core |
| AC7 | Pass | SQL: quantity -1, cost -0.01 and price -0.01 each gave `23514` on the constraint of that field, in `INSERT` and in `UPDATE`. 0 was accepted in all three, in both. Also automated |
| AC8 | Pass | On an empty database, the command exited 0 with "Done." and created both tables. Their columns, types, indexes and constraints match the plan. The second run said "already up to date" and exited 0; with data saved, a full dump was the same before and after it. Also automated |
| AC9 | Linux: pass. Windows: the tables were created, reported by the human | With only `.env` set, the command used the database on port 15433. Without `.env`, and with an empty password, it exited 1: "POSTGRES_PASSWORD is not set. For local development, copy .env.example to .env." |
| AC10 | Pass | `has-pending-model-changes` exited 0: "No changes have been made to the model since the last migration". As a control, it exited with an error after a rule was changed in the clone. Also automated |
| AC11 | Pass | After `down -v` and start, the running API answered 200 "Healthy" and the database still had no tables. Also automated |
| AC12 | Pass | The code has one connection string, in `Database.cs`, and EF Core gets the `NpgsqlDataSource` built from it. `EfCore_UsesTheExistingDataSource` passes. No endpoint uses EF Core yet, so it can't be seen in a request |
| AC13 | Pass | `dotnet test backend` passed all 49 tests (none failed or skipped). They cover AC1 to AC8 and AC10 to AC12, create the tables with the migration, and left the development database unchanged. The build had 0 warnings, and the lint and format check passed |
| AC14 | Pass | The README has every item in the criterion. Installing the tool, applying the migration, repeating it after a reset, and adding a migration worked as written. The added migration passed the format check after the documented `dotnet format`, and was then discarded |

**Edge cases:** 1.005 was saved as 1.01 and -0.004 as 0.00. With two saves of the same SKU at once, the second got `23505`. `É-1` and `é-1` count as the same SKU.

**Secrets:** a search of `git log -p develop..HEAD` found only variable names, code and text. No commit contains a `.env`, and Git ignores it.

**Frontend:** no file in `frontend/` or `deploy/` changed, so their checks were not run.

## Defects
None.

## Change after the review
The review of PR #7 found nothing that must be fixed. Its suggested test, a serial number with quantity 0, was added as `Database_AcceptsQuantityZeroWithASerialNumber`. All 50 tests pass, and the format check is clean. Its other optional note, that hand-written SQL can save `NaN` as a cost or price, is a risk that the approved plan accepts, so nothing changed.

## Windows check by the human
On 2026-12-27, the human ran the check and reported that step 3 lists the tables correctly, so the migration command worked on Windows. They didn't mention the result of step 4, the format check, or the messages of step 2. The steps were:

On Windows, in PowerShell from the repository root, with your own port in `.env`, the database running and the API stopped:
1. `dotnet tool restore`, then `dotnet restore backend`
2. `dotnet ef database update --project backend/src/Convra.Api`, twice. Both end with "Done.", and the second says that the database is already up to date.
3. `docker compose exec database psql -U convra -c "\dt"` lists `products` and `inventory_entries`.
4. `dotnet format backend/Convra.slnx --verify-no-changes` reports nothing.

## Not verified
On Windows: the format check result, the message for a missing password, Visual Studio, and the locked files that the README mentions. Also undoing the migration; the migration bundle; the coverage command.
