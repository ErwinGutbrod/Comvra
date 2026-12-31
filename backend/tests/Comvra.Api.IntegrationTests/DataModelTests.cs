using System.Globalization;
using Comvra.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class DataModelTests(DatabaseFixture database) : IAsyncLifetime
{
    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await database.ResetAsync();

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Theory]
    [InlineData("A description")]
    [InlineData(null)]
    public async Task Product_ReadsBackAsSaved(string? description)
    {
        var id = await SaveAsync(new Product { Sku = "Ab-1", Name = "Drill", Description = description, Measure = "unit" });

        var saved = await ReadAsync(id);
        Assert.Equal("Ab-1", saved.Sku);
        Assert.Equal("Drill", saved.Name);
        Assert.Equal(description, saved.Description);
        Assert.Empty(saved.Entries);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("0.00")]
    [InlineData("0.01")]
    [InlineData("9999999999.99")]
    public async Task APrice_ReadsBackAsSaved(string? price)
    {
        var id = await SaveAsync(new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Measure = "unit",
            Price = price is null ? null : decimal.Parse(price, CultureInfo.InvariantCulture),
        });

        Assert.Equal(price, (await ReadAsync(id)).Price?.ToString(CultureInfo.InvariantCulture));
    }

    [Fact]
    public async Task Entries_ReadBackAsSaved()
    {
        var id = await SaveAsync(new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Measure = "unit",
            Entries =
            {
                new InventoryEntry
                {
                    Quantity = 5,
                    Cost = 1.25m,
                    ExpiryDate = new DateOnly(2020, 2, 29),
                    Location = "Shelf 1",
                },
                new InventoryEntry
                {
                    Quantity = 1,
                    Cost = 9_999_999_999.99m,
                    ExpiryDate = new DateOnly(2030, 12, 31),
                    SerialNumber = "Sn-1",
                    Location = "Shelf 2",
                },
                new InventoryEntry { Quantity = 0, Cost = 0 },
            },
        });

        var saved = (await ReadAsync(id)).Entries
            .OrderByDescending(e => e.Quantity)
            .Select(e => (e.ProductId, e.Quantity, e.Cost, e.ExpiryDate, e.SerialNumber, e.Location));
        (int, decimal, decimal, DateOnly?, string?, string?)[] expected =
        [
            (id, 5, 1.25m, new DateOnly(2020, 2, 29), null, "Shelf 1"),
            (id, 1, 9_999_999_999.99m, new DateOnly(2030, 12, 31), "Sn-1", "Shelf 2"),
            (id, 0, 0m, null, null, null),
        ];
        Assert.Equal(expected, saved);
    }

    [Theory]
    // SKU
    [InlineData("INSERT INTO products (name, measure) VALUES ('Saw', 'unit')", "23502", "sku")]
    [InlineData("INSERT INTO products (sku, name, measure) VALUES ('', 'Saw', 'unit')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name, measure) VALUES (E'\t', 'Saw', 'unit')", "23514", "ck_products_sku")]
    [InlineData("INSERT INTO products (sku, name, measure) VALUES (' ef-3', 'Saw', 'unit')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name, measure) VALUES (E'ef-3\n', 'Saw', 'unit')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name, measure) VALUES (E'ef-3\u00A0', 'Saw', 'unit')", "23514", "ck_products_sku")]
    [InlineData("INSERT INTO products (sku, name, measure) VALUES ('ab-1', 'Saw', 'unit')", "23505", "ux_products_sku")]
    [InlineData("INSERT INTO products (sku, name, measure) VALUES ('AB-1', 'Saw', 'unit')", "23505", "ux_products_sku")]
    // Name
    [InlineData("INSERT INTO products (sku, measure) VALUES ('ef-3', 'unit')", "23502", "name")]
    [InlineData(@"INSERT INTO products (sku, name, measure) VALUES ('ef-3', E' \t', 'unit')", "23514", "ck_products_name")]
    // Price
    [InlineData("INSERT INTO products (sku, name, price, measure) VALUES ('ef-3', 'Saw', -0.01, 'unit')", "23514", "ck_products_price")]
    [InlineData("UPDATE products SET price = -0.01", "23514", "ck_products_price")]
    // Measure of the product
    [InlineData("INSERT INTO products (sku, name) VALUES ('ef-3', 'Saw')", "23502", "measure")]
    [InlineData(
        "INSERT INTO products (sku, name, measure) VALUES ('ef-3', 'Saw', 'liter')", "23514", "ck_products_measure")]
    [InlineData("UPDATE products SET measure = 'liter' WHERE id = 2", "23514", "ck_products_measure")]
    // Measure of a product with entries
    [InlineData("UPDATE products SET measure = 'weight' WHERE id = 1", "23503", "fk_inventory_entries_product")]
    [InlineData("UPDATE products SET measure = 'unit' WHERE id = 3", "23503", "fk_inventory_entries_product")]
    [InlineData(
        "UPDATE inventory_entries SET measure = 'weight' WHERE product_id = 1", "23514", "tr_inventory_entries_measure")]
    [InlineData(
        "WITH p AS (UPDATE products SET measure = 'weight' WHERE id = 1 RETURNING id, measure) " +
        "UPDATE inventory_entries e SET measure = p.measure FROM p WHERE e.product_id = p.id",
        "23514", "tr_inventory_entries_measure")]
    // Entry
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost) VALUES (1, 1, 1)", "23502", "measure")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, 1, 1, 'weight')",
        "23503", "fk_inventory_entries_product")]
    [InlineData(
        "INSERT INTO inventory_entries (quantity, cost, measure) VALUES (1, 1, 'unit')", "23502", "product_id")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, cost, measure) VALUES (1, 1, 'unit')", "23502", "quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, measure) VALUES (1, 1, 'unit')", "23502", "cost")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (9, 1, 1, 'unit')",
        "23503", "fk_inventory_entries_product")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, -1, 1, 'unit')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, 1, -0.01, 'unit')",
        "23514", "ck_inventory_entries_cost")]
    [InlineData("UPDATE inventory_entries SET quantity = -1", "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, 1.5, 1, 'unit')",
        "23514", "ck_inventory_entries_quantity_whole")]
    [InlineData(
        "UPDATE inventory_entries SET quantity = 0.5 WHERE product_id = 1",
        "23514", "ck_inventory_entries_quantity_whole")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, 2147483648, 1, 'unit')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "UPDATE inventory_entries SET quantity = 2147483648 WHERE product_id = 1",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (1, 'NaN', 1, 'unit')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "UPDATE inventory_entries SET quantity = 'NaN' WHERE product_id = 1", "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (3, -0.001, 1, 'weight')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (3, 1000000, 1, 'weight')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "UPDATE inventory_entries SET quantity = 1000000 WHERE product_id = 3",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, measure) VALUES (3, 'NaN', 1, 'weight')",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "UPDATE inventory_entries SET quantity = 'NaN' WHERE product_id = 3", "23514", "ck_inventory_entries_quantity")]
    [InlineData("UPDATE inventory_entries SET cost = -0.01", "23514", "ck_inventory_entries_cost")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number, measure) VALUES (1, 2, 1, 'sn-2', 'unit')",
        "23514", "ck_inventory_entries_serial_number_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number, measure) VALUES (1, 1, 1, ' ', 'unit')",
        "23514", "ck_inventory_entries_serial_number")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number, measure) VALUES (1, 1, 1, 'SN-1', 'unit')",
        "23505", "ux_inventory_entries_product_serial_number")]
    // Delete
    [InlineData("DELETE FROM products WHERE id = 1", "23503", "fk_inventory_entries_product")]
    public async Task Database_Rejects(string sql, string code, string constraintOrColumn)
    {
        await SaveAsync(new Product { Sku = "ab-1", Name = "Drill", Measure = "unit", Entries = { CreateEntry("sn-1") } });
        await SaveAsync(new Product { Sku = "cd-2", Name = "Hammer", Measure = "unit" });
        await SaveAsync(new Product
        {
            Sku = "gh-4",
            Name = "Cheese",
            Measure = "weight",
            Entries = { new InventoryEntry { Quantity = 0, Cost = 1 } },
        });
        var before = await ReadAllDataAsync();

        var error = await Assert.ThrowsAsync<PostgresException>(() => ExecuteScalarAsync(sql));

        Assert.Equal((code, constraintOrColumn), (error.SqlState, error.ConstraintName ?? error.ColumnName));
        Assert.Equal(before, await ReadAllDataAsync());
    }

    [Fact]
    public async Task Database_AcceptsTheSameSerialNumberInAnotherProduct_AndManyEntriesWithout()
    {
        var first = await SaveAsync(new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Measure = "unit",
            Entries = { CreateEntry("sn-1"), CreateEntry(null), CreateEntry(null) },
        });
        var second = await SaveAsync(new Product
        {
            Sku = "cd-2",
            Name = "Hammer",
            Measure = "unit",
            Entries = { CreateEntry("sn-1") },
        });

        Assert.Equal(3, (await ReadAsync(first)).Entries.Count);
        Assert.Equal("sn-1", Assert.Single((await ReadAsync(second)).Entries).SerialNumber);
    }

    [Theory]
    [InlineData("7.35", "7.350")]
    [InlineData("999999.999", "999999.999")]
    // PostgreSQL rounds the other decimals.
    [InlineData("0.3504", "0.350")]
    public async Task Database_AcceptsAWeight_AlsoWithASerialNumber(string quantity, string expected)
    {
        await SaveAsync(new Product { Sku = "ab-1", Name = "Ham", Measure = "weight" });

        Assert.Equal(
            expected,
            await ExecuteScalarAsync(
                $"""
                INSERT INTO inventory_entries (product_id, measure, quantity, cost, serial_number)
                VALUES (1, 'weight', {quantity}, 1, 'sn-1') RETURNING quantity::text
                """));
    }

    [Fact]
    public async Task Database_AcceptsQuantityZeroWithASerialNumber()
    {
        var id = await SaveAsync(new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Measure = "unit",
            Entries = { new InventoryEntry { Quantity = 0, Cost = 1, SerialNumber = "sn-1" } },
        });

        Assert.Equal(0, Assert.Single((await ReadAsync(id)).Entries).Quantity);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task DeletingAProductWithEntries_IsRejected(bool entriesLoaded)
    {
        var id = await SaveAsync(new Product { Sku = "ab-1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(null) } });

        using (var scope = _api.Services.CreateScope())
        {
            var context = GetContext(scope);
            var products = entriesLoaded ? context.Products.Include(p => p.Entries) : context.Products.AsQueryable();
            context.Remove(await products.SingleAsync(p => p.Id == id, Cancellation));
            var error = await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync(Cancellation));
            var cause = Assert.IsType<PostgresException>(error.InnerException);
            Assert.Equal("fk_inventory_entries_product", cause.ConstraintName);
        }

        Assert.Single((await ReadAsync(id)).Entries);
    }

    [Fact]
    public async Task DeletingAProductWithoutEntries_Works()
    {
        var id = await SaveAsync(new Product { Sku = "ab-1", Name = "Drill", Measure = "unit" });

        using var scope = _api.Services.CreateScope();
        var context = GetContext(scope);
        context.Remove(await context.Products.SingleAsync(p => p.Id == id, Cancellation));
        await context.SaveChangesAsync(Cancellation);

        Assert.Equal(0L, await ExecuteScalarAsync("SELECT count(*) FROM products"));
    }

    private static InventoryEntry CreateEntry(string? serialNumber) =>
        new() { Quantity = 1, Cost = 1, SerialNumber = serialNumber };

    private static ComvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ComvraDbContext>();

    private async Task<int> SaveAsync(Product product)
    {
        using var scope = _api.Services.CreateScope();
        var context = GetContext(scope);
        context.Add(product);
        await context.SaveChangesAsync(Cancellation);
        return product.Id;
    }

    // A new context, so the values come from the database.
    private async Task<Product> ReadAsync(int id)
    {
        using var scope = _api.Services.CreateScope();
        return await GetContext(scope).Products.Include(p => p.Entries).SingleAsync(p => p.Id == id, Cancellation);
    }

    private async Task<object?> ReadAllDataAsync()
    {
        var data = await ExecuteScalarAsync(
            """
            SELECT (SELECT json_agg(p ORDER BY id) FROM products p)::text
                || (SELECT json_agg(e ORDER BY id) FROM inventory_entries e)::text
            """);
        Assert.IsType<string>(data);
        return data;
    }

    private async Task<object?> ExecuteScalarAsync(string sql)
    {
        await using var command = _api.Services.GetRequiredService<NpgsqlDataSource>().CreateCommand(sql);
        return await command.ExecuteScalarAsync(Cancellation);
    }
}
