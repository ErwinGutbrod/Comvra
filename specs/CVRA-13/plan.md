# CVRA-13: plan

## Approach
`compose.yaml` runs PostgreSQL 18, and one root `.env` gives the password and port to both Compose and the API. The API gets one `NpgsqlDataSource` and a small health check that uses it. Where contents are given in a code block below, use them exactly.

The plan was tried in a throwaway copy (Docker 29.10.2, Compose 5.8.1, SDK 10.0.116): build without warnings, no packages with known vulnerabilities, 13 tests passing, format check clean. Windows and Visual Studio could not be tried.

**Files outside `backend/`.** Approving this plan lets backend-dev, for this story only, also change these four files. Nothing else outside `backend/` changes; `.gitignore` and `docs/workflow.md` are already correct.

| File | Change |
|---|---|
| `compose.yaml` | Create |
| `.env.example` | Create |
| `README.md` | Edit two places |
| `frontend/README.md` | Edit one sentence |

Main decisions:
- **Settings:** five `POSTGRES_*` values instead of a connection string, so Compose and the API share the same names. Only the password has no default. `NpgsqlConnectionStringBuilder` joins them, so special characters can't add options. CVRA-14 passes the same `NpgsqlDataSource` to EF Core; CVRA-22 and CVRA-23 set the variables on the container.
- **Placeholder password:** `.env.example` copied unchanged works. This is acceptable because the database listens only on `127.0.0.1` and holds only development data. The README asks to replace it.
- **Own health check, not `AspNetCore.HealthChecks.NpgSql`:** we need a hard time limit. Passing only a cancellation token to Npgsql took 15 seconds with a silent host and 60 seconds with a paused database. `WaitAsync` brings both to 2 seconds. It is also one package less.
- **`.env` has the lowest priority:** it is inserted as the first configuration source, so environment variables and the command line win.

## API contract and data changes
`GET /health`, with no other fields in any case:

| Case | Response |
|---|---|
| The database answers a query | 200 `{"status":"Healthy","checks":{"database":"Healthy"}}` |
| Any failure, or no answer in 2 seconds | 503 `{"status":"Unhealthy","checks":{"database":"Unhealthy"}}` |

`status` keeps its meaning, so the web app needs no change. No tables or other data changes.

API settings:

| Variable | Default | Purpose |
|---|---|---|
| `POSTGRES_PASSWORD` | None | Database password. Without it, `/health` is Unhealthy. |
| `POSTGRES_PORT` | `5432` | Database port, for Compose and the API |
| `POSTGRES_HOST` | `127.0.0.1` | Database server, API only |
| `POSTGRES_DB`, `POSTGRES_USER` | `convra` | Database and user, API only; Compose always uses `convra` |
| `ENV_FILE` | `../../../.env`, from the project folder | File read in Development. The tests use it to avoid the developer's file. |

## Backend / deploy tasks
All tasks go to backend-dev. Save every file as UTF-8 without BOM, with LF and a final newline.

| # | File | Action | For |
|---|---|---|---|
| 1 | `compose.yaml` | Create | AC1, AC2, AC3, AC5 |
| 2 | `.env.example` | Create | AC4, AC5 |
| 3 | `backend/src/Convra.Api/Convra.Api.csproj` | Add a package | AC7 |
| 4 | `backend/src/Convra.Api/EnvFile.cs` | Create | AC6 |
| 5 | `backend/src/Convra.Api/Database.cs` | Create | AC7, AC8, AC9, AC10 |
| 6 | `backend/src/Convra.Api/Program.cs` | Edit | AC6, AC7 |
| 7 | `backend/tests/Convra.Api.IntegrationTests/` | Edit and create | AC11 |
| 8 | `backend/README.md`, `README.md`, `frontend/README.md` | Edit | AC12 |

### 1. `compose.yaml`
```yaml
# Local PostgreSQL. Copy .env.example to .env first; see backend/README.md.
name: convra

services:
  database:
    image: postgres:18
    environment:
      POSTGRES_DB: convra
      POSTGRES_USER: convra
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?copy .env.example to .env and set the password}
    ports:
      - "127.0.0.1:${POSTGRES_PORT:-5432}:5432"
    volumes:
      # From version 18 on, the image keeps its data in a subfolder of this path.
      - database-data:/var/lib/postgresql
    healthcheck:
      # Over TCP, because the image first runs a temporary server that listens only on a socket.
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "convra", "-d", "convra"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 60s
      start_interval: 1s

volumes:
  database-data:
```

### 2. `.env.example`
```ini
# Local settings for Docker Compose and the API. Copy this file to .env, which Git ignores.

# Use only letters and digits: Compose and the API read other characters differently.
POSTGRES_PASSWORD=ReplaceThisPassword

# Port on this computer. Change it if 5432 is in use.
POSTGRES_PORT=5432
```

### 3. `Convra.Api.csproj`
Add `<PackageReference Include="Npgsql" Version="10.0.4" />` after the OpenAPI package. The INI provider is already part of ASP.NET Core.

### 4. `EnvFile.cs`
The content root is the project folder with the start command from any directory. Visual Studio should behave the same; the human checks it.

```csharp
using Microsoft.Extensions.Configuration.Ini;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.FileProviders.Physical;

namespace Convra.Api;

internal static class EnvFile
{
    /// <summary>Reads the .env file in the repository root, in Development only.</summary>
    public static void AddEnvFile(this WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsDevelopment())
        {
            return;
        }

        var path = Path.GetFullPath(
            builder.Configuration["ENV_FILE"] ?? "../../../.env",
            builder.Environment.ContentRootPath);
        if (!File.Exists(path))
        {
            return;
        }

        // First means lowest priority, so environment variables and the command line win.
        builder.Configuration.Sources.Insert(0, new IniConfigurationSource
        {
            // By default, the provider hides files whose name starts with a dot.
            FileProvider = new PhysicalFileProvider(Path.GetDirectoryName(path)!, ExclusionFilters.None),
            Path = Path.GetFileName(path),
        });
    }
}
```

### 5. `Database.cs`
```csharp
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;

namespace Convra.Api;

internal static class Database
{
    public static void AddDatabase(this IServiceCollection services)
    {
        services.AddSingleton(provider =>
            NpgsqlDataSource.Create(GetConnectionString(provider.GetRequiredService<IConfiguration>())));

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
```

### 6. `Program.cs`
Add `using Convra.Api;` as the first line. Replace `builder.Services.AddHealthChecks();` with:

```csharp
builder.AddEnvFile();

builder.Services.AddDatabase();
```

Replace the `ResponseWriter` value with:

```csharp
    ResponseWriter = (context, report) =>
        context.Response.WriteAsJsonAsync(new
        {
            status = report.Status.ToString(),
            checks = report.Entries.ToDictionary(e => e.Key, e => e.Value.Status.ToString()),
        }),
```

### 7. Integration tests
In `Convra.Api.IntegrationTests.csproj`, add `<PackageReference Include="Testcontainers.PostgreSql" Version="4.17.0" />` before `xunit.v3.mtp-off`.

All test classes share one collection: they use one temporary database and run one at a time, which the tests that change environment variables need. Every test starts the API with `ApiFactory`, never with `WebApplicationFactory` directly.

`ApiTests.cs`:
- Delete `Health_ReturnsHealthyJson`; `HealthTests` replaces it.
- Add `[Collection(ApiCollection.Name)]` to the class.
- Replace both factories with `new ApiFactory(environment)` and `new ApiFactory()`.
- In `ListeningAddress_ComesFromTheEnvironment`, request `/openapi/v1.json` instead of `/health`, so it needs no database.
- Remove the four `using` lines that are no longer needed: `System.Net.Http.Json`, `System.Text.Json`, `Microsoft.AspNetCore.Hosting` and `Microsoft.AspNetCore.Mvc.Testing`.

`DatabaseFixture.cs`

```csharp
using Testcontainers.PostgreSql;
using Xunit;

namespace Convra.Api.IntegrationTests;

/// <summary>A temporary PostgreSQL, started once and removed after the tests.</summary>
public sealed class DatabaseFixture : IAsyncLifetime
{
    // The special characters check that a password can't add options to the connection.
    public const string Password = "it's;Host=elsewhere";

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
```

`ApiFactory.cs`

```csharp
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Logging;

namespace Convra.Api.IntegrationTests;

/// <summary>
/// Starts the API for a test. Use it instead of WebApplicationFactory, which would read
/// the developer's .env file and connect to the development database.
/// </summary>
public sealed class ApiFactory(
    string environment = "Development", string envFile = "", params (string Name, string Value)[] settings)
    : WebApplicationFactory<Program>
{
    private readonly LogCollector _log = new();

    public string Log => string.Join('\n', _log.Messages);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environment);
        builder.UseSetting("ENV_FILE", envFile);
        foreach (var (name, value) in settings)
        {
            builder.UseSetting(name, value);
        }

        builder.ConfigureLogging(logging => logging.AddProvider(_log));
    }

    private sealed class LogCollector : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Messages { get; } = new();

        public ILogger CreateLogger(string categoryName) => this;

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter) =>
            Messages.Enqueue($"{formatter(state, exception)} {exception}");

        public void Dispose()
        {
        }
    }
}
```

`HealthTests.cs`

```csharp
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
```

`EnvFileTests.cs`

```csharp
using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Convra.Api.IntegrationTests;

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
```

### 8. READMEs
**`README.md`.** Replace the paragraph that starts "The API and the web app run locally" with:

```markdown
The database, the API and the web app run locally. Start them in that order: see [backend/README.md](backend/README.md) for the database and the API, and [frontend/README.md](frontend/README.md) for the web app.
```

Add these rows at the end of the "Repository layout" table, and change its header from "Folder" to "Path":

```markdown
| `compose.yaml` | Local PostgreSQL database |
| `.env.example` | Template for the local database settings |
```

**`frontend/README.md`.** Replace `The API must be running to see "Healthy"; see` with `The API and its database must be running to see "Healthy"; see`.

**`backend/README.md`:**
- Requirements: add Docker with Compose (Docker Desktop on Windows), for the database and the tests, and access to Docker Hub the first time.
- Commands: say that the tests need Docker running, start their own temporary database, and never use `.env` or the development data.
- Endpoints: replace the `/health` row with the two answers in the contract above. The reason for a failure is in the API log.
- Settings: add the table above. In Development, the `POSTGRES_*` values can also come from the root `.env`, and environment variables have priority. Restart the API after a change.
- Add this section before "Commands":

````markdown
## Database

PostgreSQL 18 runs in Docker. Run these commands from the repository root; they work in PowerShell and Linux.

| Task | Command |
|---|---|
| Create `.env`, once | `cp .env.example .env`, then replace the password in `.env` |
| Start | `docker compose up -d --wait` |
| Stop, keeping the data | `docker compose down` |
| Reset, **deleting all the data** | `docker compose down -v` |

Use only letters and digits in the password, because Compose and the API read other characters differently.

**Change the port**, for example because another PostgreSQL uses 5432: edit `POSTGRES_PORT` in `.env`, then run the start command and restart the API.

**Change the password:** PostgreSQL reads `POSTGRES_PASSWORD` only when it creates the database, so editing `.env` is not enough. Either reset the database, or keep the data this way:

1. With the database running, run `docker compose exec database psql -U convra -c "ALTER USER convra PASSWORD 'NewPassword'"`, with your new password.
2. Put the same password in `.env` and restart the API.

After the database restarts, the first `/health` request can still answer "Unhealthy", because the API finds that its old connection is closed. The next one is correct.
````

## Frontend tasks
None. frontend-dev is not needed.

## Test strategy
| Criteria | Automated | Tester or human |
|---|---|---|
| AC1 | - | Tester: follow the README in a fresh clone. Human: the same in PowerShell. |
| AC2 | - | `docker compose ps` shows `127.0.0.1:5432`; `SHOW server_version` is 18.x. Change `POSTGRES_PORT` and confirm that Compose and the API both follow. |
| AC3 | - | Save a row; check it after `restart` and after `down` and `up`; confirm that `down -v` deletes it. |
| AC4 | - | Search the files and `git log -p develop..HEAD`; run `git check-ignore .env`. The only passwords are the placeholder and the made-up test values. |
| AC5 | - | Run `docker compose config` without `.env`, and with an empty password. |
| AC6 | `EnvFileTests` | Start command from the root and from another folder. As Production, with `--no-launch-profile`, `.env` is not read. Human: Visual Studio. |
| AC7 | `Health_IsHealthy_WhenTheDatabaseAnswers` | `curl` with the Compose database |
| AC8 | `Health_IsUnhealthy_AndTheLogGivesTheReason`, `Health_IsUnhealthy_WhenTheHostNeverReplies` | Start the API with the database stopped |
| AC9 | `Health_FollowsTheDatabase_WithoutRestartingTheApi`, which pauses the database | Stop and start the database with Compose |
| AC10 | Exact body and log checks in `HealthTests` | Read the log of a real failure |
| AC11 | - | All backend and frontend commands. Put an invalid line in the root `.env`: the tests must still pass, which shows that they don't read it. |
| AC12 | - | Read the READMEs against the spec |

Human check on Windows, before the merge, with Docker Desktop: create `.env`, start the database, start the API in Visual Studio, start the web app and see "Healthy". Stop the database, reload, and see "Unhealthy".

## Risks
- **One wrong answer after a restart.** If nobody calls `/health` while the database is down, the first call after it returns is "Unhealthy" and the next is "Healthy". Accepted and documented; a retry would add code for little benefit.
- **An invalid line in `.env`**, for example one without `=`, stops the API at startup with an error that names the file and shows that line. This is clearer than ignoring the file, but the line could contain the password, on the developer's own console only.
- **Kubernetes can set `POSTGRES_PORT` by itself** to a value like `tcp://...` if a Service is called `postgres`. CVRA-23 must use another name or set `enableServiceLinks: false`.
- **The 2-second limit is close to Windows' delay for refused connections.** The default host is `127.0.0.1` and not `localhost` for this reason.
- **`docker compose down` also needs `.env`**, because Compose checks the password in every command.
- **Tests need Docker and Docker Hub.** CVRA-15 must use a runner that has both.
- **`postgres:18` gets minor updates**, so two PCs can have different minor versions until they run `docker compose pull`.
