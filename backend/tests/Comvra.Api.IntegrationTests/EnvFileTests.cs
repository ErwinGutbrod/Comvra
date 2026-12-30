using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public sealed class EnvFileTests(DatabaseFixture database) : IDisposable
{
    private readonly DirectoryInfo _folder = Directory.CreateTempSubdirectory();

    public void Dispose() => _folder.Delete(recursive: true);

    [Fact]
    public async Task EnvFile_ConnectsTheApi_InDevelopment()
    {
        var envFile = WriteEnvFile(DatabaseFixture.Password);
        using var factory = new ApiFactory(envFile: envFile);
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/health", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public void EnvFile_IsNotRead_OutsideDevelopment()
    {
        using var factory = new ApiFactory("Production", WriteEnvFile("FromFile"));
        Assert.NotEqual("FromFile", ReadPassword(factory));
    }

    [Fact]
    public void EnvironmentVariables_WinOverTheEnvFile()
    {
        var previous = Environment.GetEnvironmentVariable("POSTGRES_PASSWORD");
        Environment.SetEnvironmentVariable("POSTGRES_PASSWORD", "FromEnvironment");
        try
        {
            using var factory = new ApiFactory(envFile: WriteEnvFile("FromFile"));
            Assert.Equal("FromEnvironment", ReadPassword(factory));
        }
        finally
        {
            Environment.SetEnvironmentVariable("POSTGRES_PASSWORD", previous);
        }
    }

    private static string? ReadPassword(ApiFactory factory) =>
        factory.Services.GetRequiredService<IConfiguration>()["POSTGRES_PASSWORD"];

    private string WriteEnvFile(string password)
    {
        var path = Path.Combine(_folder.FullName, ".env");
        File.WriteAllText(path, $"# Comment\nPOSTGRES_PASSWORD={password}\nPOSTGRES_PORT={database.Port}\n");
        return path;
    }
}
