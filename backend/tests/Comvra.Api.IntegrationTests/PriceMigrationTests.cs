using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

/// <summary>
/// The migration that moves the price from the entries to the product. It uses SQL for the data,
/// because the model no longer has the old column.
/// </summary>
[Collection(ApiCollection.Name)]
public class PriceMigrationTests(DatabaseFixture database)
{
    private const string Before = "CreateProductsAndInventoryEntries";
    private const string After = "MovePriceToProducts";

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
            await MigrateAsync(api, After);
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

    // Every value except the price.
    private static Task<List<string>> ReadProductsAsync(ApiFactory api) =>
        ReadAsync(api, "SELECT (to_jsonb(p) - 'price')::text FROM products p ORDER BY id");

    private static Task<List<string>> ReadEntriesAsync(ApiFactory api) =>
        ReadAsync(api, "SELECT (to_jsonb(e) - 'price')::text FROM inventory_entries e ORDER BY id");
}
