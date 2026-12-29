using System.Net;
using Comvra.Api.Data;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Comvra.Api.IntegrationTests;

[Collection(ApiCollection.Name)]
public class MigrationTests(DatabaseFixture database)
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Migrations_CreateTheTables_AndCanRunAgain()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        using var scope = api.Services.CreateScope();
        var context = GetContext(scope);
        Assert.Empty(await ReadTablesAsync(context));

        for (var run = 1; run <= 2; run++)
        {
            await context.Database.MigrateAsync(Cancellation);
            Assert.Equal(
                ["__EFMigrationsHistory", "inventory_entries", "products"], await ReadTablesAsync(context));
            Assert.Empty(await context.Database.GetPendingMigrationsAsync(Cancellation));
        }
    }

    [Fact]
    public void Migrations_IncludeEveryModelChange()
    {
        using var api = database.CreateApi();
        using var scope = api.Services.CreateScope();
        Assert.False(
            GetContext(scope).Database.HasPendingModelChanges(),
            "The model has changes without a migration. Add one: see backend/README.md.");
    }

    [Fact]
    public async Task StartingTheApi_DoesNotCreateTables()
    {
        using var api = database.CreateApi(await database.CreateEmptyDatabaseAsync());
        using var client = api.CreateClient();
        using var response = await client.GetAsync("/health", Cancellation);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var scope = api.Services.CreateScope();
        Assert.Empty(await ReadTablesAsync(GetContext(scope)));
    }

    [Fact]
    public async Task EfCore_UsesTheExistingDataSource()
    {
        var settings = new NpgsqlConnectionStringBuilder(database.ConnectionString) { ApplicationName = "existing" };
        await using var dataSource = NpgsqlDataSource.Create(settings);

        // Without a password, a connection of its own would fail.
        using var api = new ApiFactory();
        using var apiWithDataSource = api.WithWebHostBuilder(builder =>
            builder.ConfigureTestServices(services => services.AddSingleton(dataSource)));
        using var scope = apiWithDataSource.Services.CreateScope();
        var name = await GetContext(scope).Database
            .SqlQuery<string>($"""SELECT current_setting('application_name') AS "Value" """)
            .SingleAsync(Cancellation);
        Assert.Equal("existing", name);
    }

    private static ComvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ComvraDbContext>();

    private static Task<List<string>> ReadTablesAsync(ComvraDbContext context) =>
        context.Database
            .SqlQuery<string>(
                $"""
                SELECT table_name::text COLLATE "C" AS "Value" FROM information_schema.tables
                WHERE table_schema = 'public' ORDER BY 1
                """)
            .ToListAsync(Cancellation);
}
