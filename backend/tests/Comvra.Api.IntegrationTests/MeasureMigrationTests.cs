using Npgsql;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

/// <summary>
/// The migration that adds how each product is sold. It uses SQL for the data, because the model no longer
/// has the old tables.
/// </summary>
[Collection(ApiCollection.Name)]
public class MeasureMigrationTests(DatabaseFixture database)
{
    private const string Before = "MovePriceToProducts";
    private const string After = "AddMeasure";

    private const string Data =
        """
        INSERT INTO products (sku, name, description, price) VALUES
            ('NONE', 'No entries', 'Big', NULL),
            ('ZERO', 'A price of 0', NULL, 0),
            ('MAX', 'The highest values', NULL, 9999999999.99);
        INSERT INTO inventory_entries
            (product_id, quantity, cost, expiry_date, serial_number, location) VALUES
            (2, 0, 0, NULL, 'Sn-0', NULL),
            (2, 1, 1.25, '2026-12-31', 'Sn-1', 'Shelf A'),
            (2, 1250, 1, NULL, NULL, NULL),
            (3, 2147483647, 9999999999.99, NULL, NULL, NULL);
        """;

    [Fact]
    public async Task EveryProduct_IsByUnit_AndTheRestStays_AlsoGoingBack()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        await MigrateAsync(api, Before);
        var oldTables = await ReadTablesAsync(api);
        await ReadAsync(api, Data);
        var products = await ReadProductsAsync(api);
        var entries = await ReadEntriesAsync(api);
        Assert.Equal((3, 4), (products.Count, entries.Count));

        // The second time, it does nothing.
        for (var run = 1; run <= 2; run++)
        {
            await MigrateAsync(api, After);
            Assert.Equal(
                ["3 unit", "4 unit"],
                await ReadAsync(
                    api,
                    """
                    SELECT count(*) || ' ' || measure FROM products GROUP BY measure
                    UNION ALL SELECT count(*) || ' ' || measure FROM inventory_entries GROUP BY measure
                    """));
            Assert.Equal(products, await ReadProductsAsync(api));
            Assert.Equal(entries, await ReadEntriesAsync(api));
        }

        // Without a default, so that no program can forget the measure.
        var added = (await ReadTablesAsync(api)).Except(oldTables).ToArray();
        Assert.Contains("products.measure text NOT NULL", added);
        Assert.Contains("inventory_entries.measure text NOT NULL", added);
        Assert.Contains("inventory_entries.quantity numeric(13,3) NOT NULL", added);

        await MigrateAsync(api, Before);
        Assert.Equal(products, await ReadProductsAsync(api));
        Assert.Equal(entries, await ReadEntriesAsync(api));
        Assert.Equal(oldTables, await ReadTablesAsync(api));
    }

    [Fact]
    public async Task GoingBack_WithProductsByWeight_StopsAndChangesNothing()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        await MigrateAsync(api, After);
        // None has entries. The message shows only the first five.
        await ReadAsync(
            api,
            """
            INSERT INTO products (sku, name, measure) VALUES ('U-1', 'Drill', 'unit');
            INSERT INTO products (sku, name, measure) SELECT 'W-' || n, 'Cheese', 'weight' FROM generate_series(1, 6) n;
            """);
        var tables = await ReadTablesAsync(api);
        var products = await ReadProductsAsync(api);

        var error = await Assert.ThrowsAsync<PostgresException>(() => MigrateAsync(api, Before));

        Assert.Equal(
            "Nothing was changed. 6 product(s) are sold by weight, which the old version cannot keep. " +
            "The first ones: W-1, W-2, W-3, W-4, W-5. Delete them, or recover a copy made before.",
            error.MessageText);
        Assert.Equal(tables, await ReadTablesAsync(api));
        Assert.Equal(products, await ReadProductsAsync(api));

        await ReadAsync(api, "DELETE FROM products WHERE measure = 'weight'");
        await MigrateAsync(api, Before);
        Assert.Equal(["U-1"], await ReadAsync(api, "SELECT sku FROM products"));
    }

    // Recovering a copy of the old tables doesn't delete the function.
    [Fact]
    public async Task TheMigration_Works_WhenItsFunctionIsAlreadyThere()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        await MigrateAsync(api, Before);
        await ReadAsync(
            api,
            "CREATE FUNCTION reject_measure_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$");

        await MigrateAsync(api, After);

        await ReadAsync(api, "INSERT INTO products (sku, name, measure) VALUES ('1', 'Drill', 'unit')");
        await ReadAsync(
            api, "INSERT INTO inventory_entries (product_id, measure, quantity, cost) VALUES (1, 'unit', 1, 1)");
        var error = await Assert.ThrowsAsync<PostgresException>(
            () => ReadAsync(api, "UPDATE inventory_entries SET measure = 'weight'"));
        Assert.Equal("tr_inventory_entries_measure", error.ConstraintName);
    }

    // Every value except the measure.
    private static Task<List<string>> ReadProductsAsync(ApiFactory api) =>
        ReadAsync(api, "SELECT (to_jsonb(p) - 'measure')::text FROM products p ORDER BY id");

    // The quantity without the zeros of its new type.
    private static Task<List<string>> ReadEntriesAsync(ApiFactory api) =>
        ReadAsync(
            api,
            """
            SELECT (to_jsonb(e) - 'measure' || jsonb_build_object('quantity', trim_scale(quantity::numeric)))::text
            FROM inventory_entries e ORDER BY id
            """);
}
