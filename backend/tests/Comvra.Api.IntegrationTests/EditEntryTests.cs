using System.Net;
using System.Text.Json;
using Comvra.Api.Data;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class EditEntryTests(DatabaseFixture database) : IAsyncLifetime
{
    private const string Valid = """{"measure":"unit","quantity":1,"cost":1}""";

    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        await database.ResetAsync();
        await SaveAsync(_api, new Product
        {
            Sku = "1",
            Name = "Drill",
            Measure = "unit",
            Entries =
            {
                new InventoryEntry
                {
                    Quantity = 1,
                    Cost = 12.5m,
                    ExpiryDate = new DateOnly(2026, 12, 31),
                    SerialNumber = "Sn-1",
                    Location = "Shelf A",
                },
            },
        });
        await SaveAsync(_api, new Product { Sku = "2", Name = "Saw", Measure = "unit" });
    }

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task AnEntry_IsRead_AsInTheList()
    {
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":1,"cost":12.50,"expiryDate":"2026-12-31","serialNumber":"Sn-1","location":"Shelf A"}""",
            await GetAsync(1));
        Assert.Equal([await GetAsync(1)], await GetEntriesAsync(_api, 1));
    }

    [Fact]
    public async Task AValidChange_ReplacesTheFiveValues_AndNothingElse()
    {
        await AddAsync(1, """{"measure":"unit","quantity":7,"cost":1,"location":"Other"}""");
        await AddAsync(2, """{"measure":"unit","quantity":8,"cost":1}""");
        var other = await GetAsync(2);
        var otherProduct = await GetEntriesAsync(_api, 2);

        using var response = await PutAsync(
            _api,
            1,
            """
            {"id":2,"productId":2,"measure":"unit","quantity":0,"cost":3.10,"price":4,"expiryDate":"2027-01-02","serialNumber":" Sn-2 ","location":" Shelf B "}
            """);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":0,"cost":3.10,"expiryDate":"2027-01-02","serialNumber":"Sn-2","location":"Shelf B"}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":0,"cost":3.10,"expiryDate":"2027-01-02","serialNumber":"Sn-2","location":"Shelf B"}""",
            await GetAsync(1));
        Assert.Equal(other, await GetAsync(2));
        Assert.Equal(otherProduct, await GetEntriesAsync(_api, 2));
        Assert.Equal(7, await GetTotalAsync(_api, 1));
    }

    [Theory]
    [InlineData("""{"measure":"unit","quantity":5,"cost":1}""")]
    [InlineData("""{"measure":"unit","quantity":5,"cost":1,"expiryDate":null,"serialNumber":null,"location":null}""")]
    [InlineData("""{"measure":"unit","quantity":5,"cost":1,"serialNumber":" ","location":""}""")]
    public async Task EmptyOptionalFields_ReplaceTheOldValues_WithNull(string json)
    {
        using var response = await PutAsync(_api, 1, json);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":5,"cost":1.00,"expiryDate":null,"serialNumber":null,"location":null}""",
            await GetAsync(1));
        Assert.Equal(5, await GetTotalAsync(_api, 1));
    }

    [Fact]
    public async Task AWeight_IsReplaced_WithoutExtraZeros()
    {
        await SaveAsync(
            _api, new Product { Sku = "3", Name = "Cheese", Measure = "weight", Entries = { CreateEntry(0.35m) } });
        const string Path = "/products/3/entries/2";

        foreach (var (sent, expected) in new[] { ("1.250", "1.25"), ("999999.999", "999999.999"), ("5.000", "5") })
        {
            using var response = await SendAsync(
                _api, HttpMethod.Put, Path, $$"""{"measure":"weight","quantity":{{sent}},"cost":1.00,"serialNumber":"S"}""");

            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var json = $$"""{"id":2,"measure":"weight","quantity":{{expected}},"cost":1.00,"expiryDate":null,"serialNumber":"S","location":null}""";
            Assert.Equal(json, await response.Content.ReadAsStringAsync(Cancellation));
            Assert.Equal([json], await GetEntriesAsync(_api, 3));
        }
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AnotherMeasure_IsAConflict_AndChangesNothing(string environment)
    {
        var before = await GetAsync(1);
        using var api = database.CreateApi(environment: environment);
        const string Json = """{"measure":"weight","quantity":5,"cost":1}""";

        using var response = await PutAsync(api, 1, Json);

        await CheckEntryMeasureAsync(response);
        Assert.Equal(before, await GetAsync(1));
        foreach (var (path, title) in new[]
        {
            ("/products/1/entries/99", "Entry not found"),
            ("/products/2/entries/1", "Entry not found"),
            ("/products/99/entries/1", "Product not found"),
        })
        {
            using var missing = await SendAsync(api, HttpMethod.Put, path, Json);
            await CheckProblemAsync(missing, HttpStatusCode.NotFound, title);
        }
    }

    // The price is of the product. An unknown field is ignored, whatever its type.
    [Theory]
    [InlineData("5")]
    [InlineData("-1")]
    [InlineData("null")]
    [InlineData("\"abc\"")]
    [InlineData("{}")]
    public async Task APrice_IsIgnored(string price)
    {
        using var response = await PutAsync(_api, 1, $$"""{"measure":"unit","quantity":5,"cost":1.25,"price":{{price}}}""");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var expected = """{"id":1,"measure":"unit","quantity":5,"cost":1.25,"expiryDate":null,"serialNumber":null,"location":null}""";
        Assert.Equal(expected, await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(expected, await GetAsync(1));
        Assert.All(await GetProductsAsync(_api), product => Assert.Null(product.Price));
    }

    // The same values, and then only another case.
    [Theory]
    [InlineData("Sn-1")]
    [InlineData("SN-1")]
    public async Task ItsOwnSerialNumber_IsNotADuplicate(string serialNumber)
    {
        using var response = await PutAsync(_api, 1, WithSerialNumber(serialNumber));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(serialNumber, JsonElement.Parse(await GetAsync(1)).GetProperty("serialNumber").GetString());
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task TheSerialNumberOfAnotherEntry_IsAConflict_InTheSameProductOnly(string environment)
    {
        await AddAsync(1, """{"measure":"unit","quantity":0,"cost":1,"serialNumber":"XYZ"}""");
        await AddAsync(2, WithSerialNumber("Other"));
        var before = await GetAsync(1);
        using var api = database.CreateApi(environment: environment);

        foreach (var serialNumber in new[] { "XYZ", "xyz", " xyz " })
        {
            using var response = await PutAsync(api, 1, WithSerialNumber(serialNumber));
            await CheckDuplicateSerialNumberAsync(response);
        }

        Assert.Equal(before, await GetAsync(1));
        using var accepted = await PutAsync(api, 1, WithSerialNumber("other"));
        Assert.Equal(HttpStatusCode.OK, accepted.StatusCode);
    }

    [Theory]
    [MemberData(nameof(InvalidEntries), MemberType = typeof(TestHelpers))]
    public async Task InvalidFields_AreAllRejected_AlsoForAMissingEntryOrProduct(string json, string expected)
    {
        var before = await GetAsync(1);

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            foreach (var path in new[] { "/products/1/entries/1", "/products/1/entries/99", "/products/99/entries/1" })
            {
                using var response = await SendAsync(api, HttpMethod.Put, path, json);
                await CheckInvalidAsync(response, expected);
            }
        }

        Assert.Equal(before, await GetAsync(1));
    }

    [Theory]
    [MemberData(nameof(UnreadableEntries), MemberType = typeof(TestHelpers))]
    public async Task AnUnreadableRequest_IsRejected_WithoutErrors(string content)
    {
        var before = await GetAsync(1);

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await PutAsync(api, 1, content);
            await CheckProblemAsync(response, HttpStatusCode.BadRequest, "Bad Request");
        }

        Assert.Equal(before, await GetAsync(1));
    }

    [Fact]
    public async Task AnotherContentType_IsRejected()
    {
        using var response = await SendAsync(_api, HttpMethod.Put, "/products/1/entries/1", Valid, "text/plain");
        await CheckProblemAsync(response, HttpStatusCode.UnsupportedMediaType, "Unsupported Media Type");
    }

    // The web app uses the title to know which of the two no longer exists.
    [Theory]
    [MemberData(nameof(MissingEntries), MemberType = typeof(TestHelpers))]
    public async Task AMissingEntryOrProduct_IsNotFound(string productId, string entryId, string title)
    {
        var before = await GetAsync(1);

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            foreach (var method in new[] { HttpMethod.Get, HttpMethod.Put })
            {
                using var response = await SendAsync(api, method, $"/products/{productId}/entries/{entryId}", Valid);
                await CheckProblemAsync(response, HttpStatusCode.NotFound, title);
            }
        }

        Assert.Equal(before, await GetAsync(1));
        Assert.Empty(await GetEntriesAsync(_api, 2));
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
            using var response = await SendAsync(api, method, "/products/1/entries/1", Valid);
            await CheckProblemAsync(
                response, HttpStatusCode.InternalServerError, "An error occurred while processing your request.");
            Assert.Contains("42P01", api.Log);
        }
    }

    [Fact]
    public async Task ChangesToOneEntry_AtTheSameTime_AreNeverMixed()
    {
        var answers = await Task.WhenAll(Enumerable.Range(1, 20).Select(async n =>
        {
            using var response = await PutAsync(_api, 1, $"{{{GetValues(n)}}}");
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            return await response.Content.ReadAsStringAsync(Cancellation);
        }));

        Assert.Equal(Enumerable.Range(1, 20).Select(n => $$"""{"id":1,{{GetValues(n)}}}"""), answers);
        Assert.Contains(await GetAsync(1), answers);

        // Each change has its own five values, except the quantity: only 0 and 1 are possible.
        static string GetValues(int n) =>
            $$"""
            "measure":"unit","quantity":{{n % 2}},"cost":{{n}}.25,"expiryDate":"2026-01-{{n:00}}","serialNumber":"S{{n}}","location":"L{{n}}"
            """;
    }

    [Fact]
    public async Task TwoEntriesToTheSameSerialNumber_AtTheSameTime_AreOneSaveAndOneConflict()
    {
        await AddAsync(1, Valid);

        for (var round = 1; round <= 20; round++)
        {
            var json = WithSerialNumber($"NEW-{round}");
            var responses = await Task.WhenAll(PutAsync(_api, 1, json), PutAsync(_api, 2, json));

            Assert.Equal(
                [HttpStatusCode.OK, HttpStatusCode.Conflict], responses.Select(r => r.StatusCode).Order());
            Assert.Single(await GetEntriesAsync(_api, 1), e => e.Contains($"\"NEW-{round}\""));
        }
    }

    [Fact]
    public async Task ACancelledRequest_StillSaves_AndThrowsNoException()
    {
        await SendAndCancelAsync(_api, database.ConnectionString, HttpMethod.Put, "/products/1/entries/1", Valid);
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":1,"cost":1.00,"expiryDate":null,"serialNumber":null,"location":null}""",
            await GetAsync(1));

        using var again = await PutAsync(_api, 1, Valid);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
    }

    private static string WithSerialNumber(string serialNumber) =>
        JsonSerializer.Serialize(new { measure = "unit", quantity = 1, cost = 1, serialNumber });

    private static Task<HttpResponseMessage> PutAsync(ApiFactory api, int id, string content) =>
        SendAsync(api, HttpMethod.Put, $"/products/1/entries/{id}", content);

    private async Task AddAsync(int productId, string content)
    {
        using var response = await SendAsync(_api, HttpMethod.Post, $"/products/{productId}/entries", content);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private async Task<string> GetAsync(int id)
    {
        using var client = _api.CreateClient();
        return await client.GetStringAsync($"/products/1/entries/{id}", Cancellation);
    }
}
