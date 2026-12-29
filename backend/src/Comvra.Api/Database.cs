using Convra.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;

namespace Convra.Api;

internal static class Database
{
    public static void AddDatabase(this IServiceCollection services)
    {
        services.AddSingleton(provider =>
            NpgsqlDataSource.Create(GetConnectionString(provider.GetRequiredService<IConfiguration>())));

        services.AddDbContext<ConvraDbContext>((provider, options) =>
            options.UseNpgsql(provider.GetRequiredService<NpgsqlDataSource>()));

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");
    }

    private static NpgsqlConnectionStringBuilder GetConnectionString(IConfiguration configuration)
    {
        var password = configuration["POSTGRES_PASSWORD"];
        if (string.IsNullOrEmpty(password))
        {
            throw new InvalidOperationException(
                "POSTGRES_PASSWORD is not set. For local development, copy .env.example to .env.");
        }

        return new NpgsqlConnectionStringBuilder
        {
            // Not "localhost": it also means ::1, where Compose doesn't listen, and Windows
            // can take about 2 seconds to give up on an address that refuses the connection.
            Host = configuration["POSTGRES_HOST"] ?? "127.0.0.1",
            Port = configuration.GetValue("POSTGRES_PORT", 5432),
            Database = configuration["POSTGRES_DB"] ?? "convra",
            Username = configuration["POSTGRES_USER"] ?? "convra",
            Password = password,
        };
    }
}

internal sealed class DatabaseHealthCheck(IServiceProvider services) : IHealthCheck
{
    // The web app waits 5 seconds for /health, so the check must end well before that.
    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(2);

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeLimit.CancelAfter(TimeLimit);
        try
        {
            // Npgsql can take seconds more to cancel a query, so WaitAsync stops waiting for it.
            await QueryAsync(timeLimit.Token).WaitAsync(timeLimit.Token);
            return HealthCheckResult.Healthy();
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return HealthCheckResult.Unhealthy(
                $"The database didn't answer within {TimeLimit.TotalSeconds} seconds.");
        }
    }

    // Other errors aren't caught: ASP.NET Core logs them and reports Unhealthy.
    private async Task QueryAsync(CancellationToken cancellationToken)
    {
        // Resolved here and not in the constructor, so missing settings are reported as Unhealthy.
        var database = services.GetRequiredService<NpgsqlDataSource>();
        await using var command = database.CreateCommand("SELECT 1");
        await command.ExecuteScalarAsync(cancellationToken);
    }
}
