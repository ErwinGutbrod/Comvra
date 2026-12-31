using System.Net;
using System.Text.Json;
using Comvra.Api.Data;
using Npgsql;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class AddEntryTests(DatabaseFixture database) : IAsyncLifetime
{
    private const string Valid = """{"measure":"unit","quantity":1,"cost":1}""";

    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        await database.ResetAsync();
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "2", Name = "Saw", Measure = "unit" });
    }

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task AValidEntry_IsSavedInItsProductOnly_AndReturned()
    {
        using var response = await PostAsync(
            _api,
            1,
            """
            {"id":99,"productId":2,"measure":"unit","quantity":1,"cost":12.5,"price":20,"expiryDate":"2026-12-31","serialNumber":" Sn-1 ","location":"\tShelf  A\u00A0"}
            """);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(response.Headers.Location);
        Assert.Equal(
            """{"id":1,"measure":"unit","quantity":1,"cost":12.5,"expiryDate":"2026-12-31","serialNumber":"Sn-1","location":"Shelf  A"}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(
            ["""{"id":1,"measure":"unit","quantity":1,"cost":12.50,"expiryDate":"2026-12-31","serialNumber":"Sn-1","location":"Shelf  A"}"""],
            await GetEntriesAsync(_api, 1));
        Assert.Empty(await GetEntriesAsync(_api, 2));
    }

    [Theory]
    [InlineData("""{"measure":"unit","quantity":0,"cost":0}""")]
    [InlineData("""{"measure":"unit","quantity":0,"cost":0,"expiryDate":null,"serialNumber":null,"location":null}""")]
    [InlineData("""{"measure":"unit","quantity":0,"cost":0,"serialNumber":"","location":" \n\t "}""")]
    public async Task OnlyTheNumbers_AreRequired_AndCanBeZero(string json)
    {
        using var response = await PostAsync(_api, 1, json);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(
            ["""{"id":1,"measure":"unit","quantity":0,"cost":0.00,"expiryDate":null,"serialNumber":null,"location":null}"""],
            await GetEntriesAsync(_api, 1));
    }

    [Fact]
    public async Task TheMaximums_AreAccepted_AndSavedExactly()
    {
        var text = "<b>&amp;</b>".PadRight(100, 'a');
        using var numbers = await PostAsync(
            _api, 1, """{"measure":"unit","quantity":2147483647,"cost":9999999999.99,"expiryDate":"9999-12-31"}""");
        using var texts = await PostAsync(
            _api, 2, $$"""{"measure":"unit","quantity":1,"cost":0.01,"expiryDate":"1900-01-01","serialNumber":"{{text}}","location":" {{text}} "}""");

        Assert.Equal(HttpStatusCode.Created, numbers.StatusCode);
        Assert.Equal(HttpStatusCode.Created, texts.StatusCode);
        Assert.Equal(
            ["""{"id":1,"measure":"unit","quantity":2147483647,"cost":9999999999.99,"expiryDate":"9999-12-31","serialNumber":null,"location":null}"""],
            await GetEntriesAsync(_api, 1));
        var saved = JsonElement.Parse(Assert.Single(await GetEntriesAsync(_api, 2)));
        Assert.Equal(0.01m, saved.GetProperty("cost").GetDecimal());
        Assert.Equal("1900-01-01", saved.GetProperty("expiryDate").GetString());
        Assert.Equal(text, saved.GetProperty("serialNumber").GetString());
        Assert.Equal(text, saved.GetProperty("location").GetString());
    }

    [Theory]
    [InlineData("0", "0", "0.000")]
    [InlineData("0.001", "0.001", "0.001")]
    [InlineData("0.35", "0.35", "0.350")]
    [InlineData("0.350", "0.35", "0.350")]
    [InlineData("12.5000", "12.5", "12.500")]
    [InlineData("1250", "1250", "1250.000")]
    [InlineData("999999.999", "999999.999", "999999.999")]
    public async Task AWeight_IsSavedExactly_AndReturnedWithoutExtraZeros(string sent, string expected, string saved)
    {
        await SaveAsync(_api, new Product { Sku = "3", Name = "Cheese", Measure = "weight" });

        using var response = await PostAsync(
            _api, 3, $$"""{"measure":"weight","quantity":{{sent}},"cost":9800,"serialNumber":"S"}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(
            $$"""{"id":1,"measure":"weight","quantity":{{expected}},"cost":9800,"expiryDate":null,"serialNumber":"S","location":null}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(
            [$$"""{"id":1,"measure":"weight","quantity":{{expected}},"cost":9800.00,"expiryDate":null,"serialNumber":"S","location":null}"""],
            await GetEntriesAsync(_api, 3));
        Assert.Equal([saved], await ReadAsync(_api, "SELECT quantity::text FROM inventory_entries"));
    }

    [Fact]
    public async Task AWholeQuantityByUnit_CanHaveZeros()
    {
        using var response = await PostAsync(_api, 1, """{"measure":"unit","quantity":1.0,"cost":1,"serialNumber":"S"}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.StartsWith(
            """{"id":1,"measure":"unit","quantity":1,"cost":1,""", await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal(1, await GetTotalAsync(_api, 1));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AnotherMeasure_ThanItsProduct_IsAConflict(string environment)
    {
        await SaveAsync(_api, new Product { Sku = "3", Name = "Cheese", Measure = "weight" });
        using var api = database.CreateApi(environment: environment);

        foreach (var (productId, measure) in new[] { (1, "weight"), (3, "unit") })
        {
            var json = $$"""{"measure":"{{measure}}","quantity":1,"cost":1}""";
            using var response = await PostAsync(api, productId, json);
            await CheckEntryMeasureAsync(response);
            Assert.Empty(await GetEntriesAsync(_api, productId));

            using var missing = await PostAsync(api, 99, json);
            await CheckProblemAsync(missing, HttpStatusCode.NotFound, "Product not found");
        }
    }

    [Fact]
    public async Task ARepeatedSerialNumber_IsTheFirstError_AlsoWithAnotherMeasure()
    {
        using var first = await PostAsync(_api, 1, WithSerialNumber("S"));
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        using var response = await PostAsync(
            _api, 1, """{"measure":"weight","quantity":1,"cost":1,"serialNumber":"S"}""");
        await CheckDuplicateSerialNumberAsync(response);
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
        using var response = await PostAsync(_api, 1, $$"""{"measure":"unit","quantity":1,"cost":1.25,"price":{{price}}}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var expected = """{"id":1,"measure":"unit","quantity":1,"cost":1.25,"expiryDate":null,"serialNumber":null,"location":null}""";
        Assert.Equal(expected, await response.Content.ReadAsStringAsync(Cancellation));
        Assert.Equal([expected], await GetEntriesAsync(_api, 1));
        Assert.All(await GetProductsAsync(_api), product => Assert.Null(product.Price));
    }

    [Fact]
    public async Task ABlankSerialNumber_DoesNotLimitTheQuantity()
    {
        using var response = await PostAsync(_api, 1, """{"measure":"unit","quantity":2,"cost":1,"serialNumber":" "}""");
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task TheTotal_IncludesNewEntries_AndEqualOnesAreAccepted()
    {
        foreach (var expected in new[] { 2_000_000_000L, 4_000_000_000L })
        {
            using var response = await PostAsync(_api, 1, """{"measure":"unit","quantity":2000000000,"cost":1}""");
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            Assert.Equal(expected, await GetTotalAsync(_api, 1));
        }

        Assert.Equal(0, await GetTotalAsync(_api, 2));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task ARepeatedSerialNumber_IsAConflict_InTheSameProductOnly(string environment)
    {
        using var api = database.CreateApi(environment: environment);
        // Quantity 0: a used unit keeps its serial number.
        using var first = await PostAsync(
            api, 1, """{"measure":"unit","quantity":0,"cost":1,"serialNumber":"ABC-1"}""");
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        foreach (var serialNumber in new[] { "ABC-1", "abc-1", " abc-1 " })
        {
            using var response = await PostAsync(api, 1, WithSerialNumber(serialNumber));
            await CheckDuplicateSerialNumberAsync(response);
        }

        using var other = await PostAsync(api, 2, WithSerialNumber("abc-1"));
        Assert.Equal(HttpStatusCode.Created, other.StatusCode);
        Assert.Single(await GetEntriesAsync(_api, 1));
    }

    [Theory]
    [MemberData(nameof(InvalidEntries), MemberType = typeof(TestHelpers))]
    public async Task InvalidFields_AreAllRejected_AlsoForAMissingProduct(string json, string expected)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            foreach (var productId in new[] { 1, 99 })
            {
                using var response = await PostAsync(api, productId, json);
                await CheckInvalidAsync(response, expected);
            }
        }

        Assert.Empty(await GetEntriesAsync(_api, 1));
    }

    [Theory]
    [MemberData(nameof(UnreadableEntries), MemberType = typeof(TestHelpers))]
    public async Task AnUnreadableRequest_IsRejected_WithoutErrors(string content)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await PostAsync(api, 1, content);
            await CheckProblemAsync(response, HttpStatusCode.BadRequest, "Bad Request");
        }

        Assert.Empty(await GetEntriesAsync(_api, 1));
    }

    [Fact]
    public async Task AnotherContentType_IsRejected()
    {
        using var response = await SendAsync(_api, HttpMethod.Post, "/products/1/entries", Valid, "text/plain");
        await CheckProblemAsync(response, HttpStatusCode.UnsupportedMediaType, "Unsupported Media Type");
    }

    // The web app uses the title to know that the product no longer exists.
    [Theory]
    [InlineData("99", "Product not found")]
    [InlineData("0", "Product not found")]
    [InlineData("-1", "Product not found")]
    [InlineData("2147483648", "Not Found")]
    [InlineData("abc", "Not Found")]
    public async Task AMissingProduct_IsNotFound(string productId, string title)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await PostAsync(api, productId, Valid);
            await CheckProblemAsync(response, HttpStatusCode.NotFound, title);
        }
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync(), environment);

        using var response = await PostAsync(api, 1, Valid);

        await CheckProblemAsync(
            response, HttpStatusCode.InternalServerError, "An error occurred while processing your request.");
        Assert.Contains("42P01", api.Log);
    }

    [Fact]
    public async Task TheSameSerialNumber_AtTheSameTime_IsSavedOnce()
    {
        for (var round = 1; round <= 20; round++)
        {
            var json = WithSerialNumber($"S-{round}");
            var responses = await Task.WhenAll(PostAsync(_api, 1, json), PostAsync(_api, 1, json));

            Assert.Equal(
                [HttpStatusCode.Created, HttpStatusCode.Conflict], responses.Select(r => r.StatusCode).Order());
            Assert.Equal(round, (await GetPageAsync(_api, "/products/1/entries")).TotalCount);
        }
    }

    [Fact]
    public async Task AnEntryAndTheDeletionOfItsProduct_AtTheSameTime_NeverFail()
    {
        for (var round = 1; round <= 20; round++)
        {
            var product = new Product { Sku = $"R-{round}", Name = "Hammer", Measure = "unit" };
            await SaveAsync(_api, product);

            var deletion = SendAsync(_api, HttpMethod.Delete, $"/products/{product.Id}", "");
            using var added = await PostAsync(_api, product.Id, Valid);
            using var deleted = await deletion;

            var isAdded = added.StatusCode == HttpStatusCode.Created;
            Assert.Equal(
                isAdded
                    ? (HttpStatusCode.Created, HttpStatusCode.Conflict)
                    : (HttpStatusCode.NotFound, HttpStatusCode.NoContent),
                (added.StatusCode, deleted.StatusCode));
            Assert.Equal(isAdded, (await GetProductsAsync(_api)).Any(p => p.Id == product.Id));
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ANewEntry_WaitsForTheDeletionOfItsProduct(bool isDeleted)
    {
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using var delete = new NpgsqlCommand("DELETE FROM products WHERE id = 1", connection, transaction);
        await delete.ExecuteNonQueryAsync(Cancellation);

        var request = PostAsync(_api, 1, Valid);
        await WaitForBlockedQueryAsync(connection, transaction);
        await (isDeleted ? transaction.CommitAsync(Cancellation) : transaction.RollbackAsync(Cancellation));

        using var response = await request;
        if (isDeleted)
        {
            await CheckProblemAsync(response, HttpStatusCode.NotFound, "Product not found");
        }
        else
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            Assert.Single(await GetEntriesAsync(_api, 1));
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ANewEntry_WaitsForAChangeOfMeasure(bool isChanged)
    {
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using var update = new NpgsqlCommand(
            "UPDATE products SET measure = 'weight' WHERE id = 1", connection, transaction);
        await update.ExecuteNonQueryAsync(Cancellation);

        var request = PostAsync(_api, 1, Valid);
        await WaitForBlockedQueryAsync(connection, transaction);
        await (isChanged ? transaction.CommitAsync(Cancellation) : transaction.RollbackAsync(Cancellation));

        using var response = await request;
        if (isChanged)
        {
            await CheckEntryMeasureAsync(response);
            Assert.Empty(await GetEntriesAsync(_api, 1));
        }
        else
        {
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            Assert.Single(await GetEntriesAsync(_api, 1));
        }
    }

    [Fact]
    public async Task ACancelledRequest_StillSaves_AndThrowsNoException()
    {
        var json = WithSerialNumber("S-1");
        await SendAndCancelAsync(_api, database.ConnectionString, HttpMethod.Post, "/products/1/entries", json);
        Assert.Single(await GetEntriesAsync(_api, 1));

        using var again = await PostAsync(_api, 1, json);
        await CheckDuplicateSerialNumberAsync(again);
    }

    private static string WithSerialNumber(string serialNumber) =>
        JsonSerializer.Serialize(new { measure = "unit", quantity = 1, cost = 1, serialNumber });

    private static Task<HttpResponseMessage> PostAsync(ApiFactory api, object productId, string content) =>
        SendAsync(api, HttpMethod.Post, $"/products/{productId}/entries", content);
}
