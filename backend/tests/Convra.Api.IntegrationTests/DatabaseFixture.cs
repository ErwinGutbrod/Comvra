using Testcontainers.PostgreSql;
using Xunit;

namespace Convra.Api.IntegrationTests;

/// <summary>A temporary PostgreSQL, started once and removed after the tests.</summary>
public sealed class DatabaseFixture : IAsyncLifetime
{
    // The special characters check that a password can't add options to the connection.
    public const string Password = "it's;Host=elsewhere";

    public DatabaseFixture()
    {
        // Values set in the developer's shell would point the tests at the development database.
        foreach (var name in new[] { "HOST", "PORT", "DB", "USER", "PASSWORD" })
        {
            Environment.SetEnvironmentVariable($"POSTGRES_{name}", null);
        }
    }

    public PostgreSqlContainer Container { get; } = new PostgreSqlBuilder("postgres:18")
        .WithDatabase("convra")
        .WithUsername("convra")
        .WithPassword(Password)
        .Build();

    public string Port => Container.GetMappedPublicPort(5432).ToString();

    public async ValueTask InitializeAsync() => await Container.StartAsync();

    public async ValueTask DisposeAsync() => await Container.DisposeAsync();
}

/// <summary>Test classes in this collection share the database and run one at a time.</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<DatabaseFixture>
{
    public const string Name = "API";
}
