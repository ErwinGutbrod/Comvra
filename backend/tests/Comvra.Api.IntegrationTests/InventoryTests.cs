using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Comvra.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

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
                Measure = "unit",
                Price = 1250.5m,
                Entries = { CreateEntry(2_000_000_000), CreateEntry(2_000_000_000) },
            },
            new() { Sku = "Ab-2", Name = "B", Measure = "unit", Price = 0, Entries = { CreateEntry(0), CreateEntry(0) } },
            new() { Sku = "Ab-3", Name = "C", Measure = "unit", Entries = { CreateEntry(5), CreateEntry(7) } },
            new() { Sku = "Ab-4", Name = "D", Measure = "unit" },
            new()
            {
                Sku = "Ab-5",
                Name = "E",
                Measure = "weight",
                Price = 12500,
                Entries = { CreateEntry(0.35m), CreateEntry(1.25m), CreateEntry(1250) },
            },
            new() { Sku = "Ab-6", Name = "F", Measure = "weight", Entries = { CreateEntry(0.35m), CreateEntry(0.65m) } },
        ];
        await SaveAsync(_api, products);

        var page = await GetPageAsync(_api, "/products");

        Assert.Equal(6, page.TotalCount);
        Assert.Equal(
            [
                $$"""{"id":{{products[0].Id}},"sku":"Ab-1","name":"A","description":"Big","measure":"unit","price":1250.50,"totalQuantity":4000000000}""",
                $$"""{"id":{{products[1].Id}},"sku":"Ab-2","name":"B","description":null,"measure":"unit","price":0.00,"totalQuantity":0}""",
                $$"""{"id":{{products[2].Id}},"sku":"Ab-3","name":"C","description":null,"measure":"unit","price":null,"totalQuantity":12}""",
                $$"""{"id":{{products[3].Id}},"sku":"Ab-4","name":"D","description":null,"measure":"unit","price":null,"totalQuantity":0}""",
                $$"""{"id":{{products[4].Id}},"sku":"Ab-5","name":"E","description":null,"measure":"weight","price":12500.00,"totalQuantity":1251.6}""",
                $$"""{"id":{{products[5].Id}},"sku":"Ab-6","name":"F","description":null,"measure":"weight","price":null,"totalQuantity":1}""",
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
            new Product { Sku = "1", Name = "zinc", Measure = "unit" },
            new Product { Sku = "2", Name = "cherry", Measure = "unit" },
            new Product { Sku = "c", Name = "Apple", Measure = "unit" },
            new Product { Sku = "B", Name = "apple", Measure = "unit" },
            new Product { Sku = "a", Name = "Apple", Measure = "unit" },
            new Product { Sku = "3", Name = "banana", Measure = "unit" },
            new Product { Sku = "4", Name = "Ácido", Measure = "unit" });

        var products = await GetPageAsync(api, "/products");

        Assert.Equal(
            ["Ácido 4", "Apple a", "apple B", "Apple c", "banana 3", "cherry 2", "zinc 1"],
            products.Items.Select(p => $"{p.GetProperty("name")} {p.GetProperty("sku")}"));

        foreach (var (index, product) in products.Items.Index())
        {
            var page = await GetPageAsync(api, $"/products?pageSize=2&pageOf={product.GetProperty("id")}");
            Assert.Equal(index / 2 + 1, page.Page);
        }
    }

    [Fact]
    public async Task Products_ArePaged_EachExactlyOnce()
    {
        // The same name, so only the SKU keeps the order between pages.
        var skus = Enumerable.Range(1, 45).Select(n => $"ab-{n:00}").ToArray();
        await SaveAsync(_api, [.. skus.Reverse().Select(sku => new Product { Sku = sku, Name = "Drill", Measure = "unit" })]);

        var pages = new[]
        {
            await GetPageAsync(_api, "/products"),
            await GetPageAsync(_api, "/products?page=2"),
            await GetPageAsync(_api, "/products?page=3&pageSize=20"),
        };

        Assert.Equal([20, 20, 5], pages.Select(p => p.Items.Count));
        Assert.Equal([1, 2, 3], pages.Select(p => p.Page));
        Assert.All(pages, p => Assert.Equal(45, p.TotalCount));
        Assert.Equal(skus, pages.SelectMany(p => p.Items).Select(p => p.GetProperty("sku").GetString()));
    }

    [Fact]
    public async Task PageOf_FindsThePageOfAProduct()
    {
        // Two names, each with many products, so that both the name and the SKU decide the place.
        await SaveAsync(
            _api,
            [.. Enumerable.Range(1, 45).Reverse().Select(n =>
                new Product { Sku = $"ab-{n:00}", Name = n % 2 == 0 ? "drill" : "Saw", Measure = "unit" })]);
        var added = new Product { Sku = "AB-23a", Name = "Drill", Measure = "unit" };
        await SaveAsync(_api, added);

        // 22 products called "drill" and the new one: it is number 12 of the list.
        Assert.Equal(1, (await GetPageAsync(_api, $"/products?pageOf={added.Id}")).Page);
        Assert.Equal(2, (await GetPageAsync(_api, $"/products?page=1&pageSize=11&pageOf={added.Id}")).Page);

        // The page is the one that the normal list has, for every product.
        foreach (var pageSize in new[] { 1, 7, 20, 100 })
        {
            for (var number = 1; number <= (46 + pageSize - 1) / pageSize; number++)
            {
                var page = await GetPageAsync(_api, $"/products?page={number}&pageSize={pageSize}");
                foreach (var id in new[] { page.Items[0], page.Items[^1] }.Select(p => p.GetProperty("id")))
                {
                    var found = await GetPageAsync(_api, $"/products?page=9&pageSize={pageSize}&pageOf={id}");
                    Assert.Equal((number, 46), (found.Page, found.TotalCount));
                    Assert.Equal(
                        page.Items.Select(p => p.GetRawText()), found.Items.Select(p => p.GetRawText()));
                }
            }
        }
    }

    [Fact]
    public async Task PageOf_AMissingProduct_UsesThePage()
    {
        await SaveAsync(
            _api, new Product { Sku = "1", Name = "Drill", Measure = "unit" }, new Product { Sku = "2", Name = "Saw", Measure = "unit" });

        var page = await GetPageAsync(_api, "/products?page=2&pageSize=1&pageOf=2147483647");

        Assert.Equal(2, page.Page);
        Assert.Equal("Saw", Assert.Single(page.Items).GetProperty("name").GetString());
    }

    [Fact]
    public async Task PageOf_FindsThePageOfAnEntry()
    {
        // 45 entries: 15 without a date, 15 with the later date and 15 with the sooner one.
        var product = new Product { Sku = "1", Name = "Drill", Measure = "unit" };
        DateOnly?[] dates = [null, new DateOnly(2027, 1, 1), new DateOnly(2026, 12, 31)];
        product.Entries.AddRange(Enumerable.Range(0, 45).Select(n => CreateEntry(1, dates[n % 3])));
        await SaveAsync(_api, product);
        var path = $"/products/{product.Id}/entries";

        foreach (var pageSize in new[] { 1, 7, 20, 100 })
        {
            for (var number = 1; number <= (45 + pageSize - 1) / pageSize; number++)
            {
                var page = await GetPageAsync(_api, $"{path}?page={number}&pageSize={pageSize}");
                foreach (var id in new[] { page.Items[0], page.Items[^1] }.Select(e => e.GetProperty("id")))
                {
                    var found = await GetPageAsync(_api, $"{path}?page=9&pageSize={pageSize}&pageOf={id}");
                    Assert.Equal((number, 45), (found.Page, found.TotalCount));
                    Assert.Equal(
                        page.Items.Select(e => e.GetRawText()), found.Items.Select(e => e.GetRawText()));
                }
            }
        }
    }

    [Fact]
    public async Task PageOf_AnEntryThatIsMissingOrOfAnotherProduct_UsesThePage()
    {
        var product = new Product { Sku = "1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(1), CreateEntry(1) } };
        var other = new Product { Sku = "2", Name = "Saw", Measure = "unit", Entries = { CreateEntry(1) } };
        await SaveAsync(_api, product, other);

        foreach (var id in new[] { int.MaxValue, other.Entries[0].Id })
        {
            var page = await GetPageAsync(_api, $"/products/{product.Id}/entries?page=2&pageSize=1&pageOf={id}");
            Assert.Equal(2, page.Page);
            Assert.Equal(product.Entries.Max(e => e.Id), Assert.Single(page.Items).GetProperty("id").GetInt32());
        }
    }

    [Theory]
    [InlineData("0", true)]
    [InlineData("-1", true)]
    [InlineData("2147483648", false)]
    [InlineData("abc", false)]
    [InlineData("", false)]
    public async Task AnInvalidPageOf_OfTheEntries_IsRejected(string value, bool hasErrors)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            var problem = await GetProblemAsync(
                api, $"/products/1/entries?pageOf={value}", HttpStatusCode.BadRequest);
            Assert.Equal(hasErrors, problem.TryGetProperty("errors", out var errors));
            if (hasErrors)
            {
                Assert.Equal(["pageOf"], GetNames(errors));
            }
        }
    }

    [Theory]
    [InlineData("0", true)]
    [InlineData("-1", true)]
    [InlineData("2147483648", false)]
    [InlineData("abc", false)]
    [InlineData("", false)]
    public async Task AnInvalidPageOf_IsRejected(string value, bool hasErrors)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            var problem = await GetProblemAsync(api, $"/products?pageOf={value}", HttpStatusCode.BadRequest);
            Assert.Equal(hasErrors, problem.TryGetProperty("errors", out var errors));
            if (hasErrors)
            {
                Assert.Equal(["pageOf"], GetNames(errors));
            }
        }
    }

    [Fact]
    public async Task Products_AreEmpty_WithoutData()
    {
        using var client = _api.CreateClient();
        Assert.Equal(
            """{"items":[],"totalCount":0,"page":1}""", await client.GetStringAsync("/products", Cancellation));
    }

    [Fact]
    public async Task Entries_HaveEveryField_OfTheirProductOnly()
    {
        var product = new Product
        {
            Sku = "ab-1",
            Name = "Drill",
            Measure = "unit",
            Entries =
            {
                new InventoryEntry
                {
                    Quantity = 1,
                    Cost = 1234.5m,
                    ExpiryDate = new DateOnly(2026, 12, 31),
                    SerialNumber = "Sn-1",
                    Location = "Shelf A",
                },
            },
        };
        var other = new Product { Sku = "ab-2", Name = "Saw", Measure = "unit", Entries = { CreateEntry(3) } };
        await SaveAsync(_api, product, other);

        using var client = _api.CreateClient();
        Assert.Equal(
            $$"""
            {"items":[{"id":{{product.Entries[0].Id}},"measure":"unit","quantity":1,"cost":1234.50,"expiryDate":"2026-12-31","serialNumber":"Sn-1","location":"Shelf A"}],"totalCount":1,"page":1}
            """,
            await client.GetStringAsync($"/products/{product.Id}/entries", Cancellation));
        Assert.Equal(
            $$"""
            {"items":[{"id":{{other.Entries[0].Id}},"measure":"unit","quantity":3,"cost":1.00,"expiryDate":null,"serialNumber":null,"location":null}],"totalCount":1,"page":1}
            """,
            await client.GetStringAsync($"/products/{other.Id}/entries", Cancellation));
    }

    [Fact]
    public async Task Entries_AreEmpty_ForAProductWithoutEntries()
    {
        var product = new Product { Sku = "ab-1", Name = "Drill", Measure = "unit" };
        await SaveAsync(_api, product);

        var entries = await GetPageAsync(_api, $"/products/{product.Id}/entries");

        Assert.Empty(entries.Items);
        Assert.Equal(0, entries.TotalCount);
    }

    [Fact]
    public async Task Entries_AreSortedByDateThenId_AndPaged()
    {
        // 21 entries: 7 without a date, 7 with the later date and 7 with the sooner one.
        var product = new Product { Sku = "ab-1", Name = "Drill", Measure = "unit" };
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
        var product = new Product { Sku = "ab-1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(1) } };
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
        await WaitForLogAsync(_api, "Executing DbCommand");
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did. Then the query can end by itself, which
        // the test server's client waits for, unlike a browser.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync(_api, "Request finished");
        Assert.DoesNotContain("Exception", _api.Log);
        Assert.DoesNotContain("canceled", _api.Log);
    }

    [Fact]
    public async Task OpenApi_DescribesTheErrors()
    {
        using var client = _api.CreateClient();
        var paths = (await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", Cancellation))
            .GetProperty("paths");
        Assert.Equal(["200", "400"], GetResponses("/products", "get"));
        Assert.Equal(["201", "400", "409"], GetResponses("/products", "post"));
        Assert.Equal(["200", "404"], GetResponses("/products/{productId}", "get"));
        Assert.Equal(["200", "400", "404", "409"], GetResponses("/products/{productId}", "put"));
        Assert.Equal(["204", "404", "409"], GetResponses("/products/{productId}", "delete"));
        Assert.Equal(["200", "400", "404"], GetResponses("/products/{productId}/entries", "get"));
        Assert.Equal(["201", "400", "404", "409"], GetResponses("/products/{productId}/entries", "post"));
        Assert.Equal(["200", "404"], GetResponses("/products/{productId}/entries/{entryId}", "get"));
        Assert.Equal(["200", "400", "404", "409"], GetResponses("/products/{productId}/entries/{entryId}", "put"));
        Assert.Equal(["204", "404"], GetResponses("/products/{productId}/entries/{entryId}", "delete"));

        IEnumerable<string> GetResponses(string path, string method) =>
            GetNames(paths.GetProperty(path).GetProperty(method).GetProperty("responses"));
    }

    [Fact]
    public async Task OpenApi_DescribesNumbers_OnlyAsNumbers()
    {
        using var client = _api.CreateClient();
        var schemas = (await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", Cancellation))
            .GetProperty("components").GetProperty("schemas");
        Assert.Equal("null or number", GetType("EntryRequest", "quantity"));
        Assert.Equal("null or number", GetType("EntryRequest", "cost"));
        Assert.Equal("null or number", GetType("ProductRequest", "price"));
        Assert.Equal("number", GetType("EntryResponse", "quantity"));
        Assert.Equal("number", GetType("EntryResponse", "cost"));
        Assert.Equal("null or number", GetType("ProductResponse", "price"));
        Assert.Equal("number", GetType("ProductResponse", "totalQuantity"));

        string GetType(string schema, string property)
        {
            var type = schemas.GetProperty(schema).GetProperty("properties").GetProperty(property).GetProperty("type");
            return type.ValueKind == JsonValueKind.Array ? string.Join(" or ", type.EnumerateArray()) : type.ToString();
        }
    }

    // A program must send the measure, and the price also when it is null. The entries don't have a price.
    [Fact]
    public async Task OpenApi_DescribesTheRequiredFields()
    {
        using var client = _api.CreateClient();
        var schemas = (await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", Cancellation))
            .GetProperty("components").GetProperty("schemas");
        Assert.Equal(["sku", "name", "description", "measure", "price"], GetProperties("ProductRequest"));
        Assert.Equal(
            ["measure", "quantity", "cost", "expiryDate", "serialNumber", "location"], GetProperties("EntryRequest"));
        Assert.Equal(["sku", "name", "measure", "price"], GetRequired("ProductRequest"));
        Assert.Equal(["measure", "quantity", "cost"], GetRequired("EntryRequest"));
        Assert.DoesNotContain("price", GetProperties("EntryRequest"));
        Assert.DoesNotContain("price", GetProperties("EntryResponse"));

        IEnumerable<string?> GetRequired(string schema) =>
            schemas.GetProperty(schema).GetProperty("required").EnumerateArray().Select(name => name.GetString());

        IEnumerable<string> GetProperties(string schema) => GetNames(schemas.GetProperty(schema).GetProperty("properties"));
    }
}
