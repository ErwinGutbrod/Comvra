using Comvra.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Testcontainers.PostgreSql;
using Xunit;

namespace Comvra.Api.IntegrationTests;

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
        .WithDatabase("comvra")
        .WithUsername("comvra")
        .WithPassword(Password)
        .Build();

    public string Port => Container.GetMappedPublicPort(5432).ToString();

    // Not Container.GetConnectionString(), which doesn't escape the password.
    public string ConnectionString => new NpgsqlConnectionStringBuilder
    {
        Host = "127.0.0.1",
        Port = Container.GetMappedPublicPort(5432),
        Database = "comvra",
        Username = "comvra",
        Password = Password,
    }.ConnectionString;

    public async ValueTask InitializeAsync()
    {
        await Container.StartAsync();
        using var api = CreateApi();
        using var scope = api.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ComvraDbContext>().Database.MigrateAsync();
    }

    /// <summary>The API connected to this server, by default to the database that has the tables.</summary>
    public ApiFactory CreateApi(string name = "comvra", string environment = "Development") =>
        new(environment, settings: [("POSTGRES_PASSWORD", Password), ("POSTGRES_PORT", Port), ("POSTGRES_DB", name)]);

    /// <summary>Deletes all the data. Call it before each test that saves or lists data.</summary>
    public Task ResetAsync() => ExecuteAsync("TRUNCATE products RESTART IDENTITY CASCADE");

    /// <summary>
    /// Creates a database without tables and returns its name. Its locale is not the one of the
    /// main database, to prove that the API doesn't depend on it.
    /// </summary>
    public async Task<string> CreateEmptyDatabaseAsync()
    {
        var name = $"test_{Guid.NewGuid():N}";
        await ExecuteAsync($"CREATE DATABASE {name} TEMPLATE template0 LOCALE 'C'");
        return name;
    }

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    public async ValueTask DisposeAsync() => await Container.DisposeAsync();
}

/// <summary>Test classes in this collection share the database and run one at a time.</summary>
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<DatabaseFixture>
{
    public const string Name = "API";
}
