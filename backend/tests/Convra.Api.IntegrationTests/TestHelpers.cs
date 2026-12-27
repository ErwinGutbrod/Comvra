using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Convra.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Convra.Api.IntegrationTests;

/// <summary>Shared by the tests of the endpoints.</summary>
internal static class TestHelpers
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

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

    public static ConvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ConvraDbContext>();

    public static async Task SaveAsync(ApiFactory api, params Product[] products)
    {
        using var scope = api.Services.CreateScope();
        var context = GetContext(scope);
        context.AddRange(products);
        await context.SaveChangesAsync(Cancellation);
    }

    public static async Task<List<Product>> GetProductsAsync(ApiFactory api)
    {
        using var scope = api.Services.CreateScope();
        return await GetContext(scope).Products.AsNoTracking().ToListAsync(Cancellation);
    }

    public static InventoryEntry CreateEntry(int quantity, DateOnly? expiryDate = null) =>
        new() { Quantity = quantity, Cost = 1, Price = 2, ExpiryDate = expiryDate };

    public static async Task<(List<JsonElement> Items, int TotalCount, int Page)> GetPageAsync(ApiFactory api, string path)
    {
        using var client = api.CreateClient();
        var page = await client.GetFromJsonAsync<JsonElement>(path, Cancellation);
        Assert.Equal(["items", "totalCount", "page"], GetNames(page));
        return (
            [.. page.GetProperty("items").EnumerateArray()],
            page.GetProperty("totalCount").GetInt32(),
            page.GetProperty("page").GetInt32());
    }

    public static async Task<JsonElement> GetProblemAsync(ApiFactory api, string path, HttpStatusCode status)
    {
        using var client = api.CreateClient();
        using var response = await client.GetAsync(path, Cancellation);
        return await ReadProblemAsync(response, status);
    }

    public static async Task<HttpResponseMessage> SendAsync(
        ApiFactory api, HttpMethod method, string path, string content, string contentType = "application/json")
    {
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(method, path)
        {
            Content = new StringContent(content, Encoding.UTF8, contentType),
        };
        return await client.SendAsync(request, Cancellation);
    }

    public static async Task<JsonElement> ReadProblemAsync(HttpResponseMessage response, HttpStatusCode status)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(Cancellation);
        Assert.Equal((int)status, problem.GetProperty("status").GetInt32());
        return problem;
    }

    public static IEnumerable<string> GetNames(JsonElement element) =>
        element.EnumerateObject().Select(property => property.Name);

    public static async Task WaitForLogAsync(ApiFactory api, string text)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeLimit.CancelAfter(TimeSpan.FromSeconds(20));
        while (!api.Log.Contains(text))
        {
            await Task.Delay(20, timeLimit.Token);
        }
    }

    /// <summary>Waits until a query of the API is waiting for the lock of the transaction.</summary>
    public static async Task WaitForBlockedQueryAsync(NpgsqlConnection connection, NpgsqlTransaction transaction)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeLimit.CancelAfter(TimeSpan.FromSeconds(20));
        await using var command = new NpgsqlCommand(
            "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY (pg_blocking_pids(pid)))",
            connection,
            transaction);
        while (await command.ExecuteScalarAsync(timeLimit.Token) is not true)
        {
            await Task.Delay(20, timeLimit.Token);
        }
    }
}
