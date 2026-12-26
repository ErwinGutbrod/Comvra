using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Convra.Api.IntegrationTests;

public class ApiTests
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Health_ReturnsHealthyJson()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/health", Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Cancellation);
        Assert.Equal("Healthy", body.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("Development", HttpStatusCode.OK)]
    [InlineData("Production", HttpStatusCode.NotFound)]
    public async Task OpenApi_IsServedOnlyInDevelopment(string environment, HttpStatusCode expected)
    {
        using var factory = new WebApplicationFactory<Program>()
            .WithWebHostBuilder(b => b.UseEnvironment(environment));
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/openapi/v1.json", Cancellation);
        Assert.Equal(expected, response.StatusCode);
        if (expected == HttpStatusCode.OK)
        {
            Assert.Contains("Convra API", await response.Content.ReadAsStringAsync(Cancellation));
        }
    }

    [Fact]
    public async Task ListeningAddress_ComesFromTheEnvironment()
    {
        Environment.SetEnvironmentVariable("URLS", "http://127.0.0.1:0");
        try
        {
            using var factory = new WebApplicationFactory<Program>();
            factory.UseKestrel();
            factory.StartServer();
            using var client = factory.CreateClient();
            Assert.Equal("127.0.0.1", client.BaseAddress!.Host);
            Assert.NotEqual(5080, client.BaseAddress.Port);
            Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health", Cancellation)).StatusCode);
        }
        finally
        {
            Environment.SetEnvironmentVariable("URLS", null);
        }
    }
}
