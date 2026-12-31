using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Comvra.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Comvra.Api.IntegrationTests;

/// <summary>Shared by the tests of the endpoints.</summary>
internal static class TestHelpers
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    private const string NoMeasure =
        """{"measure":["Falta cómo se vende el producto. Mandá \"unit\" o \"weight\"."]}""";

    public static TheoryData<string, string> InvalidProducts => new()
    {
        {
            "{}",
            """{"sku":["Escribí un código."],"name":["Escribí un nombre."],"measure":["Falta cómo se vende el producto. Mandá \"unit\" o \"weight\"."],"price":["Falta el precio. Para guardar el producto sin precio, mandá null."]}"""
        },
        { """{"sku":null,"name":null,"measure":"unit","price":null}""", """{"sku":["Escribí un código."],"name":["Escribí un nombre."]}""" },
        { """{"sku":" \t\u00A0","name":"\n","measure":"unit","price":null}""", """{"sku":["Escribí un código."],"name":["Escribí un nombre."]}""" },
        { """{"sku":"1","measure":"unit","price":0}""", """{"name":["Escribí un nombre."]}""" },
        {
            $$"""{"sku":"{{new string('a', 51)}}","name":"{{new string('a', 201)}}","description":"{{new string('a', 1001)}}","measure":"unit","price":-1}""",
            """
            {"sku":["El código puede tener hasta 50 caracteres."],"name":["El nombre puede tener hasta 200 caracteres."],"description":["La descripción puede tener hasta 1.000 caracteres."],"price":["El precio no puede ser menor que 0."]}
            """
        },
        {
            """{"sku":"a\u0000b","name":"a\nb","description":"a\u0000b","measure":"unit","price":10000000000}""",
            """
            {"sku":["El código tiene más de un renglón o símbolos que no se pueden usar."],"name":["El nombre tiene más de un renglón o símbolos que no se pueden usar."],"description":["La descripción tiene símbolos que no se pueden usar."],"price":["El precio no puede ser mayor que 9.999.999.999,99 pesos."]}
            """
        },
        {
            """{"sku":"a\u2028b","name":"a\u001Fb","description":"a\t\r\n\u2028b","measure":"unit","price":12.555}""",
            """
            {"sku":["El código tiene más de un renglón o símbolos que no se pueden usar."],"name":["El nombre tiene más de un renglón o símbolos que no se pueden usar."],"price":["El precio puede tener 2 decimales como máximo."]}
            """
        },
        // Only the measure is wrong.
        { """{"sku":"1","name":"Drill","price":1}""", NoMeasure },
        { """{"sku":"1","name":"Drill","measure":null,"price":1}""", NoMeasure },
        { """{"sku":"1","name":"Drill","measure":"","price":1}""", NoMeasure },
        { """{"sku":"1","name":"Drill","measure":"liter","price":1}""", NoMeasure },
        { """{"sku":"1","name":"Drill","measure":"Weight","price":1}""", NoMeasure },
        // Only the price is wrong. It gives only the first error.
        {
            """{"sku":"1","name":"Drill","measure":"unit"}""",
            """{"price":["Falta el precio. Para guardar el producto sin precio, mandá null."]}"""
        },
        { """{"sku":"1","name":"Drill","measure":"unit","price":-0.01}""", """{"price":["El precio no puede ser menor que 0."]}""" },
        { """{"sku":"1","name":"Drill","measure":"unit","price":-0.001}""", """{"price":["El precio no puede ser menor que 0."]}""" },
        {
            """{"sku":"1","name":"Drill","measure":"unit","price":9999999999.991}""",
            """{"price":["El precio no puede ser mayor que 9.999.999.999,99 pesos."]}"""
        },
        {
            """{"sku":"1","name":"Drill","measure":"unit","price":0.001}""",
            """{"price":["El precio puede tener 2 decimales como máximo."]}"""
        },
    };

    /// <summary>A price that isn't a number, or that is too large to read.</summary>
    public static TheoryData<string> UnreadablePrices =>
    [
        "\"5\"",
        "\"\"",
        "\"abc\"",
        "true",
        "{}",
        "[]",
        "1e30",
    ];

    public static TheoryData<string, string> InvalidEntries => new()
    {
        {
            "{}",
            """{"measure":["Falta cómo se vende el producto. Mandá \"unit\" o \"weight\"."],"quantity":["Escribí una cantidad."],"cost":["Escribí un costo."]}"""
        },
        {
            """{"measure":"unit","quantity":null,"cost":null,"expiryDate":null,"serialNumber":null,"location":null}""",
            """{"quantity":["Escribí una cantidad."],"cost":["Escribí un costo."]}"""
        },
        {
            """{"measure":"unit","quantity":-1,"cost":-0.01}""",
            """
            {"quantity":["La cantidad no puede ser menor que 0."],"cost":["El costo no puede ser menor que 0."]}
            """
        },
        {
            """{"measure":"unit","quantity":1,"cost":10000000000}""",
            """
            {"cost":["El costo no puede ser mayor que 9.999.999.999,99 pesos."]}
            """
        },
        {
            $$"""{"measure":"unit","quantity":2,"cost":12.505,"expiryDate":"1899-12-31","serialNumber":"{{new string('a', 101)}}","location":"{{new string('a', 101)}}"}""",
            """
            {"quantity":["Si hay número de serie, la cantidad solo puede ser 0 o 1."],"cost":["El costo puede tener 2 decimales como máximo."],"expiryDate":["Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026."],"serialNumber":["El número de serie puede tener hasta 100 caracteres."],"location":["La ubicación puede tener hasta 100 caracteres."]}
            """
        },
        {
            """{"measure":"unit","quantity":1,"cost":1,"expiryDate":"0027-12-31","serialNumber":"a\nb","location":"a\u0000b"}""",
            """
            {"expiryDate":["Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026."],"serialNumber":["El número de serie tiene más de un renglón o símbolos que no se pueden usar."],"location":["La ubicación tiene más de un renglón o símbolos que no se pueden usar."]}
            """
        },
        {
            """{"measure":"unit","quantity":2,"cost":1,"serialNumber":"S"}""",
            """{"quantity":["Si hay número de serie, la cantidad solo puede ser 0 o 1."]}"""
        },
        // The measure. The quantity then has an error only when it is missing or negative.
        { """{"quantity":1,"cost":1}""", NoMeasure },
        { """{"measure":null,"quantity":1,"cost":1}""", NoMeasure },
        { """{"measure":"","quantity":1.5,"cost":1}""", NoMeasure },
        { """{"measure":"liter","quantity":2,"cost":1,"serialNumber":"S"}""", NoMeasure },
        { """{"measure":"Weight","quantity":1e10,"cost":1}""", NoMeasure },
        {
            """{"measure":"liter","quantity":-1,"cost":1}""",
            """
            {"measure":["Falta cómo se vende el producto. Mandá \"unit\" o \"weight\"."],"quantity":["La cantidad no puede ser menor que 0."]}
            """
        },
        // By unit
        { """{"measure":"unit","quantity":1.5,"cost":1}""", """{"quantity":["La cantidad por unidad tiene que ser un número entero."]}""" },
        { """{"measure":"unit","quantity":3000000000,"cost":1}""", """{"quantity":["La cantidad no puede ser mayor que 2.147.483.647."]}""" },
        // By weight
        { """{"measure":"weight","quantity":-0.0001,"cost":1}""", """{"quantity":["La cantidad no puede ser menor que 0."]}""" },
        { """{"measure":"weight","quantity":1000000,"cost":1}""", """{"quantity":["La cantidad no puede ser mayor que 999.999,999 kilos."]}""" },
        {
            """{"measure":"weight","quantity":1.2505,"cost":1}""",
            """{"quantity":["La cantidad en kilos puede tener 3 decimales como máximo."]}"""
        },
    };

    public static TheoryData<string> UnreadableEntries =>
    [
        "{",
        "",
        "null",
        "[]",
        """{"measure":"unit","quantity":"5","cost":1}""",
        """{"measure":"unit","quantity":"abc","cost":1}""",
        """{"measure":"unit","quantity":1e30,"cost":1}""",
        """{"measure":5,"quantity":1,"cost":1}""",
        """{"measure":"unit","quantity":1,"cost":"5"}""",
        """{"measure":"unit","quantity":1,"cost":1e30}""",
        """{"measure":"unit","quantity":1,"cost":1,"expiryDate":""}""",
        """{"measure":"unit","quantity":1,"cost":1,"expiryDate":"2026-02-30"}""",
        """{"measure":"unit","quantity":1,"cost":1,"expiryDate":"31/12/2026"}""",
        """{"measure":"unit","quantity":1,"cost":1,"expiryDate":"2026-1-5"}""",
        """{"measure":"unit","quantity":1,"cost":1,"expiryDate":"2026-12-31T00:00:00"}""",
        """{"measure":"unit","quantity":1,"cost":1,"serialNumber":5}""",
    ];

    /// <summary>The ids of the requests to an entry that isn't found, and the title of the answer.</summary>
    public static TheoryData<string, string, string> MissingEntries => new()
    {
        { "99", "1", "Product not found" },
        { "0", "1", "Product not found" },
        { "-1", "1", "Product not found" },
        { "2147483648", "1", "Not Found" },
        { "abc", "1", "Not Found" },
        { "1", "99", "Entry not found" },
        { "1", "0", "Entry not found" },
        { "1", "-1", "Entry not found" },
        // It exists, but in the other product.
        { "2", "1", "Entry not found" },
        { "1", "2147483648", "Not Found" },
        { "1", "abc", "Not Found" },
        { "1", "1.5", "Not Found" },
    };

    public static ComvraDbContext GetContext(IServiceScope scope) =>
        scope.ServiceProvider.GetRequiredService<ComvraDbContext>();

    public static async Task SaveAsync(ApiFactory api, params Product[] products)
    {
        using var scope = api.Services.CreateScope();
        var context = GetContext(scope);
        context.AddRange(products);
        await context.SaveChangesAsync(Cancellation);
    }

    public static async Task<List<Product>> GetProductsAsync(ApiFactory api)
    {
        using var scope = api.Services.CreateScope();
        return await GetContext(scope).Products.AsNoTracking().ToListAsync(Cancellation);
    }

    public static InventoryEntry CreateEntry(decimal quantity, DateOnly? expiryDate = null) =>
        new() { Quantity = quantity, Cost = 1, ExpiryDate = expiryDate };

    public static async Task<(List<JsonElement> Items, int TotalCount, int Page)> GetPageAsync(ApiFactory api, string path)
    {
        using var client = api.CreateClient();
        var page = await client.GetFromJsonAsync<JsonElement>(path, Cancellation);
        Assert.Equal(["items", "totalCount", "page"], GetNames(page));
        return (
            [.. page.GetProperty("items").EnumerateArray()],
            page.GetProperty("totalCount").GetInt32(),
            page.GetProperty("page").GetInt32());
    }

    /// <summary>The entries of the first page, as the JSON of the list.</summary>
    public static async Task<string[]> GetEntriesAsync(ApiFactory api, int productId) =>
        [.. (await GetPageAsync(api, $"/products/{productId}/entries")).Items.Select(e => e.GetRawText())];

    public static async Task<decimal> GetTotalAsync(ApiFactory api, int productId)
    {
        using var client = api.CreateClient();
        var product = await client.GetFromJsonAsync<JsonElement>($"/products/{productId}", Cancellation);
        return product.GetProperty("totalQuantity").GetDecimal();
    }

    public static async Task<JsonElement> GetProblemAsync(ApiFactory api, string path, HttpStatusCode status)
    {
        using var client = api.CreateClient();
        using var response = await client.GetAsync(path, Cancellation);
        return await ReadProblemAsync(response, status);
    }

    public static async Task<HttpResponseMessage> SendAsync(
        ApiFactory api, HttpMethod method, string path, string content, string contentType = "application/json")
    {
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(method, path)
        {
            Content = new StringContent(content, Encoding.UTF8, contentType),
        };
        return await client.SendAsync(request, Cancellation);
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

    public static async Task CheckInvalidAsync(HttpResponseMessage response, string expectedErrors)
    {
        var problem = await ReadProblemAsync(response, HttpStatusCode.BadRequest);
        Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
        Assert.Equal("One or more validation errors occurred.", problem.GetProperty("title").GetString());
        Assert.True(
            JsonElement.DeepEquals(JsonElement.Parse(expectedErrors), problem.GetProperty("errors")),
            problem.GetProperty("errors").GetRawText());
    }

    /// <summary>Checks an answer without "errors", which has no internal details either.</summary>
    public static async Task CheckProblemAsync(HttpResponseMessage response, HttpStatusCode status, string title)
    {
        var problem = await ReadProblemAsync(response, status);
        Assert.Equal(["type", "title", "status", "traceId"], GetNames(problem));
        Assert.Equal(title, problem.GetProperty("title").GetString());
    }

    public static Task CheckDuplicateSerialNumberAsync(HttpResponseMessage response) =>
        CheckConflictAsync(response, "serialNumber", "Este producto ya tiene un lote con este número de serie.");

    /// <summary>The product was sold in another way when the entry was written.</summary>
    public static Task CheckEntryMeasureAsync(HttpResponseMessage response) => CheckConflictAsync(
        response,
        "measure",
        "El lote no se guardó porque cambió cómo se vende este producto. Cancelá y probá de nuevo.");

    public static async Task CheckConflictAsync(HttpResponseMessage response, string key, string text)
    {
        var problem = await ReadProblemAsync(response, HttpStatusCode.Conflict);
        Assert.Equal(["type", "title", "status", "errors", "traceId"], GetNames(problem));
        Assert.Equal("Conflict", problem.GetProperty("title").GetString());
        Assert.Equal($$"""{"{{key}}":["{{text}}"]}""", problem.GetProperty("errors").GetRawText());
    }

    /// <summary>
    /// Sends a request about entries, cancels it while the database works on it, as the web app does
    /// after 5 seconds, and waits until the API ends. Then checks that it logged no exception.
    /// </summary>
    public static async Task SendAndCancelAsync(
        ApiFactory api, string connectionString, HttpMethod method, string path, string content)
    {
        using var logging = api.WithWebHostBuilder(builder => builder
            .UseSetting("Logging:LogLevel:Microsoft.EntityFrameworkCore", "Debug")
            .UseSetting("Logging:LogLevel:Microsoft.AspNetCore.Hosting", "Information"));
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(Cancellation);
        await using var transaction = await connection.BeginTransactionAsync(Cancellation);
        await using (var command = new NpgsqlCommand("LOCK TABLE inventory_entries", connection, transaction))
        {
            await command.ExecuteNonQueryAsync(Cancellation);
        }

        using var client = logging.CreateClient();
        using var browser = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        using var message = new HttpRequestMessage(method, path)
        {
            Content = new StringContent(content, Encoding.UTF8, "application/json"),
        };
        var request = client.SendAsync(message, browser.Token);
        await WaitForBlockedQueryAsync(connection, transaction);
        await browser.CancelAsync();
        // Time for the API to stop the query, if it did.
        await Task.Delay(500, Cancellation);
        await transaction.RollbackAsync(Cancellation);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => request);

        await WaitForLogAsync(api, "Request finished");
        Assert.DoesNotContain("Exception", api.Log);
        Assert.DoesNotContain("canceled", api.Log);
    }

    public static async Task WaitForLogAsync(ApiFactory api, string text)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeLimit.CancelAfter(TimeSpan.FromSeconds(20));
        while (!api.Log.Contains(text))
        {
            await Task.Delay(20, timeLimit.Token);
        }
    }

    /// <summary>Waits until a query of the API is waiting for the lock of the transaction.</summary>
    public static async Task WaitForBlockedQueryAsync(NpgsqlConnection connection, NpgsqlTransaction transaction)
    {
        using var timeLimit = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        timeLimit.CancelAfter(TimeSpan.FromSeconds(20));
        await using var command = new NpgsqlCommand(
            "SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY (pg_blocking_pids(pid)))",
            connection,
            transaction);
        while (await command.ExecuteScalarAsync(timeLimit.Token) is not true)
        {
            await Task.Delay(20, timeLimit.Token);
        }
    }

    /// <summary>Runs or undoes migrations until the given one, by default the last.</summary>
    public static async Task MigrateAsync(ApiFactory api, string? migration = null)
    {
        using var scope = api.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ComvraDbContext>().Database
            .MigrateAsync(migration, Cancellation);
    }

    /// <summary>
    /// Every column, with its type and default, and every constraint, index, trigger and function. The order of
    /// the columns doesn't count.
    /// </summary>
    public static Task<List<string>> ReadTablesAsync(ApiFactory api) =>
        ReadAsync(
            api,
            """
            SELECT line COLLATE "C" FROM (
                SELECT concat(
                    a.attrelid::regclass, '.', a.attname, ' ', format_type(a.atttypid, a.atttypmod),
                    CASE WHEN a.attnotnull THEN ' NOT NULL' END,
                    ' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid)) AS line
                FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
                WHERE a.attrelid IN ('products'::regclass, 'inventory_entries'::regclass)
                    AND a.attnum > 0 AND NOT a.attisdropped
                UNION ALL
                SELECT concat(conrelid::regclass, ' ', conname, ' ', pg_get_constraintdef(oid)) FROM pg_constraint
                WHERE conrelid IN ('products'::regclass, 'inventory_entries'::regclass)
                    -- NOT NULL is already in the columns.
                    AND contype <> 'n'
                UNION ALL
                SELECT indexdef FROM pg_indexes
                WHERE schemaname = 'public' AND tablename IN ('products', 'inventory_entries')
                    -- The others are already in the constraints.
                    AND indexname NOT IN (SELECT conname FROM pg_constraint)
                UNION ALL
                SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal
                UNION ALL
                SELECT 'function ' || proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace)
            ORDER BY 1
            """);

    public static async Task<List<string>> ReadAsync(ApiFactory api, string sql)
    {
        await using var command = api.Services.GetRequiredService<NpgsqlDataSource>().CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(Cancellation);
        var lines = new List<string>();
        while (await reader.ReadAsync(Cancellation))
        {
            lines.Add(reader.GetString(0));
        }

        return lines;
    }
}
