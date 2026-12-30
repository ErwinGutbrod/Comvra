# Backend

The COMVRA API: .NET 10 projects, their tests, and database access and migrations for PostgreSQL.

| Path | Contents |
|---|---|
| `src/Comvra.Api` | The API |
| `src/Comvra.Api/Data` | Tables, rules and migrations |
| `tests/Comvra.Api.UnitTests` | Tests of business rules and validation |
| `tests/Comvra.Api.IntegrationTests` | Tests of the endpoints and the database |
| `Directory.Build.props` | Build settings shared by every project |

## Requirements

- A .NET 10 SDK, and access to nuget.org the first time you build.
- Docker with Compose, for the database and the tests, and access to Docker Hub the first time. On Windows, use Docker Desktop.

## Database

PostgreSQL 18 runs in Docker. Run these commands from the repository root; they work in PowerShell and Linux.

| Task | Command |
|---|---|
| Create `.env`, once | `cp .env.example .env`, then replace the password in `.env` |
| Start | `docker compose up -d --wait` |
| Stop, keeping the data | `docker compose down` |
| Reset, **deleting all the data** | `docker compose down -v` |

If the [full app](../README.md#run-the-full-app) is running, use its own stop and reset commands: these leave its API and web app running.

Use only letters and digits in the password, because Compose and the API read other characters differently.

**Change the port**, for example because another PostgreSQL uses 5432: edit `POSTGRES_PORT` in `.env`, writing only the number, then run the start command and restart the API.

**Change the password:** PostgreSQL reads `POSTGRES_PASSWORD` only when it creates the database, so editing `.env` is not enough. Either reset the database, or keep the data this way:

1. With the database running, run `docker compose exec database psql -U comvra -c "ALTER USER comvra PASSWORD 'NewPassword'"`, with your new password.
2. Put the same password in `.env` and restart the API.

If you use the full app, also run [its start command](../README.md#run-the-full-app) again, in both cases.

After the database restarts, the first `/health` request can still answer "Unhealthy", because the API finds that its old connection is closed. Repeat it: it is correct after some seconds at most. The same can happen to the inventory list: press "Probar de nuevo".

### Tables

The API doesn't create or change tables. The [full app](../README.md#run-the-full-app) applies the missing migrations each time you run its start command, also to your development data, because it is the same database. The [local cluster](../deploy/README.md) has its own database, and its own command that creates and updates the tables.

For daily development, apply the migrations yourself after you create or reset the database, and after you get code with a new migration. The database must be running. On Windows, stop the API first, because it locks the files that the command builds.

| Task | Command |
|---|---|
| Install the tool and the packages, once per clone and after their versions change | `dotnet tool restore`, then `dotnet restore backend` |
| Apply the migrations | `dotnet ef database update --project backend/src/Comvra.Api` |
| Add a migration, after changing the model | `dotnet ef migrations add <Name> --project backend/src/Comvra.Api`, then `dotnet format backend/Comvra.slnx` |

The commands use the same settings as the API, including `.env`. The first time, the log shows a `fail:` line about `__EFMigrationsHistory`, because that table doesn't exist yet. The command worked if it ends with "Done.".

To add example data, with the migrations applied, run this command:

```
docker compose exec database psql -U comvra -c "WITH p AS (INSERT INTO products (sku, name, description, price) VALUES ('DEMO-1', 'Paracetamol 500 mg', 'Box of 20 tablets', 2.50), ('DEMO-2', 'Digital thermometer', NULL, NULL) ON CONFLICT DO NOTHING RETURNING id, sku) INSERT INTO inventory_entries (product_id, quantity, cost, expiry_date, serial_number, location) SELECT p.id, e.* FROM p CROSS JOIN (VALUES (100, 1.25, CURRENT_DATE + 365, NULL, 'Shelf A'), (40, 1.10, CURRENT_DATE + 30, NULL, 'Shelf B'), (1, 1234.50, NULL, 'SN-0001', NULL)) AS e WHERE p.sku = 'DEMO-1'"
```

It prints `INSERT 0 3` and adds a product with a price and 3 entries, and a product without a price or entries. Running it again prints `INSERT 0 0` and adds nothing.

Don't change a migration that is already in develop; add another one. If you change the model without adding a migration, the tests fail with a message that says so.

### Keep the prices of the entries

The migration `MovePriceToProducts`, of CVRA-35, gives each product one price and **deletes the price of each entry**. The price of the product is that of its last entry added, first among those with stock, and never 0. Without one, the product has no price.

The start command of the full app also runs it. So if you want to keep the old prices, follow these steps **before** you apply the migration or start the full app with this version. The database must be running, and nobody must be changing data. Run the commands from the repository root; they work in PowerShell and Linux.

1. See the products whose entries have different prices. After the migration, check the price of these products:

   ```
   docker compose exec database psql -U comvra -c "SELECT p.sku, p.name, string_agg(e.price || ' x ' || e.quantity, ', ' ORDER BY e.id) AS prices FROM products p JOIN inventory_entries e ON e.product_id = p.id GROUP BY p.id HAVING count(DISTINCT e.price) > 1 ORDER BY p.name"
   ```

2. Copy the database inside its container:

   ```
   docker compose exec database pg_dump -U comvra -d comvra --format custom --file /tmp/comvra.dump
   ```

3. Take the copy out, next to the repository and not inside it, so that it can't be committed:

   ```
   docker compose cp database:/tmp/comvra.dump ../comvra-before-prices.dump
   ```

4. Check the copy. The list must have 3 lines with "TABLE DATA":

   ```
   docker compose exec database pg_restore --list /tmp/comvra.dump
   ```

Never write the copy with `>`: Windows PowerShell changes the bytes, and the copy can't be read.

**To go back to the old code,** first stop the API and undo the migration, from a version that has it. To stop the API of the full app and leave the database running, use its command in [Run the full app](../README.md#run-the-full-app).

```
dotnet ef database update CreateProductsAndInventoryEntries --project backend/src/Comvra.Api
```

If you have only Docker, use these commands instead. The first one builds the image from the code that you have now, which must still be the version with the migration:

```
docker compose --profile app build migrations
docker compose --profile app run --rm migrations CreateProductsAndInventoryEntries
```

Every entry then has the price of its product, or 0 if the product has none. The old prices don't come back. **A product without entries loses its price,** because it has nowhere to keep it. A price of 0 and no price become the same: if you apply the migration again, both products have no price.

**To recover the old prices,** stop the API and recover the copy. **This replaces all the data with that of the copy:**

```
docker compose cp ../comvra-before-prices.dump database:/tmp/comvra.dump
docker compose exec database pg_restore -U comvra -d comvra --clean --if-exists --single-transaction --exit-on-error /tmp/comvra.dump
```

The copy has the old tables, so then start the old code. This version would run the migration again.

These commands are for the database of daily development and the full app. The [local cluster](../deploy/README.md) has another one, and they don't copy it.

## Commands

Run them from the repository root.

| Task | Command |
|---|---|
| Start | `dotnet run --project backend/src/Comvra.Api` |
| Test | `dotnet test backend` |
| Test with coverage | `dotnet test backend -p:CollectCoverage=true` |
| Check lint and format | `dotnet format backend/Comvra.slnx --verify-no-changes` |
| Fix format | `dotnet format backend/Comvra.slnx` |

The tests need Docker running. They start their own temporary database, apply the migrations to it, and never use `.env`, the `POSTGRES_*` variables of your shell or the development data.

### Visual Studio

You need a version that supports .NET 10 (Visual Studio 2026 or later) with the "ASP.NET and web development" workload. Open `backend/Comvra.slnx` and press Run. The API starts at the same address as with the start command. No browser page opens; go to one of the addresses below.

## Endpoints

| Address | Response |
|---|---|
| `http://localhost:5080/health` | 200 `{"status":"Healthy","checks":{"database":"Healthy"}}` when the database answers a query |
| | 503 `{"status":"Unhealthy","checks":{"database":"Unhealthy"}}` after any failure, or no answer in 2 seconds |
| `http://localhost:5080/alive` | 200 `Healthy`, as plain text, when the API is running. It doesn't check the database |
| `http://localhost:5080/products` | 200 with a page of products, with their price and total quantity, by name |
| `POST http://localhost:5080/products` | 201 with the saved product |
| | 400 when a value breaks a rule, or the request can't be read |
| | 409 when a product has the same SKU, ignoring case |
| `http://localhost:5080/products/{productId}` | 200 with the product, its price and its total quantity |
| | 404 when the product doesn't exist |
| `PUT http://localhost:5080/products/{productId}` | 200 with the saved product |
| | 400 when a value breaks a rule, or the request can't be read |
| | 404 when the product doesn't exist |
| | 409 when another product has the same SKU, ignoring case |
| `DELETE http://localhost:5080/products/{productId}` | 204 without a body when the product was deleted |
| | 404 when the product doesn't exist |
| | 409 when the product has inventory entries |
| `http://localhost:5080/products/{productId}/entries` | 200 with a page of the product's entries, the soonest expiry date first |
| | 404 when the product doesn't exist |
| `POST http://localhost:5080/products/{productId}/entries` | 201 with the saved entry |
| | 400 when a value breaks a rule, or the request can't be read |
| | 404 when the product doesn't exist |
| | 409 when an entry of the product has the same serial number, ignoring case |
| `http://localhost:5080/products/{productId}/entries/{entryId}` | 200 with the entry |
| | 404 when the product doesn't exist or doesn't have the entry |
| `PUT http://localhost:5080/products/{productId}/entries/{entryId}` | 200 with the saved entry |
| | 400 when a value breaks a rule, or the request can't be read |
| | 404 when the product doesn't exist or doesn't have the entry |
| | 409 when another entry of the product has the same serial number, ignoring case |
| `DELETE http://localhost:5080/products/{productId}/entries/{entryId}` | 204 without a body when the entry was deleted |
| | 404 when the product doesn't exist or doesn't have the entry |
| `http://localhost:5080/openapi/v1.json` | The OpenAPI document, in Development only |

The reason for an "Unhealthy" answer is in the API log.

The two lists accept these parameters, for example `/products?page=2&pageSize=50`:

| Parameter | Default | Limits |
|---|---|---|
| `page` | 1 | 1 to 2,147,483,647 |
| `pageSize` | 20 | 1 to 100 |

Both also accept `pageOf`, the id of a product or of an entry, from 1 to 2,147,483,647. The answer is then the page that has it, and `page` is ignored. If it doesn't exist, or the entry is of another product, `page` is used.

Both lists answer with `items`, `totalCount`, which counts the items of all the pages, and `page`, the page of the answer. A page past the end has no items and isn't an error. An invalid parameter gives 400.

### Add or change a product

Send `POST /products` to add a product, or `PUT /products/{productId}` to change one, with the content type `application/json`, for example `{"sku":"AB-1","name":"Drill","description":null,"price":1250.5}`:

| Field | Required | Limits |
|---|---|---|
| `sku` | Yes | At most 50 characters, without line breaks or other control characters |
| `name` | Yes | At most 200 characters, without line breaks or other control characters |
| `description` | No | At most 1,000 characters. Tabs and line breaks are the only control characters allowed |
| `price` | Yes, but it can be null | What the customer pays per unit, from 0 to 9,999,999,999.99, with at most 2 decimals. More decimals are rejected, not rounded. Null is a product without a price, which isn't the same as 0 |

White space at both ends is removed before checking. Blank text is the same as a missing field. The price must be a JSON number: `"5"` is rejected. Most emoji count as 2 characters. Unknown fields are ignored.

`PUT` replaces the four values, so a missing description is saved as null. A missing price is rejected, so that a program that doesn't know about it can't erase it. The entries don't change. The last change wins, without a warning. The values are checked first: wrong values for a product that doesn't exist give 400, not 404.

### Delete a product

Send `DELETE /products/{productId}`, without a body. Only a product without inventory entries can be deleted: entries with quantity 0 also count. **A deleted product can't be recovered.**

### Add, change or delete an entry

Send `POST /products/{productId}/entries` to add an entry, or `PUT /products/{productId}/entries/{entryId}` to change one, with the content type `application/json`, for example `{"quantity":1,"cost":12.5,"expiryDate":"2026-12-31","serialNumber":"SN-1","location":null}`:

| Field | Required | Limits |
|---|---|---|
| `quantity` | Yes | A whole number from 0 to 2,147,483,647. With a serial number, only 0 or 1 |
| `cost` | Yes | Per unit, from 0 to 9,999,999,999.99, with at most 2 decimals. More decimals are rejected, not rounded |
| `expiryDate` | No | `YYYY-MM-DD`, from the year 1900 on |
| `serialNumber` | No | At most 100 characters, without line breaks or other control characters. Unique in the product, ignoring case |
| `location` | No | At most 100 characters, without line breaks or other control characters |

Numbers must be JSON numbers: `"5"` is rejected, and so is a quantity of `1.0`. An empty text isn't a date: send null. Texts and unknown fields follow the rules of products. An entry has no price: it is in the product, and a `price` sent here is ignored.

`PUT` replaces the five values, so a missing optional field is saved as null. The last change wins, without a warning. The values are checked first: wrong values for a product or an entry that doesn't exist give 400, not 404.

To delete an entry, whatever its quantity, send `DELETE /products/{productId}/entries/{entryId}`, without a body. **A deleted entry can't be recovered.**

A 404 has the title "Product not found" or "Entry not found". An entry of another product isn't found. An id that isn't a whole number, or is too large, has the title "Not Found".

### Errors

Errors use the problem details format (`application/problem+json`). A 500 has no details in any environment: the reason is in the API log.

When a 400 or 409 is about specific values, `errors` has a key for each one: the JSON name that the client sent, such as `sku`, or the name of the parameter. When entries block a deletion, the key is `entries`. A request that can't be read, such as malformed JSON, a number as the SKU, a text as the price, a date that doesn't exist, or a `pageOf` that is text or above its maximum, gives 400 without `errors`. Another content type gives 415.

A duplicate SKU leaves `fail:` entries in the log: two when adding a product, and one when changing it. A duplicate serial number does the same, and adding an entry to a product that doesn't exist also leaves two. A deletion blocked by entries leaves one. This is expected: the database is what detects all of them.

## Settings

Set them as environment variables. In Development, the `POSTGRES_*` values can also come from the `.env` file in the repository root; environment variables have priority over it. Restart the API after a change.

| Variable | Default | Purpose |
|---|---|---|
| `URLS` | `http://localhost:5080` | Listening address |
| `Logging__LogLevel__Default` | `Information` | Log level |
| `ASPNETCORE_ENVIRONMENT` | `Development` with the start command and in Visual Studio, `Production` otherwise | Environment |
| `POSTGRES_PASSWORD` | None | Database password. Without it, `/health` is Unhealthy. |
| `POSTGRES_PORT` | `5432` | Database port, for Compose and the API |
| `POSTGRES_HOST` | `127.0.0.1` | Database server, API only |
| `POSTGRES_DB`, `POSTGRES_USER` | `comvra` | Database and user, API only; Compose always uses `comvra` |
| `ENV_FILE` | `../../../.env`, from the project folder | File read in Development. The tests use it to avoid the developer's file. |

- The defaults of `URLS` and the log level are in `src/Comvra.Api/appsettings.json`.
- Use `URLS`, not `ASPNETCORE_URLS`, which has no effect here because `appsettings.json` has priority over it.
- The start command always uses Development. To run as Production, add `--no-launch-profile`.

**In the image of the API**, which the full app and the [local cluster](../deploy/README.md) use:

- `URLS` is `http://+:8080`, and the environment is Production.
- It doesn't read `.env`. Compose reads that file and gives the password to the container. In the cluster, Kubernetes gives it, from a Secret made from that file. The host is `database`, and the port is always 5432.
- The logs of `api` and `migrations` show that `libgssapi_krb5.so.2` can't be loaded. This is expected and does no harm: COMVRA signs in to the database with a password, and doesn't need that library.
