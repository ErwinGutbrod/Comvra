using System.Net;
using Comvra.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Npgsql;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class DeleteProductTests(DatabaseFixture database) : IAsyncLifetime
{
    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync() => await database.ResetAsync();

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Fact]
    public async Task AProductWithoutEntries_IsDeleted_AndNothingElse()
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "AB-2", Name = "Hammer", Description = "Big", Measure = "unit" });
        await SaveAsync(_api, new Product { Sku = "AB-3", Name = "Saw", Measure = "unit", Entries = { CreateEntry(5), CreateEntry(0) } });
        var products = await GetItemsAsync("/products");
        var entries = await GetItemsAsync("/products/3/entries");

        using var response = await DeleteAsync(_api, 1);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync(Cancellation));
        Assert.Equal([2, 3], (await GetProductsAsync(_api)).Select(p => p.Id).Order());
        Assert.Equal(products[1..], await GetItemsAsync("/products"));
        Assert.Equal(entries, await GetItemsAsync("/products/3/entries"));
    }

    [Fact]
    public async Task ASecondDeletion_IsNotFound()
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });

        using var first = await DeleteAsync(_api, 1);
        using var second = await DeleteAsync(_api, 1);

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        var problem = await ReadProblemAsync(second, HttpStatusCode.NotFound);
        Assert.Equal("Product not found", problem.GetProperty("title").GetString());
    }

    [Fact]
    public async Task TheSku_CanBeUsedAgain_WithAnotherId()
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });
        using var response = await DeleteAsync(_api, 1);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);

        using var added = await SendAsync(
            _api, HttpMethod.Post, "/products", """{"sku":"AB-1","name":"Saw","measure":"unit","price":null}""");

        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var product = Assert.Single(await GetProductsAsync(_api));
        Assert.Equal((2, "AB-1", "Saw"), (product.Id, product.Sku, product.Name));
    }

    [Theory]
    [InlineData(5, "Development")]
    [InlineData(5, "Production")]
    [InlineData(0, "Development")]
    [InlineData(0, "Production")]
    public async Task AProductWithEntries_IsAConflict_AndStays(int quantity, string environment)
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(quantity) } });
        var products = await GetItemsAsync("/products");
        var entries = await GetItemsAsync("/products/1/entries");
        using var api = database.CreateApi(environment: environment);

        using var response = await DeleteAsync(api, 1);

        // These checks cover the whole answer, so it has no internal details such as the constraint.
        var problem = await ReadProblemAsync(response, HttpStatusCode.Conflict);
        Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
        Assert.Equal("https://tools.ietf.org/html/rfc9110#section-15.5.10", problem.GetProperty("type").GetString());
        Assert.Equal("Conflict", problem.GetProperty("title").GetString());
        var error = Assert.Single(problem.GetProperty("errors").EnumerateObject());
        Assert.Equal("entries", error.Name);
        Assert.Equal(
            "Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.",
            Assert.Single(error.Value.EnumerateArray()).GetString());
        Assert.Single(api.Log.Split("Failed executing DbCommand")[1..]);
        Assert.Equal(products, await GetItemsAsync("/products"));
        Assert.Equal(entries, await GetItemsAsync("/products/1/entries"));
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
    public async Task AMissingProduct_IsNotFound(string id, string title)
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });

        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await DeleteAsync(api, id);
            var problem = await ReadProblemAsync(response, HttpStatusCode.NotFound);
            Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
            Assert.Equal(title, problem.GetProperty("title").GetString());
        }

        Assert.Single(await GetProductsAsync(_api));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync(), environment);

        using var response = await DeleteAsync(api, 1);

        var problem = await ReadProblemAsync(response, HttpStatusCode.InternalServerError);
        Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
        Assert.Equal("An error occurred while processing your request.", problem.GetProperty("title").GetString());
        Assert.Contains("42P01", api.Log);
    }

    [Fact]
    public async Task TwoDeletions_AtTheSameTime_AreOneDeletionAndOneNotFound()
    {
        for (var id = 1; id <= 20; id++)
        {
            await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });

            var responses = await Task.WhenAll(DeleteAsync(_api, id), DeleteAsync(_api, id));

            Assert.Equal(
                [HttpStatusCode.NoContent, HttpStatusCode.NotFound], responses.Select(r => r.StatusCode).Order());
            Assert.Empty(await GetProductsAsync(_api));
        }
    }

    [Fact]
    public async Task ADeletionAndAChange_AtTheSameTime_NeverFail()
    {
        for (var id = 1; id <= 20; id++)
        {
            await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });

            var change = SendAsync(
                _api, HttpMethod.Put, $"/products/{id}", """{"sku":"AB-1","name":"Saw","measure":"unit","price":null}""");
            using var deleted = await DeleteAsync(_api, id);
            using var changed = await change;

            Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
            Assert.Contains(changed.StatusCode, new[] { HttpStatusCode.OK, HttpStatusCode.NotFound });
            Assert.Empty(await GetProductsAsync(_api));
        }
    }

    [Theory]
    [InlineData(true, HttpStatusCode.Conflict)]
    [InlineData(false, HttpStatusCode.NoContent)]
    public async Task ADeletion_WaitsForANewEntry(bool isAdded, HttpStatusCode expected)
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });
        await using var connection = new NpgsqlConnection(database.ConnectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using (var insert = new NpgsqlCommand(
            "INSERT INTO inventory_entries (product_id, measure, quantity, cost) VALUES (1, 'unit', 1, 1)",
            connection,
            transaction))
        {
            await insert.ExecuteNonQueryAsync(Cancellation);
        }

        var request = DeleteAsync(_api, 1);
        await WaitForBlockedQueryAsync(connection, transaction);
        await (isAdded ? transaction.CommitAsync(Cancellation) : transaction.RollbackAsync(Cancellation));

        using var response = await request;
        Assert.Equal(expected, response.StatusCode);
        Assert.Equal(isAdded ? 1 : 0, (await GetProductsAsync(_api)).Count);
        await using var count = new NpgsqlCommand("SELECT count(*) FROM inventory_entries", connection);
        Assert.Equal(isAdded ? 1L : 0L, await count.ExecuteScalarAsync(Cancellation));
    }

    // The web app stops waiting after 5 seconds, and then the user can try again.
    [Fact]
    public async Task ACancelledRequest_StillDeletes_AndThrowsNoException()
    {
        await SaveAsync(_api, new Product { Sku = "AB-1", Name = "Drill", Measure = "unit" });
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
        var request = client.DeleteAsync("/products/1", browser.Token);
        await WaitForBlockedQueryAsync(connection, transaction);
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync(_api, "Request finished");
        Assert.DoesNotContain("Exception", _api.Log);
        Assert.DoesNotContain("canceled", _api.Log);
        Assert.Empty(await GetProductsAsync(_api));

        using var again = await DeleteAsync(_api, 1);
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
    }

    private static async Task<HttpResponseMessage> DeleteAsync(ApiFactory api, object id)
    {
        using var client = api.CreateClient();
        return await client.DeleteAsync($"/products/{id}", Cancellation);
    }

    private async Task<string[]> GetItemsAsync(string path) =>
        [.. (await GetPageAsync(_api, path)).Items.Select(item => item.GetRawText())];
}
