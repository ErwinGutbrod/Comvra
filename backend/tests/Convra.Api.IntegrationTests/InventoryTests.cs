using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Convra.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Convra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class InventoryTests(DatabaseFixture database) : IAsyncLifetime
{
    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await database.ResetAsync();

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task Products_HaveEveryField_AndTheirTotal()
    {
        Product[] products =
        [
            new()
            {
                Sku = "Ab-1",
                Name = "A",
                Description = "Big",
                Entries = { CreateEntry(2_000_000_000), CreateEntry(2_000_000_000) },
            },
            new() { Sku = "Ab-2", Name = "B", Entries = { CreateEntry(0), CreateEntry(0) } },
            new() { Sku = "Ab-3", Name = "C", Entries = { CreateEntry(5), CreateEntry(7) } },
            new() { Sku = "Ab-4", Name = "D" },
        ];
        await SaveAsync(_api, products);

        var page = await GetPageAsync(_api, "/products");

        Assert.Equal(4, page.TotalCount);
        Assert.Equal(
            [
                $$"""{"id":{{products[0].Id}},"sku":"Ab-1","name":"A","description":"Big","totalQuantity":4000000000}""",
                $$"""{"id":{{products[1].Id}},"sku":"Ab-2","name":"B","description":null,"totalQuantity":0}""",
                $$"""{"id":{{products[2].Id}},"sku":"Ab-3","name":"C","description":null,"totalQuantity":12}""",
                $$"""{"id":{{products[3].Id}},"sku":"Ab-4","name":"D","description":null,"totalQuantity":0}""",
            ],
            page.Items.Select(p => p.GetRawText()));
    }

    [Fact]
    public async Task Products_AreSortedByNameThenSku_InAnyServerLocale()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        using (var scope = api.Services.CreateScope())
        {
            await GetContext(scope).Database.MigrateAsync(Cancellation);
        }

        await SaveAsync(
            api,
            new Product { Sku = "1", Name = "zinc" },
            new Product { Sku = "2", Name = "cherry" },
            new Product { Sku = "c", Name = "Apple" },
            new Product { Sku = "B", Name = "apple" },
            new Product { Sku = "a", Name = "Apple" },
            new Product { Sku = "3", Name = "banana" },
            new Product { Sku = "4", Name = "Ácido" });

        var products = await GetPageAsync(api, "/products");

        Assert.Equal(
            ["Ácido 4", "Apple a", "apple B", "Apple c", "banana 3", "cherry 2", "zinc 1"],
            products.Items.Select(p => $"{p.GetProperty("name")} {p.GetProperty("sku")}"));
    }

    [Fact]
    public async Task Products_ArePaged_EachExactlyOnce()
    {
        // The same name, so only the SKU keeps the order between pages.
        var skus = Enumerable.Range(1, 45).Select(n => $"ab-{n:00}").ToArray();
        await SaveAsync(_api, [.. skus.Reverse().Select(sku => new Product { Sku = sku, Name = "Drill" })]);

        var pages = new[]
        {
            await GetPageAsync(_api, "/products"),
            await GetPageAsync(_api, "/products?page=2"),
            await GetPageAsync(_api, "/products?page=3&pageSize=20"),
        };

        Assert.Equal([20, 20, 5], pages.Select(p => p.Items.Count));
        Assert.All(pages, p => Assert.Equal(45, p.TotalCount));
        Assert.Equal(skus, pages.SelectMany(p => p.Items).Select(p => p.GetProperty("sku").GetString()));
    }

    [Fact]
    public async Task Products_AreEmpty_WithoutData()
    {
        using var client = _api.CreateClient();
        Assert.Equal(
            """{"items":[],"totalCount":0}""", await client.GetStringAsync("/products", Cancellation));
    }

    [Fact]
    public async Task Entries_HaveEveryField_OfTheirProductOnly()
    {
        var product = new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Entries =
            {
                new InventoryEntry
                {
                    Quantity = 1,
                    Cost = 1234.5m,
                    Price = 9_999_999_999.99m,
                    ExpiryDate = new DateOnly(2026, 12, 31),
                    SerialNumber = "Sn-1",
                    Location = "Shelf A",
                },
            },
        };
        var other = new Product { Sku = "ab-2", Name = "Saw", Entries = { CreateEntry(3) } };
        await SaveAsync(_api, product, other);

        using var client = _api.CreateClient();
        Assert.Equal(
            $$"""
            {"items":[{"id":{{product.Entries[0].Id}},"quantity":1,"cost":1234.50,"price":9999999999.99,"expiryDate":"2026-12-31","serialNumber":"Sn-1","location":"Shelf A"}],"totalCount":1}
            """,
            await client.GetStringAsync($"/products/{product.Id}/entries", Cancellation));
        Assert.Equal(
            $$"""
            {"items":[{"id":{{other.Entries[0].Id}},"quantity":3,"cost":1.00,"price":2.00,"expiryDate":null,"serialNumber":null,"location":null}],"totalCount":1}
            """,
            await client.GetStringAsync($"/products/{other.Id}/entries", Cancellation));
    }

    [Fact]
    public async Task Entries_AreEmpty_ForAProductWithoutEntries()
    {
        var product = new Product { Sku = "ab-1", Name = "Drill" };
        await SaveAsync(_api, product);

        var entries = await GetPageAsync(_api, $"/products/{product.Id}/entries");

        Assert.Empty(entries.Items);
        Assert.Equal(0, entries.TotalCount);
    }

    [Fact]
    public async Task Entries_AreSortedByDateThenId_AndPaged()
    {
        // 21 entries: 7 without a date, 7 with the later date and 7 with the sooner one.
        var product = new Product { Sku = "ab-1", Name = "Drill" };
        DateOnly?[] dates = [null, new DateOnly(2027, 1, 1), new DateOnly(2026, 12, 31)];
        product.Entries.AddRange(Enumerable.Range(0, 21).Select(n => CreateEntry(1, dates[n % 3])));
        await SaveAsync(_api, product);

        var first = await GetPageAsync(_api, $"/products/{product.Id}/entries");
        var second = await GetPageAsync(_api, $"/products/{product.Id}/entries?page=2");

        Assert.Equal((20, 21), (first.Items.Count, first.TotalCount));
        Assert.Equal((1, 21), (second.Items.Count, second.TotalCount));
        Assert.Equal(
            product.Entries.OrderBy(e => e.ExpiryDate ?? DateOnly.MaxValue).ThenBy(e => e.Id).Select(e => e.Id),
            first.Items.Concat(second.Items).Select(e => e.GetProperty("id").GetInt32()));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task APagePastTheEnd_IsEmpty_WithTheTotal(string environment)
    {
        var product = new Product { Sku = "ab-1", Name = "Drill", Entries = { CreateEntry(1) } };
        await SaveAsync(_api, product);

        using var api = database.CreateApi(environment: environment);
        foreach (var path in new[] { "/products", $"/products/{product.Id}/entries" })
        {
            foreach (var query in new[] { "page=2", "page=2147483647&pageSize=100" })
            {
                var page = await GetPageAsync(api, $"{path}?{query}");
                Assert.Empty(page.Items);
                Assert.Equal(1, page.TotalCount);
            }
        }
    }

    [Theory]
    [InlineData("page=0", "page")]
    [InlineData("page=-1", "page")]
    [InlineData("page=2147483648", "page")]
    [InlineData("page=", "page")]
    [InlineData("page=abc", "page")]
    [InlineData("page=1.5", "page")]
    [InlineData("page=1&page=2", "page")]
    [InlineData("pageSize=0", "pageSize")]
    [InlineData("pageSize=101", "pageSize")]
    [InlineData("pageSize=", "pageSize")]
    [InlineData("pageSize=abc", "pageSize")]
    [InlineData("pageSize=1&pageSize=2", "pageSize")]
    [InlineData("page=0&pageSize=abc", "page", "pageSize")]
    public async Task AnInvalidPage_IsRejected(string query, params string[] parameters)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            // The product doesn't exist: the page is checked first.
            foreach (var path in new[] { "/products", "/products/9/entries" })
            {
                var problem = await GetProblemAsync(api, $"{path}?{query}", HttpStatusCode.BadRequest);
                Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
                Assert.Equal(parameters, GetNames(problem.GetProperty("errors")));
            }
        }
    }

    [Theory]
    [InlineData("/products/9/entries", "Product not found")]
    [InlineData("/products/abc/entries", "Not Found")]
    [InlineData("/products/2147483648/entries", "Not Found")]
    [InlineData("/unknown", "Not Found")]
    public async Task AnUnknownProductOrPath_IsNotFound(string path, string title)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            var problem = await GetProblemAsync(api, path, HttpStatusCode.NotFound);
            Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
            Assert.Equal(title, problem.GetProperty("title").GetString());
        }
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        var empty = await database.CreateEmptyDatabaseAsync();
        using var withoutTables = database.CreateApi(empty, environment);
        using var unreachable = new ApiFactory(
            environment, settings: [("POSTGRES_PASSWORD", DatabaseFixture.Password), ("POSTGRES_PORT", "1")]);
        using var withoutPassword = new ApiFactory(environment, settings: ("POSTGRES_PASSWORD", ""));

        foreach (var (api, reason) in new[]
        {
            (withoutTables, "42P01"),
            (unreachable, "Failed to connect"),
            (withoutPassword, "POSTGRES_PASSWORD is not set"),
        })
        {
            foreach (var path in new[] { "/products", "/products/1/entries" })
            {
                var problem = await GetProblemAsync(api, path, HttpStatusCode.InternalServerError);
                Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
                Assert.Equal(
                    "An error occurred while processing your request.", problem.GetProperty("title").GetString());
            }

            Assert.Contains(reason, api.Log);
        }
    }

    // The browser does this each time the user changes product or page before the answer arrives.
    [Theory]
    [InlineData("/products")]
    [InlineData("/products/1/entries")]
    public async Task ACancelledRequest_ThrowsNoException(string path)
    {
        using var api = _api.WithWebHostBuilder(builder => builder
            .UseSetting("Logging:LogLevel:Microsoft.EntityFrameworkCore", "Debug")
            .UseSetting("Logging:LogLevel:Microsoft.AspNetCore.Hosting", "Information"));
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using (var command = new NpgsqlCommand("LOCK TABLE products", connection, transaction))
        {
            await command.ExecuteNonQueryAsync(Cancellation);
        }

        using var client = api.CreateClient();
        using var browser = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        var request = client.GetAsync(path, browser.Token);
        await WaitForLogAsync("Executing DbCommand");
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did. Then the query can end by itself, which
        // the test server's client waits for, unlike a browser.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync("Request finished");
        Assert.DoesNotContain("Exception", _api.Log);
        Assert.DoesNotContain("canceled", _api.Log);
    }

    [Fact]
    public async Task OpenApi_DescribesTheErrors()
    {
        using var client = _api.CreateClient();
        var paths = (await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", Cancellation))
            .GetProperty("paths");
        Assert.Equal(["200", "400"], GetResponses("/products"));
        Assert.Equal(["200", "400", "404"], GetResponses("/products/{productId}/entries"));

        IEnumerable<string> GetResponses(string path) =>
            GetNames(paths.GetProperty(path).GetProperty("get").GetProperty("responses"));
    }

    private static InventoryEntry CreateEntry(int quantity, DateOnly? expiryDate = null) =>
        new() { Quantity = quantity, Cost = 1, Price = 2, ExpiryDate = expiryDate };

    private static ConvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ConvraDbContext>();

    private async Task WaitForLogAsync(string text)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeLimit.CancelAfter(TimeSpan.FromSeconds(20));
        while (!_api.Log.Contains(text))
        {
            await Task.Delay(20, timeLimit.Token);
        }
    }

    private static async Task SaveAsync(ApiFactory api, params Product[] products)
    {
        using var scope = api.Services.CreateScope();
        var context = GetContext(scope);
        context.AddRange(products);
        await context.SaveChangesAsync(Cancellation);
    }

    private static async Task<(List<JsonElement> Items, int TotalCount)> GetPageAsync(ApiFactory api, string path)
    {
        using var client = api.CreateClient();
        var page = await client.GetFromJsonAsync<JsonElement>(path, Cancellation);
        Assert.Equal(["items", "totalCount"], GetNames(page));
        return ([.. page.GetProperty("items").EnumerateArray()], page.GetProperty("totalCount").GetInt32());
    }

    private static async Task<JsonElement> GetProblemAsync(ApiFactory api, string path, HttpStatusCode status)
    {
        using var client = api.CreateClient();
        using var response = await client.GetAsync(path, Cancellation);
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Cancellation);
        Assert.Equal((int)status, problem.GetProperty("status").GetInt32());
        return problem;
    }

    private static IEnumerable<string> GetNames(JsonElement element) =>
        element.EnumerateObject().Select(property => property.Name);
}
