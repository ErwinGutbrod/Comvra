using System.Net;
using Xunit;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public class ApiTests
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("Development", HttpStatusCode.OK)]
    [InlineData("Production", HttpStatusCode.NotFound)]
    public async Task OpenApi_IsServedOnlyInDevelopment(string environment, HttpStatusCode expected)
    {
        using var factory = new ApiFactory(environment);
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/openapi/v1.json", Cancellation);
        Assert.Equal(expected, response.StatusCode);
        if (expected == HttpStatusCode.OK)
        {
            Assert.Contains("COMVRA API", await response.Content.ReadAsStringAsync(Cancellation));
        }
    }

    [Fact]
    public async Task ListeningAddress_ComesFromTheEnvironment()
    {
        Environment.SetEnvironmentVariable("URLS", "http://127.0.0.1:0");
        try
        {
            using var factory = new ApiFactory();
            factory.UseKestrel();
            factory.StartServer();
            using var client = factory.CreateClient();
            Assert.Equal("127.0.0.1", client.BaseAddress!.Host);
            Assert.NotEqual(5080, client.BaseAddress.Port);
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/openapi/v1.json", Cancellation)).StatusCode);
        }
        finally
        {
            Environment.SetEnvironmentVariable("URLS", null);
        }
    }
}
