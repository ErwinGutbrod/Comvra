using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Convra.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;
using static Convra.Api.IntegrationTests.TestHelpers;

namespace Convra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class AddProductTests(DatabaseFixture database) : IAsyncLifetime
{
    private const string Duplicate = "A product with this SKU already exists.";

    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await database.ResetAsync();

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task AValidProduct_IsSaved_AndReturned()
    {
        using var response = await PostAsync(
            _api, """{"id":99,"sku":"AB-1","name":"Drill","description":"Big","totalQuantity":5}""");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(response.Headers.Location);
        Assert.Equal(
            """{"id":1,"sku":"AB-1","name":"Drill","description":"Big","totalQuantity":0}""",
            await response.Content.ReadAsStringAsync(Cancellation));
        var product = Assert.Single(await GetProductsAsync());
        Assert.Equal((1, "AB-1", "Drill", "Big"), (product.Id, product.Sku, product.Name, product.Description));
    }

    [Theory]
    [InlineData(" ")]
    [InlineData("\t")]
    [InlineData("\r\n")]
    [InlineData("\u00A0")]
    [InlineData("\u0085")]
    public async Task SpacesAtTheEnds_AreRemoved(string space)
    {
        using var response = await PostAsync(_api, new
        {
            sku = $"{space}aB  1{space}",
            name = $"{space}Big  Drill{space}",
            description = $"{space}One\n\tTwo{space}",
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var product = Assert.Single(await GetProductsAsync());
        Assert.Equal(
            ("aB  1", "Big  Drill", "One\n\tTwo"), (product.Sku, product.Name, product.Description));
    }

    [Theory]
    [InlineData("""{"sku":"1","name":"Drill"}""")]
    [InlineData("""{"sku":"1","name":"Drill","description":null}""")]
    [InlineData("""{"sku":"1","name":"Drill","description":" \n\t "}""")]
    public async Task ABlankDescription_IsSavedAsNull(string json)
    {
        using var response = await PostAsync(_api, json);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(Assert.Single(await GetProductsAsync()).Description);
    }

    [Fact]
    public async Task TheMaximumLengths_AreAccepted_AndHtmlIsText()
    {
        var sku = string.Concat(Enumerable.Repeat("\U0001F600", 25));
        var name = "<b>&amp;</b>".PadRight(200, 'a');
        var description = new string('a', 1000);

        using var response = await PostAsync(_api, new { sku = $" {sku} ", name, description });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var answer = await response.Content.ReadFromJsonAsync<JsonElement>(Cancellation);
        Assert.Equal(name, answer.GetProperty("name").GetString());
        var product = Assert.Single(await GetProductsAsync());
        Assert.Equal((sku, name, description), (product.Sku, product.Name, product.Description));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task ADuplicateSku_IsAConflict_IgnoringCaseAndSpaces(string environment)
    {
        using var api = database.CreateApi(environment: environment);
        using var first = await PostAsync(api, new { sku = "ABC-1", name = "Drill" });
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        foreach (var sku in new[] { "ABC-1", "abc-1", " abc-1 " })
        {
            using var response = await PostAsync(api, new { sku, name = "Saw" });
            var problem = await ReadProblemAsync(response, HttpStatusCode.Conflict);
            Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
            Assert.Equal("https://tools.ietf.org/html/rfc9110#section-15.5.10", problem.GetProperty("type").GetString());
            Assert.Equal("Conflict", problem.GetProperty("title").GetString());
            Assert.Equal($$"""{"sku":["{{Duplicate}}"]}""", problem.GetProperty("errors").GetRawText());
        }

        Assert.Equal("Drill", Assert.Single(await GetProductsAsync()).Name);
    }

    [Fact]
    public async Task TheSameName_WithAnotherSku_IsAccepted()
    {
        foreach (var sku in new[] { "1", "2" })
        {
            using var response = await PostAsync(_api, new { sku, name = "Drill" });
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        }

        Assert.Equal(2, (await GetProductsAsync()).Count);
    }

    // The database decides which letters differ only in case.
    [Theory]
    [InlineData("ÑANDÚ", "ñandú", HttpStatusCode.Conflict)]
    [InlineData("ΑΒΓ", "αβγ", HttpStatusCode.Conflict)]
    [InlineData("STRASSE", "straße", HttpStatusCode.Created)]
    [InlineData("n", "ñ", HttpStatusCode.Created)]
    public async Task UnusualLetters_AreComparedByTheDatabase(string first, string second, HttpStatusCode expected)
    {
        using var saved = await PostAsync(_api, new { sku = first, name = "Drill" });
        Assert.Equal(HttpStatusCode.Created, saved.StatusCode);

        using var response = await PostAsync(_api, new { sku = second, name = "Drill" });
        Assert.Equal(expected, response.StatusCode);
    }

    [Fact]
    public async Task TheSameSku_AtTheSameTime_IsSavedOnce()
    {
        var responses = await Task.WhenAll(
            Enumerable.Range(1, 20).Select(n => PostAsync(_api, new { sku = "ab-1", name = $"Drill {n}" })));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
        Assert.Equal(19, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        Assert.Single(await GetProductsAsync());
    }

    public static TheoryData<string, string> InvalidProducts => new()
    {
        { "{}", """{"sku":["Enter a SKU."],"name":["Enter a name."]}""" },
        { """{"sku":null,"name":null}""", """{"sku":["Enter a SKU."],"name":["Enter a name."]}""" },
        { """{"sku":" \t\u00A0","name":"\n"}""", """{"sku":["Enter a SKU."],"name":["Enter a name."]}""" },
        { """{"sku":"1"}""", """{"name":["Enter a name."]}""" },
        {
            $$"""{"sku":"{{new string('a', 51)}}","name":"{{new string('a', 201)}}","description":"{{new string('a', 1001)}}"}""",
            """
            {"sku":["The SKU can have at most 50 characters."],"name":["The name can have at most 200 characters."],"description":["The description can have at most 1,000 characters."]}
            """
        },
        {
            """{"sku":"a\u0000b","name":"a\nb","description":"a\u0000b"}""",
            """
            {"sku":["The SKU has line breaks or other characters that can't be used."],"name":["The name has line breaks or other characters that can't be used."],"description":["The description has characters that can't be used."]}
            """
        },
        {
            """{"sku":"a\u2028b","name":"a\u001Fb","description":"a\t\r\n\u2028b"}""",
            """
            {"sku":["The SKU has line breaks or other characters that can't be used."],"name":["The name has line breaks or other characters that can't be used."]}
            """
        },
    };

    [Theory]
    [MemberData(nameof(InvalidProducts))]
    public async Task InvalidFields_AreAllRejected_WithTheirJsonNames(string json, string expected)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await PostAsync(api, json);
            var problem = await ReadProblemAsync(response, HttpStatusCode.BadRequest);
            Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
            Assert.True(
                JsonElement.DeepEquals(JsonElement.Parse(expected), problem.GetProperty("errors")),
                problem.GetProperty("errors").GetRawText());
        }

        Assert.Empty(await GetProductsAsync());
    }

    [Theory]
    [InlineData("{", HttpStatusCode.BadRequest)]
    [InlineData("", HttpStatusCode.BadRequest)]
    [InlineData("null", HttpStatusCode.BadRequest)]
    [InlineData("[]", HttpStatusCode.BadRequest)]
    [InlineData("""{"sku":1,"name":"Drill"}""", HttpStatusCode.BadRequest)]
    [InlineData("""{"sku":"\ud83d","name":"Drill"}""", HttpStatusCode.BadRequest)]
    [InlineData("""{"sku":"1","name":"Drill"}""", HttpStatusCode.UnsupportedMediaType, "text/plain")]
    public async Task AnUnreadableRequest_IsRejected_WithoutErrors(
        string content, HttpStatusCode expected, string contentType = "application/json")
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await PostAsync(api, content, contentType);
            var problem = await ReadProblemAsync(response, expected);
            Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
        }

        Assert.Empty(await GetProductsAsync());
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync(), environment);

        using var response = await PostAsync(api, new { sku = "1", name = "Drill" });

        var problem = await ReadProblemAsync(response, HttpStatusCode.InternalServerError);
        Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
        Assert.Equal("An error occurred while processing your request.", problem.GetProperty("title").GetString());
        Assert.Contains("42P01", api.Log);
    }

    // The web app stops waiting after 5 seconds, and then the user can save again.
    [Fact]
    public async Task ACancelledRequest_StillSaves_AndThrowsNoException()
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
        var request = client.PostAsJsonAsync("/products", new { sku = "1", name = "Drill" }, browser.Token);
        await WaitForLogAsync(_api, "Executing DbCommand");
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync(_api, "Request finished");
        Assert.DoesNotContain("Exception", _api.Log);
        Assert.DoesNotContain("canceled", _api.Log);
        Assert.Equal("Drill", Assert.Single(await GetProductsAsync()).Name);

        using var again = await PostAsync(_api, new { sku = "1", name = "Drill" });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    private static Task<HttpResponseMessage> PostAsync(ApiFactory api, object product) =>
        PostAsync(api, JsonSerializer.Serialize(product));

    private static async Task<HttpResponseMessage> PostAsync(
        ApiFactory api, string content, string contentType = "application/json")
    {
        using var client = api.CreateClient();
        return await client.PostAsync(
            "/products", new StringContent(content, Encoding.UTF8, contentType), Cancellation);
    }

    private async Task<List<Product>> GetProductsAsync()
    {
        using var scope = _api.Services.CreateScope();
        return await GetContext(scope).Products.AsNoTracking().ToListAsync(Cancellation);
    }
}
