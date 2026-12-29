using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using Xunit;

namespace Convra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public class HealthTests(DatabaseFixture database)
{
    private const string Healthy = """{"status":"Healthy","checks":{"database":"Healthy"}}""";
    private const string Unhealthy = """{"status":"Unhealthy","checks":{"database":"Unhealthy"}}""";

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Health_IsHealthy_WhenTheDatabaseAnswers()
    {
        using var factory = CreateFactory(DatabaseFixture.Password, database.Port);
        using var client = factory.CreateClient();
        await AssertHealth(client, HttpStatusCode.OK, Healthy);
    }

    [Theory]
    [InlineData("WrongSecret", null, "28P01")]
    [InlineData("WrongSecret", "1", "Failed to connect")]
    [InlineData("WrongSecret", "invalid", "POSTGRES_PORT")]
    [InlineData("", null, "POSTGRES_PASSWORD is not set")]
    public async Task Health_IsUnhealthy_AndTheLogGivesTheReason(string password, string? port, string reason)
    {
        using var factory = CreateFactory(password, port ?? database.Port);
        using var client = factory.CreateClient();
        await AssertHealth(client, HttpStatusCode.ServiceUnavailable, Unhealthy);
        Assert.Contains(reason, factory.Log);
        Assert.DoesNotContain("WrongSecret", factory.Log);
    }

    [Fact]
    public async Task Health_IsUnhealthy_WhenTheHostNeverReplies()
    {
        using var silentHost = new TcpListener(IPAddress.Loopback, 0);
        silentHost.Start();
        var port = ((IPEndPoint)silentHost.LocalEndpoint).Port.ToString();
        using var factory = CreateFactory(DatabaseFixture.Password, port);
        using var client = factory.CreateClient();
        await AssertHealth(client, HttpStatusCode.ServiceUnavailable, Unhealthy);
        Assert.Contains("didn't answer within 2 seconds", factory.Log);
    }

    [Fact]
    public async Task Health_FollowsTheDatabase_WithoutRestartingTheApi()
    {
        using var factory = CreateFactory(DatabaseFixture.Password, database.Port);
        using var client = factory.CreateClient();
        await AssertHealth(client, HttpStatusCode.OK, Healthy);
        await database.Container.PauseAsync(Cancellation);
        try
        {
            await AssertHealth(client, HttpStatusCode.ServiceUnavailable, Unhealthy);
        }
        finally
        {
            await database.Container.UnpauseAsync(CancellationToken.None);
        }

        await AssertHealth(client, HttpStatusCode.OK, Healthy);
    }

    [Theory]
    [InlineData("WrongSecret", "1")]
    [InlineData("", null)]
    public async Task Alive_Answers_WithoutADatabase(string password, string? port)
    {
        using var factory = CreateFactory(password, port ?? database.Port);
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/alive", Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync(Cancellation));
        await AssertHealth(client, HttpStatusCode.ServiceUnavailable, Unhealthy);
    }

    private static ApiFactory CreateFactory(string password, string port) =>
        new(settings: [("POSTGRES_PASSWORD", password), ("POSTGRES_PORT", port)]);

    private static async Task AssertHealth(HttpClient client, HttpStatusCode status, string body)
    {
        var time = Stopwatch.StartNew();
        using var response = await client.GetAsync("/health", Cancellation);
        Assert.True(time.Elapsed < TimeSpan.FromSeconds(3), $"/health took {time.Elapsed}.");
        Assert.Equal(status, response.StatusCode);
        Assert.Equal(body, await response.Content.ReadAsStringAsync(Cancellation));
    }
}
