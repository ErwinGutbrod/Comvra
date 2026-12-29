using System.Text.Json;
using System.Text.Json.Serialization;
using Comvra.Api;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);

builder.AddEnvFile();

builder.Services.AddDatabase();
builder.Services.AddProblemDetails(options =>
    options.CustomizeProblemDetails = context =>
    {
        // The keys of "errors" are the JSON names that the client sent, such as "sku" and not "Sku".
        // A name set with [JsonPropertyName] isn't supported.
        if (context.ProblemDetails is HttpValidationProblemDetails problem)
        {
            problem.Errors = problem.Errors.ToDictionary(
                error => JsonNamingPolicy.CamelCase.ConvertName(error.Key), error => error.Value);
        }
    });
builder.Services.AddValidation();
// In Development it is true by default, and a parameter such as page=abc would give 500.
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
// By default "5" is also a number. A setting for only some types would leave the OpenAPI document
// saying that a string is accepted.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict);
builder.Services.AddOpenApi(options =>
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "COMVRA API";
        return Task.CompletedTask;
    }));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = (context, report) =>
        context.Response.WriteAsJsonAsync(new
        {
            status = report.Status.ToString(),
            checks = report.Entries.ToDictionary(e => e.Key, e => e.Value.Status.ToString()),
        }),
});

// Only that the API answers. It runs no checks, so a database problem doesn't restart the API.
app.MapHealthChecks("/alive", new HealthCheckOptions { Predicate = _ => false });

app.MapInventory();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.Run();
