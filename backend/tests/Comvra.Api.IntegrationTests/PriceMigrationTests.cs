using Comvra.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Comvra.Api.IntegrationTests;

/// <summary>
/// The migration that moves the price from the entries to the product. It uses SQL for the data,
/// because the model no longer has the old column.
/// </summary>
[Collection(ApiCollection.Name)]
public class PriceMigrationTests(DatabaseFixture database)
{
    private const string Before = "CreateProductsAndInventoryEntries";

    // The products and entries of the rule's table. The ids of the entries give their order.
    private const string Data =
        """
        INSERT INTO products (sku, name, description) VALUES
            ('NONE', 'No entries', 'Big'),
            ('ZERO', 'Only a price of 0', NULL),
            ('LAST', 'Both with stock', NULL),
            ('STOCK', 'The newer one is used up', NULL),
            ('USED', 'Only used up', NULL),
            ('ZERO-STOCK', 'With stock, but a price of 0', NULL),
            ('MAX', 'The highest price', NULL);
        INSERT INTO inventory_entries
            (product_id, quantity, cost, price, expiry_date, serial_number, location) VALUES
            (2, 5, 1, 0, NULL, NULL, NULL),
            (2, 0, 1, 0, NULL, NULL, NULL),
            (3, 5, 1.25, 200, '2026-12-31', NULL, 'Shelf A'),
            (4, 5, 1, 100, NULL, NULL, NULL),
            (3, 1, 1.50, 150, '2026-01-31', 'Sn-1', NULL),
            (4, 0, 1, 120, NULL, NULL, NULL),
            (5, 0, 1, 90, NULL, NULL, NULL),
            (5, 0, 1, 100, NULL, NULL, NULL),
            (6, 5, 1, 0, NULL, NULL, NULL),
            (6, 0, 1, 100, NULL, NULL, NULL),
            (7, 1, 9999999999.99, 9999999999.99, NULL, NULL, NULL);
        """;

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task ThePrice_MovesToTheProduct_AndBack()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        await MigrateAsync(api, Before);
        var oldTables = await ReadTablesAsync(api);
        await ReadAsync(api, Data);
        var products = await ReadProductsAsync(api);
        var entries = await ReadEntriesAsync(api);
        Assert.Equal((7, 11), (products.Count, entries.Count));

        // The second time, it does nothing.
        for (var run = 1; run <= 2; run++)
        {
            await MigrateAsync(api);
            Assert.Equal(
                [
                    "NONE: no price",
                    "ZERO: no price",
                    "LAST: 150.00",
                    "STOCK: 100.00",
                    "USED: 100.00",
                    "ZERO-STOCK: 100.00",
                    "MAX: 9999999999.99",
                ],
                await ReadAsync(api, "SELECT sku || ': ' || COALESCE(price::text, 'no price') FROM products ORDER BY id"));
            Assert.Equal(products, await ReadProductsAsync(api));
            Assert.Equal(entries, await ReadEntriesAsync(api));
        }

        var newTables = await ReadTablesAsync(api);
        Assert.Equal(
            [
                "inventory_entries ck_inventory_entries_price CHECK ((price >= (0)::numeric))",
                "inventory_entries.price numeric(12,2) NOT NULL",
            ],
            oldTables.Except(newTables));
        Assert.Equal(
            ["products ck_products_price CHECK ((price >= (0)::numeric))", "products.price numeric(12,2)"],
            newTables.Except(oldTables));

        await MigrateAsync(api, Before);
        Assert.Equal(
            [
                "1: 0.00",
                "2: 0.00",
                "3: 150.00",
                "4: 100.00",
                "5: 150.00",
                "6: 100.00",
                "7: 100.00",
                "8: 100.00",
                "9: 100.00",
                "10: 100.00",
                "11: 9999999999.99",
            ],
            await ReadAsync(api, "SELECT id || ': ' || price FROM inventory_entries ORDER BY id"));
        Assert.Equal(products, await ReadProductsAsync(api));
        Assert.Equal(entries, await ReadEntriesAsync(api));
        // Also without a default for the price that was added again.
        Assert.Equal(oldTables, await ReadTablesAsync(api));
    }

    private static async Task MigrateAsync(ApiFactory api, string? migration = null)
    {
        using var scope = api.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ComvraDbContext>().Database
            .MigrateAsync(migration, Cancellation);
    }

    // Every value except the price.
    private static Task<List<string>> ReadProductsAsync(ApiFactory api) =>
        ReadAsync(api, "SELECT (to_jsonb(p) - 'price')::text FROM products p ORDER BY id");

    private static Task<List<string>> ReadEntriesAsync(ApiFactory api) =>
        ReadAsync(api, "SELECT (to_jsonb(e) - 'price')::text FROM inventory_entries e ORDER BY id");

    /// <summary>
    /// Every column, with its type and default, and every constraint. The order of the columns doesn't count.
    /// </summary>
    private static Task<List<string>> ReadTablesAsync(ApiFactory api) =>
        ReadAsync(
            api,
            """
            SELECT line COLLATE "C" FROM (
                SELECT concat(
                    a.attrelid::regclass, '.', a.attname, ' ', format_type(a.atttypid, a.atttypmod),
                    CASE WHEN a.attnotnull THEN ' NOT NULL' END,
                    ' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid)) AS line
                FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
                WHERE a.attrelid IN ('products'::regclass, 'inventory_entries'::regclass)
                    AND a.attnum > 0 AND NOT a.attisdropped
                UNION ALL
                SELECT concat(conrelid::regclass, ' ', conname, ' ', pg_get_constraintdef(oid)) FROM pg_constraint
                WHERE conrelid IN ('products'::regclass, 'inventory_entries'::regclass)
                    -- NOT NULL is already in the columns.
                    AND contype <> 'n')
            ORDER BY 1
            """);

    private static async Task<List<string>> ReadAsync(ApiFactory api, string sql)
    {
        await using var command = api.Services.GetRequiredService<NpgsqlDataSource>().CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(Cancellation);
        var lines = new List<string>();
        while (await reader.ReadAsync(Cancellation))
        {
            lines.Add(reader.GetString(0));
        }

        return lines;
    }
}
