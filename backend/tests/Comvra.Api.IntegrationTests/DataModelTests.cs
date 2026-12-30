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
        var id = await SaveAsync(new Product { Sku = "Ab-1", Name = "Drill", Description = description });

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
        (int, int, decimal, DateOnly?, string?, string?)[] expected =
        [
            (id, 5, 1.25m, new DateOnly(2020, 2, 29), null, "Shelf 1"),
            (id, 1, 9_999_999_999.99m, new DateOnly(2030, 12, 31), "Sn-1", "Shelf 2"),
            (id, 0, 0m, null, null, null),
        ];
        Assert.Equal(expected, saved);
    }

    [Theory]
    // SKU
    [InlineData("INSERT INTO products (name) VALUES ('Saw')", "23502", "sku")]
    [InlineData("INSERT INTO products (sku, name) VALUES ('', 'Saw')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name) VALUES (E'\t', 'Saw')", "23514", "ck_products_sku")]
    [InlineData("INSERT INTO products (sku, name) VALUES (' ef-3', 'Saw')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name) VALUES (E'ef-3\n', 'Saw')", "23514", "ck_products_sku")]
    [InlineData(@"INSERT INTO products (sku, name) VALUES (E'ef-3\u00A0', 'Saw')", "23514", "ck_products_sku")]
    [InlineData("INSERT INTO products (sku, name) VALUES ('ab-1', 'Saw')", "23505", "ux_products_sku")]
    [InlineData("INSERT INTO products (sku, name) VALUES ('AB-1', 'Saw')", "23505", "ux_products_sku")]
    // Name
    [InlineData("INSERT INTO products (sku) VALUES ('ef-3')", "23502", "name")]
    [InlineData(@"INSERT INTO products (sku, name) VALUES ('ef-3', E' \t')", "23514", "ck_products_name")]
    // Price
    [InlineData("INSERT INTO products (sku, name, price) VALUES ('ef-3', 'Saw', -0.01)", "23514", "ck_products_price")]
    [InlineData("UPDATE products SET price = -0.01", "23514", "ck_products_price")]
    // Entry
    [InlineData(
        "INSERT INTO inventory_entries (quantity, cost) VALUES (1, 1)", "23502", "product_id")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, cost) VALUES (1, 1)", "23502", "quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity) VALUES (1, 1)", "23502", "cost")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost) VALUES (9, 1, 1)",
        "23503", "fk_inventory_entries_product")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost) VALUES (1, -1, 1)",
        "23514", "ck_inventory_entries_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost) VALUES (1, 1, -0.01)",
        "23514", "ck_inventory_entries_cost")]
    [InlineData("UPDATE inventory_entries SET quantity = -1", "23514", "ck_inventory_entries_quantity")]
    [InlineData("UPDATE inventory_entries SET cost = -0.01", "23514", "ck_inventory_entries_cost")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number) VALUES (1, 2, 1, 'sn-2')",
        "23514", "ck_inventory_entries_serial_number_quantity")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number) VALUES (1, 1, 1, ' ')",
        "23514", "ck_inventory_entries_serial_number")]
    [InlineData(
        "INSERT INTO inventory_entries (product_id, quantity, cost, serial_number) VALUES (1, 1, 1, 'SN-1')",
        "23505", "ux_inventory_entries_product_serial_number")]
    // Delete
    [InlineData("DELETE FROM products WHERE id = 1", "23503", "fk_inventory_entries_product")]
    public async Task Database_Rejects(string sql, string code, string constraintOrColumn)
    {
        await SaveAsync(new Product { Sku = "ab-1", Name = "Drill", Entries = { CreateEntry("sn-1") } });
        await SaveAsync(new Product { Sku = "cd-2", Name = "Hammer" });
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
            Entries = { CreateEntry("sn-1"), CreateEntry(null), CreateEntry(null) },
        });
        var second = await SaveAsync(new Product
        {
            Sku = "cd-2",
            Name = "Hammer",
            Entries = { CreateEntry("sn-1") },
        });

        Assert.Equal(3, (await ReadAsync(first)).Entries.Count);
        Assert.Equal("sn-1", Assert.Single((await ReadAsync(second)).Entries).SerialNumber);
    }

    [Fact]
    public async Task Database_AcceptsQuantityZeroWithASerialNumber()
    {
        var id = await SaveAsync(new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Entries = { new InventoryEntry { Quantity = 0, Cost = 1, SerialNumber = "sn-1" } },
        });

        Assert.Equal(0, Assert.Single((await ReadAsync(id)).Entries).Quantity);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task DeletingAProductWithEntries_IsRejected(bool entriesLoaded)
    {
        var id = await SaveAsync(new Product { Sku = "ab-1", Name = "Drill", Entries = { CreateEntry(null) } });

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
        var id = await SaveAsync(new Product { Sku = "ab-1", Name = "Drill" });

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
