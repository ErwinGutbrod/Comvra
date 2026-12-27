using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Convra.Api.Data;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Convra.Api.IntegrationTests;

/// <summary>Shared by the tests of the endpoints.</summary>
internal static class TestHelpers
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    public static ConvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ConvraDbContext>();

    public static async Task SaveAsync(ApiFactory api, params Product[] products)
    {
        using var scope = api.Services.CreateScope();
        var context = GetContext(scope);
        context.AddRange(products);
        await context.SaveChangesAsync(Cancellation);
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
}
