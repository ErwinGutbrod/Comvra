# CVRA-14: plan

## Approach
EF Core gets two entities, one `DbContext` on the existing `NpgsqlDataSource`, and one migration. Every rule is a PostgreSQL constraint declared in the EF model, with no hand-written SQL in the migration. `dotnet-ef` is pinned in the repository. The API never applies migrations.

The plan was tried in a throwaway copy on Linux (SDK 10.0.116, PostgreSQL 18): see [Checked](#checked). Windows could not be tried.

**Files outside `backend/`.** Approving this plan lets backend-dev, for this story only, also change these two files. Nothing changes in `deploy/` or `frontend/`.

| File | Change | Reason |
|---|---|---|
| `dotnet-tools.json` | Create | Pins `dotnet-ef`. .NET looks for this file from the current folder upwards, and the commands run from the root |
| `README.md` | Add one row to "Repository layout" | The table lists the root files |

Main decisions:
- **Ignoring case: a generated column with a unique index.** PostgreSQL fills `sku_key` with the lowercase SKU, and the index is on that column. `sku` keeps the original case.

  | Option | Result |
  |---|---|
  | Index on `lower(sku)`, the spec prototype's option | Rejected: raw SQL in the migration, which EF's model check doesn't see |
  | ICU collation that ignores case | Rejected: EF can model it, but it treats more than case as equal. `M²` equals `M2`, and `①` equals `1`. On a column, it also blocks `ILIKE` and regular expressions, which the search in CVRA-16 may need |
  | **Generated column** | Chosen: only case is ignored, and EF's check detects changes in it. The cost is one extra column in each table |

- **Spaces: one definition everywhere.** "Blank" and "spaces at the start or end" include tabs, line breaks and the no-break space, the characters that `string.Trim()` removes in .NET. The rules use PostgreSQL's built-in `pg_c_utf8` collation, because with the default one the no-break space was accepted.
- **Serial number: also no spaces at the start or end.** The spec's data table says only "not blank", but the approved answer to question 4 covers both. The name only has to be not blank, as the spec says.
- **Text has no length limit in the database**, because the spec sets none. The indexes reject a very long SKU or serial number (about 2,700 bytes) with error `54000`, so CVRA-17, CVRA-18 and CVRA-20 must set limits in the API.
- **Money is `numeric(12,2)`**, up to 9,999,999,999.99. Quantity is `integer`, up to 2,147,483,647.
- **No timestamps**: no criterion or later story in the spec uses them.
- **Names in `snake_case`**, written in the configuration. The default names, such as `"Products"`, need quotes in every SQL command, which is awkward in PowerShell. A naming package would be one more dependency for two tables.
- **Deleting uses `ClientNoAction`.** With EF's usual options (`Restrict`, `NoAction`), EF throws its own error if the entries are loaded, and the database's error if they aren't. With this one, PostgreSQL always decides, with the same error.

## API contract and data changes
No endpoint changes. `/health` stays the same.

**`products`**

| Column | Type | Null | Property |
|---|---|---|---|
| `id` | `integer`, identity | No | `Id` |
| `sku` | `text` | No | `Sku` |
| `name` | `text` | No | `Name` |
| `description` | `text` | Yes | `Description` |
| `sku_key` | `text`, generated from `sku` | Yes | None in the class ("shadow property" `SkuKey`) |

**`inventory_entries`**

| Column | Type | Null | Property |
|---|---|---|---|
| `id` | `integer`, identity | No | `Id` |
| `product_id` | `integer` | No | `ProductId` |
| `quantity` | `integer` | No | `Quantity` |
| `cost`, `price` | `numeric(12,2)` | No | `Cost`, `Price` |
| `expiry_date` | `date` | Yes | `ExpiryDate` (`DateOnly?`) |
| `serial_number` | `text` | Yes | `SerialNumber` |
| `location` | `text` | Yes | `Location` |
| `serial_number_key` | `text`, generated from `serial_number` | Yes | None in the class (`SerialNumberKey`) |

**Constraints.** Later stories turn these names into messages, so they are part of the contract.

| Name | Rule | Error code |
|---|---|---|
| `pk_products`, `pk_inventory_entries` | Primary keys | `23505` |
| `ux_products_sku` | SKU unique, ignoring case | `23505` |
| `ck_products_sku` | Not blank, no spaces at the start or end | `23514` |
| `ck_products_name` | Not blank | `23514` |
| `fk_inventory_entries_product` | The product exists, and a product with entries can't be deleted | `23503` |
| `ux_inventory_entries_product_serial_number` | Serial number unique in the product, ignoring case | `23505` |
| `ck_inventory_entries_quantity`, `_cost`, `_price` | 0 or more | `23514` |
| `ck_inventory_entries_serial_number` | Not blank, no spaces at the start or end | `23514` |
| `ck_inventory_entries_serial_number_quantity` | With a serial number, the quantity is 0 or 1 | `23514` |

A missing required value gives `23502` with the column name.

## Backend / deploy tasks
All tasks go to backend-dev. Save files as UTF-8 without BOM, with LF. Use the code blocks exactly.

| # | File | Action | For |
|---|---|---|---|
| 1 | `dotnet-tools.json` | Create | AC8, AC9 |
| 2 | `backend/src/Convra.Api/Convra.Api.csproj` | Add packages | All |
| 3 | `backend/src/Convra.Api/Data/` | Create the entities and the context | AC1 to AC7 |
| 4 | `backend/src/Convra.Api/Database.cs` | Register the context | AC11, AC12 |
| 5 | `backend/src/Convra.Api/Data/Migrations/` | Generate | AC8, AC10 |
| 6 | `backend/tests/Convra.Api.IntegrationTests/` | Edit and create | AC13 |
| 7 | `backend/README.md`, `README.md` | Edit | AC14 |

### 1. `dotnet-tools.json`
```json
{
  "version": 1,
  "isRoot": true,
  "tools": {
    "dotnet-ef": {
      "version": "10.0.16",
      "commands": [
        "dotnet-ef"
      ],
      "rollForward": false
    }
  }
}
```

### 2. Packages
```xml
<PackageReference Include="Microsoft.EntityFrameworkCore.Design" Version="10.0.16" PrivateAssets="all" />
<PackageReference Include="Microsoft.EntityFrameworkCore.Relational" Version="10.0.16" />
<PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="10.0.4" />
```

- `Design` is only for the tool and isn't published with the API.
- `Relational` is explicit because the Npgsql package brings 10.0.15 to the test projects while `Design` brings 10.0.16 to the API. Without this line, the build gives `MSB3277` warnings.
- Keep `Npgsql` 10.0.4. `Design`, `Relational` and `dotnet-ef` must always have the same version.

### 3. `Data/`
`Product.cs` and `InventoryEntry.cs`: `public sealed` classes in the namespace `Convra.Api.Data`, with the properties in the tables above.
- `Id` is `int` with a private setter.
- `Sku`, `Name`, `Quantity`, `Cost` and `Price` are `required`. Optional ones are nullable.
- `Product` also has `public List<InventoryEntry> Entries { get; } = [];`. `InventoryEntry` has no `Product` property.
- Summary of `InventoryEntry`: "A batch: a quantity received together, with one cost, price, expiry date and location." Summary of `Cost` and `Price`: "Per unit, with 2 decimals. PostgreSQL rounds any others."

`ConvraDbContext.cs`:

```csharp
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Convra.Api.Data;

/// <summary>The tables and their rules. PostgreSQL enforces them, also for writes that don't use the API.</summary>
public sealed class ConvraDbContext(DbContextOptions<ConvraDbContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();

    public DbSet<InventoryEntry> InventoryEntries => Set<InventoryEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Product>(Configure);
        modelBuilder.Entity<InventoryEntry>(Configure);
    }

    private static void Configure(EntityTypeBuilder<Product> product)
    {
        product.ToTable("products", table =>
        {
            table.HasCheckConstraint("ck_products_sku", IsTrimmed("sku"));
            table.HasCheckConstraint("ck_products_name", """name COLLATE "pg_c_utf8" ~ '\S'""");
        });
        product.HasKey(p => p.Id).HasName("pk_products");
        product.Property(p => p.Id).HasColumnName("id");
        product.Property(p => p.Sku).HasColumnName("sku");
        product.Property(p => p.Name).HasColumnName("name");
        product.Property(p => p.Description).HasColumnName("description");

        product.Property<string>("SkuKey").HasColumnName("sku_key")
            .HasComputedColumnSql(IgnoringCase("sku"), stored: true).UseCollation("C");
        product.HasIndex("SkuKey").IsUnique().HasDatabaseName("ux_products_sku");

        // PostgreSQL rejects deleting a product with entries. The other options make EF Core act
        // first when the entries are loaded, so the same mistake would give a different error.
        product.HasMany(p => p.Entries).WithOne().HasForeignKey(e => e.ProductId)
            .OnDelete(DeleteBehavior.ClientNoAction).HasConstraintName("fk_inventory_entries_product");
    }

    private static void Configure(EntityTypeBuilder<InventoryEntry> entry)
    {
        entry.ToTable("inventory_entries", table =>
        {
            table.HasCheckConstraint("ck_inventory_entries_quantity", "quantity >= 0");
            table.HasCheckConstraint("ck_inventory_entries_cost", "cost >= 0");
            table.HasCheckConstraint("ck_inventory_entries_price", "price >= 0");
            table.HasCheckConstraint("ck_inventory_entries_serial_number", IsTrimmed("serial_number"));
            table.HasCheckConstraint(
                "ck_inventory_entries_serial_number_quantity", "serial_number IS NULL OR quantity <= 1");
        });
        entry.HasKey(e => e.Id).HasName("pk_inventory_entries");
        entry.Property(e => e.Id).HasColumnName("id");
        entry.Property(e => e.ProductId).HasColumnName("product_id");
        entry.Property(e => e.Quantity).HasColumnName("quantity");
        entry.Property(e => e.Cost).HasColumnName("cost").HasPrecision(12, 2);
        entry.Property(e => e.Price).HasColumnName("price").HasPrecision(12, 2);
        entry.Property(e => e.ExpiryDate).HasColumnName("expiry_date");
        entry.Property(e => e.SerialNumber).HasColumnName("serial_number");
        entry.Property(e => e.Location).HasColumnName("location");

        entry.Property<string?>("SerialNumberKey").HasColumnName("serial_number_key")
            .HasComputedColumnSql(IgnoringCase("serial_number"), stored: true).UseCollation("C");
        entry.HasIndex("ProductId", "SerialNumberKey").IsUnique()
            .HasDatabaseName("ux_inventory_entries_product_serial_number");
    }

    // pg_c_utf8 is part of PostgreSQL, so these rules don't depend on the server's language, and
    // \s means the same characters as string.Trim() in .NET, including the no-break space.
    private static string IsTrimmed(string column) => $"""{column} COLLATE "pg_c_utf8" ~ '^\S(.*\S)?$'""";

    private static string IgnoringCase(string column) => $"""lower({column} COLLATE "pg_c_utf8")""";
}
```

### 4. `Database.cs`
Add `using Convra.Api.Data;` and `using Microsoft.EntityFrameworkCore;`. After `AddSingleton`, add:

```csharp
        services.AddDbContext<ConvraDbContext>((provider, options) =>
            options.UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>()));
```

`Program.cs` doesn't change.

### 5. Migration
From the repository root, with a `.env`:

```
dotnet tool restore
dotnet restore backend
dotnet ef migrations add CreateProductsAndInventoryEntries --project backend/src/Convra.Api -o Data/Migrations
dotnet format backend/Convra.slnx
```

The last command is needed: EF writes a BOM and a block namespace, which fail the format check and give an `IDE0161` build warning. Don't edit the three generated files by hand. Check that the names match the tables above.

### 6. Integration tests
**`DatabaseFixture.cs`** migrates its database once, for all test classes. Existing tests don't change. Add the needed `using` lines, replace `InitializeAsync` and add the other members:

```csharp
    // Not Container.GetConnectionString(), which doesn't escape the password.
    public string ConnectionString => new NpgsqlConnectionStringBuilder
    {
        Host = "127.0.0.1",
        Port = Container.GetMappedPublicPort(5432),
        Database = "convra",
        Username = "convra",
        Password = Password,
    }.ConnectionString;

    public async ValueTask InitializeAsync()
    {
        await Container.StartAsync();
        using var api = CreateApi();
        using var scope = api.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ConvraDbContext>().Database.MigrateAsync();
    }

    /// <summary>The API connected to this server, by default to the database that has the tables.</summary>
    public ApiFactory CreateApi(string name = "convra") =>
        new(settings: [("POSTGRES_PASSWORD", Password), ("POSTGRES_PORT", Port), ("POSTGRES_DB", name)]);

    /// <summary>Deletes all the data. Call it before each test that saves or lists data.</summary>
    public Task ResetAsync() => ExecuteAsync("TRUNCATE products RESTART IDENTITY CASCADE");

    /// <summary>Creates a database without tables and returns its name.</summary>
    public async Task<string> CreateEmptyDatabaseAsync()
    {
        var name = $"test_{Guid.NewGuid():N}";
        await ExecuteAsync($"CREATE DATABASE {name}");
        return name;
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
```

Both new classes use `[Collection(ApiCollection.Name)]`, so tests run one at a time.

**`DataModelTests.cs`** calls `ResetAsync` before each test (`IAsyncLifetime`), and uses a new context to read back, so values come from the database.

| Test | Checks |
|---|---|
| `Product_ReadsBackAsSaved` | With and without a description, and the SKU `Ab-1` keeps its case |
| `Entries_ReadBackAsSaved` | Two entries of one product with different values in every field, including a past date, and one with only the required fields and 0 in all three |
| `Database_Rejects`, one case per rule | Starts with two products (`ab-1`, `cd-2`) and an entry of the first with serial number `sn-1` and quantity 1. Sends SQL, and expects a `PostgresException` with the exact code and constraint or column name, and all the data unchanged |
| `Database_AcceptsTheSameSerialNumberInAnotherProduct_AndManyEntriesWithout` | The accepted half of AC5 |
| `DeletingAProductWithEntries_IsRejected`, with the entries loaded and not loaded | Through EF. Both give `DbUpdateException` with `fk_inventory_entries_product` inside, and the entry stays |
| `DeletingAProductWithoutEntries_Works` | The accepted half of AC6 |

Cases of `Database_Rejects`:
- SKU: missing, empty, a tab, a space at the start, a line break at the end, a no-break space at the end, `ab-1`, `AB-1`.
- Name: missing, and only a space and a tab.
- Entry: product 9; -1, -0.01 and -0.01 in each field, both in `INSERT` and `UPDATE`; quantity 2 with a serial number; blank serial number; `SN-1` in the same product.
- `DELETE` of the product with an entry.

**`MigrationTests.cs`**

| Test | Checks |
|---|---|
| `Migrations_CreateTheTables_AndCanRunAgain` | On an empty database, `MigrateAsync` twice gives two tables and nothing pending |
| `Migrations_IncludeEveryModelChange` | `Database.HasPendingModelChanges()` is false |
| `StartingTheApi_DoesNotCreateTables` | On an empty database, `/health` is 200 and there are still no tables |
| `EfCore_UsesTheExistingDataSource` | Starts the API without a password, replaces the `NpgsqlDataSource` with one whose `ApplicationName` is known (`ConfigureTestServices`), and reads that name with `current_setting('application_name')` through EF. A second connection would fail |

### 7. READMEs
**`README.md`:** add this row at the end of "Repository layout":

```markdown
| `dotnet-tools.json` | Version of the database migration tool |
```

**`backend/README.md`:**
- First table: `tests/Convra.Api.IntegrationTests` has "Tests of the endpoints and the database". Add `src/Convra.Api/Data` with "Tables, rules and migrations".
- "Database": add this at the end of the section, just before "Commands":

````markdown
### Tables

The API doesn't create or change tables. Apply the migrations yourself after you create or reset the database, and after you get code with a new migration. The database must be running. On Windows, stop the API first, because it locks the files that the command builds.

| Task | Command |
|---|---|
| Install the tool and the packages, once per clone and after their versions change | `dotnet tool restore`, then `dotnet restore backend` |
| Apply the migrations | `dotnet ef database update --project backend/src/Convra.Api` |
| Add a migration, after changing the model | `dotnet ef migrations add <Name> --project backend/src/Convra.Api`, then `dotnet format backend/Convra.slnx` |

The commands use the same settings as the API, including `.env`. The first time, the log shows a `fail:` line about `__EFMigrationsHistory`, because that table doesn't exist yet. The command worked if it ends with "Done.".

Don't change a migration that is already in develop; add another one. If you change the model without adding a migration, the tests fail with a message that says so.
````

- "Commands": the tests apply the migrations to their own temporary database.

## Frontend tasks
None. frontend-dev is not needed.

## Test strategy
| Criteria | Automated | Tester or human |
|---|---|---|
| AC1 | `Product_ReadsBackAsSaved`, `Database_Rejects` | - |
| AC2 | `Database_Rejects`, `Product_ReadsBackAsSaved` | - |
| AC3 | `Entries_ReadBackAsSaved` | - |
| AC4 | `Database_Rejects` | - |
| AC5 | `Database_Rejects`, `Database_AcceptsTheSameSerialNumber...` | - |
| AC6 | `Database_Rejects`, both `DeletingAProduct...` tests | - |
| AC7 | `Database_Rejects`, `Entries_ReadBackAsSaved` for 0 | - |
| AC8 | `Migrations_CreateTheTables_AndCanRunAgain` | Tester: the documented command, twice, on the Compose database after `down -v`; compare `\d products` and `\d inventory_entries` with this plan |
| AC9 | - | Tester: another port in `.env`; then no `.env`, and an empty password. Human: Windows |
| AC10 | `Migrations_IncludeEveryModelChange` | Tester: `dotnet ef migrations has-pending-model-changes --project backend/src/Convra.Api` |
| AC11 | `StartingTheApi_DoesNotCreateTables` | - |
| AC12 | `EfCore_UsesTheExistingDataSource` | Reviewer: no other connection string in the code |
| AC13 | All of them | Tester: tests, build without warnings, and format check |
| AC14 | - | Tester: follow the README in a fresh clone |

**Human check on Windows, before the merge**, in PowerShell from the repository root, with your own port in `.env`, the database running and the API stopped:
1. `dotnet tool restore`, then `dotnet restore backend`
2. `dotnet ef database update --project backend/src/Convra.Api`, twice. Both end with "Done.", and the second says that the database is already up to date.
3. `docker compose exec database psql -U convra -c "\dt"` lists `products` and `inventory_entries`.
4. `dotnet format backend/Convra.slnx --verify-no-changes` reports nothing.

## Rules for later stories
| Story | Rule |
|---|---|
| CVRA-17, CVRA-18, CVRA-20 | Turn the constraint names above into messages. Checking first in the API isn't enough when two people save at once |
| CVRA-17, CVRA-18, CVRA-20 | Trim text, save empty optional text as null, and set maximum lengths. CVRA-20 also rejects more than 2 decimals and amounts above the maximum |
| Any that finds a product by exact SKU | Compare `EF.Property<string>(p, "SkuKey")` with the lowercase value (`ToLowerInvariant()`), which uses the index |
| CVRA-19 | Turn `fk_inventory_entries_product` into the message. Delete an entry with `Remove` on the context, not by taking it out of `Product.Entries`, which EF rejects |
| CVRA-25 | Apply migrations before the rollout. The published API doesn't contain the tool, so use a migration bundle or similar |
| All backend stories | In tests, use `DatabaseFixture.CreateApi()`, and `ResetAsync()` before each test that uses data |

## Correction during implementation
Found on 2026-12-27, before any code was committed. Only the documented steps change, not the design. The project's coordinator, a Claude session, decided to go ahead with it. The human approved the plan before this correction and hasn't approved the correction itself; they can still change it in the PR.
- **`dotnet restore backend` was missing.** In a fresh clone, `dotnet ef` fails with `NETSDK1004`, because it reads the project before it restores the packages. The prototype missed this. The step was added to section 5, the README text and the Windows check.
- **"Tables" goes at the end of "Database"** in `backend/README.md`. In the first position, the paragraphs about the port and the password would have fallen under "Tables".

## Risks
- **A broken or missing migration fails every integration test**, including `/health`, because the fixture migrates first. The message names the cause.
- **`NaN` passes "0 or more"** in PostgreSQL and .NET's `decimal` can't read it. Only hand-written SQL could save it, because the API can't produce it. Accepted.
- **Case rules for unusual letters** can differ slightly between PostgreSQL and .NET. The database decides.
- **Environment variables win over `.env`:** if the shell has `POSTGRES_*` variables, or `ASPNETCORE_ENVIRONMENT` with a value other than `Development`, the tool follows them, like the API.

## Checked
On 2026-12-27, in the throwaway copy:
- The 13 existing tests passed before the change. With it, all 46 passed: the 13, the new ones above, and one temporary test of searching and changing a SKU through `SkuKey`.
- Build without warnings, format check clean after `dotnet format` (also with the CRLF files that Windows would generate), and no packages with known vulnerabilities.
- With port 15432 in `.env` and no other setting, the tool created the tables with the names above. A second run changed nothing. Without `.env`, or with an empty password, it stopped with the `POSTGRES_PASSWORD` message.
- EF's check detected a changed check constraint, generated column and index name.
- The comparison of case options, the spaces, the error codes and the delete options, against PostgreSQL 18.
- The published API doesn't include the `Design` package.

Not checked: PowerShell, Visual Studio, file locking on Windows, and the migration bundle.
