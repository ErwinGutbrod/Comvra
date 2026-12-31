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
public sealed class EditProductTests(DatabaseFixture database) : IAsyncLifetime
{
    private const string HasEntries =
        "No se puede cambiar cómo se vende porque este producto tiene lotes. Los lotes con cantidad 0 " +
        "también cuentan. Borrá los lotes o agregá otro producto.";

    private const string Valid = """{"sku":"NEW","name":"New","measure":"unit","price":7}""";

    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await database.ResetAsync();

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task AProduct_IsRead_WithItsTotal()
    {
        await SaveAsync(_api, new Product
        {
            Sku = "AB-1",
            Name = "Drill",
            Measure = "unit",
            Price = 1250.5m,
            Entries = { CreateEntry(2_000_000_000), CreateEntry(2_000_000_000) },
        });
        await SaveAsync(_api, new Product { Sku = "AB-2", Name = "Saw", Description = "Big", Measure = "unit" });

        Assert.Equal(
            """{"id":1,"sku":"AB-1","name":"Drill","description":null,"measure":"unit","price":1250.50,"totalQuantity":4000000000}""",
            await GetAsync(1));
        Assert.Equal(
            """{"id":2,"sku":"AB-2","name":"Saw","description":"Big","measure":"unit","price":null,"totalQuantity":0}""",
            await GetAsync(2));
    }

    // SQL can save values that the API doesn't accept.
    [Fact]
    public async Task AProductThatBreaksTheRules_IsReadComplete()
    {
        var product = new Product { Sku = "a\nb", Name = $" {new string('a', 300)} ", Description = " One\r\n\u0001 ", Measure = "unit" };
        await SaveAsync(_api, product);

        var answer = JsonElement.Parse(await GetAsync(1));

        Assert.Equal(product.Sku, answer.GetProperty("sku").GetString());
        Assert.Equal(product.Name, answer.GetProperty("name").GetString());
        Assert.Equal(product.Description, answer.GetProperty("description").GetString());
    }

    [Fact]
    public async Task AValidChange_IsSaved_AndReturned()
    {
        await SaveAsync(
            _api,
            new Product
            {
                Sku = "AB-1",
                Name = "Drill",
                Description = "Old",
                Measure = "unit",
                Price = 1,
                Entries = { CreateEntry(2_000_000_000), CreateEntry(2_000_000_000) },
            },
            new Product { Sku = "AB-2", Name = "Saw", Description = "Other", Measure = "unit", Price = 3 });
        var entries = (await GetPageAsync(_api, "/products/1/entries")).Items.Select(e => e.GetRawText()).ToArray();

        using var response = await PutAsync(
            _api, 1, """{"id":2,"sku":" CD-1 ","name":" Big drill ","description":" One\r\nTwo ","measure":"unit","price":2.5,"totalQuantity":5}""");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            """{"id":1,"sku":"CD-1","name":"Big drill","description":"One\r\nTwo","measure":"unit","price":2.5,"totalQuantity":4000000000}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(
            """{"id":1,"sku":"CD-1","name":"Big drill","description":"One\r\nTwo","measure":"unit","price":2.50,"totalQuantity":4000000000}""",
            await GetAsync(1));
        Assert.Equal(
            [(1, "CD-1", "Big drill", "One\r\nTwo", 2.5m), (2, "AB-2", "Saw", "Other", 3)],
            await GetValuesAsync());
        Assert.Equal(
            entries, (await GetPageAsync(_api, "/products/1/entries")).Items.Select(e => e.GetRawText()));
    }

    [Theory]
    [InlineData("""{"sku":"1","name":"Drill","measure":"unit","price":null}""")]
    [InlineData("""{"sku":"1","name":"Drill","description":null,"measure":"unit","price":null}""")]
    [InlineData("""{"sku":"1","name":"Drill","description":" \n\t ","measure":"unit","price":null}""")]
    public async Task ABlankDescription_ReplacesTheOldOne_WithNull(string json)
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Description = "Old", Measure = "unit" });

        using var response = await PutAsync(_api, 1, json);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            """{"id":1,"sku":"1","name":"Drill","description":null,"measure":"unit","price":null,"totalQuantity":0}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Null(Assert.Single(await GetProductsAsync(_api)).Description);
    }

    // The price can be set, changed and removed, and the same values keep it.
    [Fact]
    public async Task APriceChange_KeepsTheEntries()
    {
        await SaveAsync(
            _api,
            new Product { Sku = "1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(5), CreateEntry(0), CreateEntry(7) } });
        var entries = await GetEntriesAsync(_api, 1);
        Assert.Equal(3, entries.Length);

        foreach (var (price, expected) in new[]
        {
            ("1250.5", "1250.50"),
            ("1250.50", "1250.50"),
            ("0", "0.00"),
            ("0.00", "0.00"),
            ("9999999999.99", "9999999999.99"),
            ("9999999999.99", "9999999999.99"),
            ("null", "null"),
            ("null", "null"),
        })
        {
            using var response = await PutAsync(_api, 1, $$"""{"sku":"1","name":"Drill","measure":"unit","price":{{price}}}""");

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            Assert.Equal(
                $$"""{"id":1,"sku":"1","name":"Drill","description":null,"measure":"unit","price":{{expected}},"totalQuantity":12}""",
                await GetAsync(1));
            Assert.Equal(entries, await GetEntriesAsync(_api, 1));
        }
    }

    [Fact]
    public async Task TheMeasure_CanChange_WithoutEntries()
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Cheese", Measure = "unit", Price = 3000 });

        foreach (var (measure, price) in new[] { ("weight", "12500.00"), ("unit", "3000.00"), ("weight", "null") })
        {
            var json = $$"""{"sku":"1","name":"Cheese","measure":"{{measure}}","price":{{price}}}""";
            using var response = await PutAsync(_api, 1, json);

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var expected = $$"""{"id":1,"sku":"1","name":"Cheese","description":null,"measure":"{{measure}}","price":{{price}},"totalQuantity":0}""";
            Assert.Equal(expected, await response.Content.ReadAsStringAsync(Cancellation));
            Assert.Equal(expected, await GetAsync(1));
        }
    }

    [Theory]
    [InlineData("unit", "weight", 5, "Development")]
    [InlineData("unit", "weight", 0, "Production")]
    [InlineData("weight", "unit", 0.35, "Production")]
    [InlineData("weight", "unit", 0, "Development")]
    public async Task TheMeasure_CannotChange_WithEntries(string before, string after, decimal quantity, string environment)
    {
        await SaveAsync(
            _api,
            new Product { Sku = "1", Name = "Cheese", Measure = before, Price = 5, Entries = { CreateEntry(quantity) } });
        var product = await GetAsync(1);
        var entries = await GetEntriesAsync(_api, 1);
        using var api = database.CreateApi(environment: environment);

        using var response = await PutAsync(api, 1, new { sku = "2", name = "Ham", measure = after, price = 7 });

        await CheckConflictAsync(response, "measure", HasEntries);
        Assert.Single(api.Log.Split("Failed executing DbCommand")[1..]);
        Assert.Equal(product, await GetAsync(1));
        Assert.Equal(entries, await GetEntriesAsync(_api, 1));

        // Without its entries, it can.
        using var client = _api.CreateClient();
        using var deleted = await client.DeleteAsync("/products/1/entries/1", Cancellation);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        using var again = await PutAsync(api, 1, new { sku = "2", name = "Ham", measure = after, price = 7 });
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
    }

    [Fact]
    public async Task AProductByWeight_KeepsItsExactTotal()
    {
        await SaveAsync(
            _api,
            new Product
            {
                Sku = "1",
                Name = "Cheese",
                Measure = "weight",
                Entries = { CreateEntry(0.35m), CreateEntry(1.25m), CreateEntry(1250) },
            });

        using var response = await PutAsync(_api, 1, new { sku = "1", name = "Cheese", measure = "weight", price = 1 });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.EndsWith("\"totalQuantity\":1251.6}", await response.Content.ReadAsStringAsync(Cancellation));
    }

    [Theory]
    [MemberData(nameof(UnreadablePrices), MemberType = typeof(TestHelpers))]
    public async Task AnUnreadablePrice_IsRejected_WithoutErrors(string price)
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit", Price = 5 });

        using var response = await PutAsync(_api, 1, $$"""{"sku":"2","name":"Saw","measure":"unit","price":{{price}}}""");

        await CheckProblemAsync(response, HttpStatusCode.BadRequest, "Bad Request");
        Assert.Equal([(1, "1", "Drill", null, 5)], await GetValuesAsync());
    }

    // The same values, and then only another case.
    [Theory]
    [InlineData("ABC-1")]
    [InlineData("abc-1")]
    public async Task ItsOwnSku_IsNotADuplicate(string sku)
    {
        await SaveAsync(_api, new Product { Sku = "ABC-1", Name = "Drill", Description = "Big", Measure = "unit" });

        using var response = await PutAsync(_api, 1, new { sku, name = "Drill", description = "Big", measure = "unit", price = 1 });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal([(1, sku, "Drill", "Big", 1)], await GetValuesAsync());
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task TheSkuOfAnotherProduct_IsAConflict_IgnoringCase(string environment)
    {
        await SaveAsync(_api, new Product { Sku = "ABC-1", Name = "Drill", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "XYZ-1", Name = "Saw", Measure = "unit" });
        using var api = database.CreateApi(environment: environment);

        foreach (var sku in new[] { "XYZ-1", "xyz-1" })
        {
            using var response = await PutAsync(api, 1, new { sku, name = "Hammer", description = "New", measure = "unit", price = 1 });
            var problem = await ReadProblemAsync(response, HttpStatusCode.Conflict);
            Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
            Assert.Equal("https://tools.ietf.org/html/rfc9110#section-15.5.10", problem.GetProperty("type").GetString());
            Assert.Equal("Conflict", problem.GetProperty("title").GetString());
            Assert.Equal(
                """{"sku":["Ya hay un producto con este código."]}""",
                problem.GetProperty("errors").GetRawText());
        }

        Assert.Equal([(1, "ABC-1", "Drill", null, null), (2, "XYZ-1", "Saw", null, null)], await GetValuesAsync());
    }

    [Fact]
    public async Task AnOldSku_CanBeUsedAgain()
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "2", Name = "Saw", Measure = "unit" });

        foreach (var (id, sku) in new[] { (1, "3"), (2, "1") })
        {
            using var response = await PutAsync(_api, id, new { sku, name = "Drill", measure = "unit", price = 1 });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        Assert.Equal([(1, "3", "Drill", null, 1), (2, "1", "Drill", null, 1)], await GetValuesAsync());
    }

    [Theory]
    [MemberData(nameof(InvalidProducts), MemberType = typeof(TestHelpers))]
    public async Task InvalidFields_AreAllRejected_AlsoForAMissingProduct(string json, string expected)
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Description = "Big", Measure = "unit", Price = 5 });

        foreach (var id in new[] { 1, 99 })
        {
            using var response = await PutAsync(_api, id, json);
            var problem = await ReadProblemAsync(response, HttpStatusCode.BadRequest);
            Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
            Assert.True(
                JsonElement.DeepEquals(JsonElement.Parse(expected), problem.GetProperty("errors")),
                problem.GetProperty("errors").GetRawText());
        }

        Assert.Equal([(1, "AB-1", "Drill", "Big", 5)], await GetValuesAsync());
    }

    [Theory]
    [InlineData("{", HttpStatusCode.BadRequest)]
    [InlineData("", HttpStatusCode.BadRequest)]
    [InlineData("null", HttpStatusCode.BadRequest)]
    [InlineData("""{"sku":1,"name":"Drill","measure":"unit","price":null}""", HttpStatusCode.BadRequest)]
    [InlineData("""{"sku":"1","name":"Drill","measure":5,"price":null}""", HttpStatusCode.BadRequest)]
    [InlineData(Valid, HttpStatusCode.UnsupportedMediaType, "text/plain")]
    public async Task AnUnreadableRequest_IsRejected_WithoutErrors(
        string content, HttpStatusCode expected, string contentType = "application/json")
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await SendAsync(api, HttpMethod.Put, "/products/1", content, contentType);
            var problem = await ReadProblemAsync(response, expected);
            Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
        }

        Assert.Equal([(1, "AB-1", "Drill", null, null)], await GetValuesAsync());
    }

    // The web app uses the title to know that the product no longer exists.
    [Theory]
    [InlineData("99", "Product not found")]
    [InlineData("0", "Product not found")]
    [InlineData("-1", "Product not found")]
    [InlineData("2147483647", "Product not found")]
    [InlineData("2147483648", "Not Found")]
    [InlineData("abc", "Not Found")]
    [InlineData("1.5", "Not Found")]
    public async Task AMissingProduct_IsNotFound_AndNotAdded(string id, string title)
    {
        // It has the SKU of the request: a missing product is 404, not 409.
        await SaveAsync(_api, new Product { Sku = "NEW", Name = "Drill", Measure = "unit" });

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await SendAsync(api, HttpMethod.Put, $"/products/{id}", Valid);
            foreach (var problem in new[]
            {
                await GetProblemAsync(api, $"/products/{id}", HttpStatusCode.NotFound),
                await ReadProblemAsync(response, HttpStatusCode.NotFound),
            })
            {
                Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
                Assert.Equal(title, problem.GetProperty("title").GetString());
            }
        }

        Assert.Equal([(1, "NEW", "Drill", null, null)], await GetValuesAsync());
    }

    [Fact]
    public async Task AnInvalidId_IsNotFound_BeforeCheckingTheValues()
    {
        using var response = await SendAsync(_api, HttpMethod.Put, "/products/2147483648", "{}");
        await ReadProblemAsync(response, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task PageOf_FindsTheNewPlace_AfterAChangeOfName()
    {
        await SaveAsync(
            _api, [.. Enumerable.Range(1, 45).Select(n => new Product { Sku = $"{n}", Name = $"Drill {n:00}", Measure = "unit" })]);
        var id = (await GetPageAsync(_api, "/products")).Items[0].GetProperty("id").GetInt32();

        using var response = await PutAsync(_api, id, new { sku = "1", name = "Saw", measure = "unit", price = 1 });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var page = await GetPageAsync(_api, $"/products?pageOf={id}");
        Assert.Equal((3, 45), (page.Page, page.TotalCount));
        Assert.Equal(id, page.Items[^1].GetProperty("id").GetInt32());
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        var empty = await database.CreateEmptyDatabaseAsync();
        foreach (var method in new[] { HttpMethod.Get, HttpMethod.Put })
        {
            using var api = database.CreateApi(empty, environment);
            using var response = await SendAsync(api, method, "/products/1", Valid);
            var problem = await ReadProblemAsync(response, HttpStatusCode.InternalServerError);
            Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
            Assert.Equal(
                "An error occurred while processing your request.", problem.GetProperty("title").GetString());
            Assert.Contains("42P01", api.Log);
        }
    }

    [Fact]
    public async Task ChangesToOneProduct_AtTheSameTime_AreNeverMixed()
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });

        var answers = await Task.WhenAll(Enumerable.Range(1, 20).Select(async n =>
        {
            using var response = await PutAsync(
                _api, 1, new { sku = $"S{n}", name = $"N{n}", description = $"D{n}", measure = "unit", price = n + 0.25m });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return await response.Content.ReadAsStringAsync(Cancellation);
        }));

        Assert.Equal(
            Enumerable.Range(1, 20).Select(n =>
                $$"""{"id":1,"sku":"S{{n}}","name":"N{{n}}","description":"D{{n}}","measure":"unit","price":{{n}}.25,"totalQuantity":0}"""),
            answers);
        Assert.Contains(await GetAsync(1), answers);
    }

    [Fact]
    public async Task TwoProductsToTheSameSku_AtTheSameTime_AreOneSaveAndOneConflict()
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "2", Name = "Saw", Measure = "unit" });

        for (var round = 1; round <= 20; round++)
        {
            var sku = $"NEW-{round}";
            var responses = await Task.WhenAll(
                PutAsync(_api, 1, new { sku, name = "Drill", measure = "unit", price = 1 }),
                PutAsync(_api, 2, new { sku, name = "Saw", measure = "unit", price = 1 }));

            Assert.Equal(
                [HttpStatusCode.OK, HttpStatusCode.Conflict], responses.Select(r => r.StatusCode).Order());
            Assert.Single(await GetProductsAsync(_api), p => p.Sku == sku);
        }
    }

    [Theory]
    [InlineData(true, HttpStatusCode.NotFound)]
    [InlineData(false, HttpStatusCode.OK)]
    public async Task AChange_WaitsForADeletion(bool isDeleted, HttpStatusCode expected)
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using var delete = new NpgsqlCommand("DELETE FROM products", connection, transaction);
        await delete.ExecuteNonQueryAsync(Cancellation);

        var request = PutAsync(_api, 1, Valid);
        await WaitForBlockedQueryAsync(connection, transaction);
        await (isDeleted ? transaction.CommitAsync(Cancellation) : transaction.RollbackAsync(Cancellation));

        using var response = await request;
        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(isDeleted ? [] : [(1, "NEW", "New", null, 7)], await GetValuesAsync());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AChangeOfMeasure_WaitsForANewEntry(bool isAdded)
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Cheese", Measure = "unit" });
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using var insert = new NpgsqlCommand(
            "INSERT INTO inventory_entries (product_id, measure, quantity, cost) VALUES (1, 'unit', 5, 1)",
            connection,
            transaction);
        await insert.ExecuteNonQueryAsync(Cancellation);

        // With the same SKU and measure, it doesn't wait.
        using var sameMeasure = await PutAsync(_api, 1, new { sku = "1", name = "Ham", measure = "unit", price = 7 });
        Assert.Equal(HttpStatusCode.OK, sameMeasure.StatusCode);

        var request = PutAsync(_api, 1, new { sku = "2", name = "Ham", measure = "weight", price = 1 });
        await WaitForBlockedQueryAsync(connection, transaction);
        await (isAdded ? transaction.CommitAsync(Cancellation) : transaction.RollbackAsync(Cancellation));

        using var response = await request;
        if (isAdded)
        {
            await CheckConflictAsync(response, "measure", HasEntries);
        }
        else
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }

        var product = Assert.Single(await GetProductsAsync(_api));
        Assert.Equal(isAdded ? ("1", "unit") : ("2", "weight"), (product.Sku, product.Measure));
        Assert.Equal(isAdded ? 1 : 0, (await GetEntriesAsync(_api, 1)).Length);
    }

    // The web app stops waiting after 5 seconds, and then the user can save again.
    [Fact]
    public async Task ACancelledRequest_StillSaves_AndThrowsNoException()
    {
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });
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
        var request = client.PutAsJsonAsync("/products/1", new { sku = "NEW", name = "New", measure = "unit", price = 1 }, browser.Token);
        await WaitForBlockedQueryAsync(connection, transaction);
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync(_api, "Request finished");
        Assert.DoesNotContain("Exception", _api.Log);
        Assert.DoesNotContain("canceled", _api.Log);
        Assert.Equal([(1, "NEW", "New", null, 1)], await GetValuesAsync());

        using var again = await PutAsync(_api, 1, Valid);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
    }

    private static Task<HttpResponseMessage> PutAsync(ApiFactory api, int id, object product) =>
        PutAsync(api, id, JsonSerializer.Serialize(product));

    private static Task<HttpResponseMessage> PutAsync(ApiFactory api, int id, string content) =>
        SendAsync(api, HttpMethod.Put, $"/products/{id}", content);

    private async Task<string> GetAsync(int id)
    {
        using var client = _api.CreateClient();
        return await client.GetStringAsync($"/products/{id}", Cancellation);
    }

    private async Task<IEnumerable<(int, string, string, string?, decimal?)>> GetValuesAsync() =>
        (await GetProductsAsync(_api)).OrderBy(p => p.Id).Select(p => (p.Id, p.Sku, p.Name, p.Description, p.Price));
}
