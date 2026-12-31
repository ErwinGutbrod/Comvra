using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Comvra.Api.Data;
using Xunit;
using static Comvra.Api.IntegrationTests.TestHelpers;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class DeleteEntryTests(DatabaseFixture database) : IAsyncLifetime
{
    private const string Valid = """{"measure":"unit","quantity":1,"cost":1}""";

    private readonly ApiFactory _api = database.CreateApi();

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public async ValueTask InitializeAsync()
    {
        await database.ResetAsync();
        await SaveAsync(_api, new Product { Sku = "1", Name = "Drill", Measure = "unit", Entries = { CreateEntry(5) } });
        await SaveAsync(_api, new Product { Sku = "2", Name = "Saw", Measure = "unit" });
    }

    public async ValueTask DisposeAsync() => await _api.DisposeAsync();

    [Theory]
    [InlineData(5)]
    [InlineData(0)]
    public async Task AnEntry_IsDeleted_AndNothingElse(int quantity)
    {
        var product = new Product { Sku = "3", Name = "Hammer", Measure = "unit", Entries = { CreateEntry(quantity), CreateEntry(7) } };
        await SaveAsync(_api, product);
        var entries = await GetEntriesAsync(_api, product.Id);
        var otherProduct = await GetEntriesAsync(_api, 1);

        var id = product.Entries.Single(e => e.Quantity == quantity).Id;
        using var response = await DeleteAsync(_api, product.Id, id);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync(Cancellation));
        Assert.Equal(entries.Where(e => !e.StartsWith($$"""{"id":{{id}},""")), await GetEntriesAsync(_api, product.Id));
        Assert.Equal(7, await GetTotalAsync(_api, product.Id));
        Assert.Equal(otherProduct, await GetEntriesAsync(_api, 1));
    }

    [Fact]
    public async Task ASecondDeletion_IsNotFound()
    {
        using var first = await DeleteAsync(_api, 1, 1);
        using var second = await DeleteAsync(_api, 1, 1);

        Assert.Equal(HttpStatusCode.NoContent, first.StatusCode);
        await CheckProblemAsync(second, HttpStatusCode.NotFound, "Entry not found");
    }

    [Fact]
    public async Task AfterItsLastEntry_TheProductCanBeDeleted()
    {
        using var entry = await DeleteAsync(_api, 1, 1);
        Assert.Equal(HttpStatusCode.NoContent, entry.StatusCode);
        Assert.Empty(await GetEntriesAsync(_api, 1));
        Assert.Equal(0, await GetTotalAsync(_api, 1));

        using var product = await SendAsync(_api, HttpMethod.Delete, "/products/1", "");
        Assert.Equal(HttpStatusCode.NoContent, product.StatusCode);
    }

    // The web app uses the title to know which of the two no longer exists.
    [Theory]
    [MemberData(nameof(MissingEntries), MemberType = typeof(TestHelpers))]
    public async Task AMissingEntryOrProduct_IsNotFound(string productId, string entryId, string title)
    {
        foreach (var environment in new[] { "Development", "Production" })
        {
            using var api = database.CreateApi(environment: environment);
            using var response = await DeleteAsync(api, productId, entryId);
            await CheckProblemAsync(response, HttpStatusCode.NotFound, title);
        }

        Assert.Single(await GetEntriesAsync(_api, 1));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public async Task AFailure_HidesTheReason_AndLogsIt(string environment)
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync(), environment);

        using var response = await DeleteAsync(api, 1, 1);

        await CheckProblemAsync(
            response, HttpStatusCode.InternalServerError, "An error occurred while processing your request.");
        Assert.Contains("42P01", api.Log);
    }

    [Fact]
    public async Task TwoDeletions_AtTheSameTime_AreOneDeletionAndOneNotFound()
    {
        for (var round = 1; round <= 20; round++)
        {
            var id = await AddAsync();

            var responses = await Task.WhenAll(DeleteAsync(_api, 2, id), DeleteAsync(_api, 2, id));

            Assert.Equal(
                [HttpStatusCode.NoContent, HttpStatusCode.NotFound], responses.Select(r => r.StatusCode).Order());
            Assert.Empty(await GetEntriesAsync(_api, 2));
        }
    }

    [Fact]
    public async Task ADeletionAndAChange_AtTheSameTime_NeverFail()
    {
        for (var round = 1; round <= 20; round++)
        {
            var id = await AddAsync();

            var change = SendAsync(_api, HttpMethod.Put, $"/products/2/entries/{id}", Valid);
            using var deleted = await DeleteAsync(_api, 2, id);
            using var changed = await change;

            Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
            Assert.Contains(changed.StatusCode, new[] { HttpStatusCode.OK, HttpStatusCode.NotFound });
            Assert.Empty(await GetEntriesAsync(_api, 2));
        }
    }

    [Fact]
    public async Task ACancelledRequest_StillDeletes_AndThrowsNoException()
    {
        await SendAndCancelAsync(_api, database.ConnectionString, HttpMethod.Delete, "/products/1/entries/1", "");
        Assert.Empty(await GetEntriesAsync(_api, 1));

        using var again = await DeleteAsync(_api, 1, 1);
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
    }

    private static async Task<HttpResponseMessage> DeleteAsync(ApiFactory api, object productId, object entryId)
    {
        using var client = api.CreateClient();
        return await client.DeleteAsync($"/products/{productId}/entries/{entryId}", Cancellation);
    }

    private async Task<int> AddAsync()
    {
        using var response = await SendAsync(_api, HttpMethod.Post, "/products/2/entries", Valid);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(Cancellation)).GetProperty("id").GetInt32();
    }
}
