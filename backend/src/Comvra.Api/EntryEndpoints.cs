using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using Comvra.Api.Data;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using static Comvra.Api.InventoryEndpoints;

namespace Comvra.Api;

internal sealed record EntryResponse(
    int Id,
    string Measure,
    decimal Quantity,
    decimal Cost,
    DateOnly? ExpiryDate,
    string? SerialNumber,
    string? Location);

internal static class EntryEndpoints
{
    private const string SerialNumberIndex = "ux_inventory_entries_product_serial_number";

    private static readonly Expression<Func<InventoryEntry, EntryResponse>> ToResponse = e => new EntryResponse(
        e.Id, e.Measure, WithoutZeros(e.Quantity), e.Cost, e.ExpiryDate, e.SerialNumber, e.Location);

    public static void MapEntries(this WebApplication app)
    {
        app.MapGet("/products/{productId:int}/entries", GetEntriesAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
        app.MapPost("/products/{productId:int}/entries", AddEntryAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesValidationProblem(StatusCodes.Status409Conflict);
        app.MapGet("/products/{productId:int}/entries/{entryId:int}", GetEntryAsync)
            .ProducesProblem(StatusCodes.Status404NotFound);
        app.MapPut("/products/{productId:int}/entries/{entryId:int}", UpdateEntryAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesValidationProblem(StatusCodes.Status409Conflict);
        app.MapDelete("/products/{productId:int}/entries/{entryId:int}", DeleteEntryAsync)
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    private static async Task<Results<Ok<PageResponse<EntryResponse>>, ProblemHttpResult>> GetEntriesAsync(
        int productId,
        ComvraDbContext context,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20,
        [Range(1, int.MaxValue)] int? pageOf = null)
    {
        if (!await context.Products.AnyAsync(p => p.Id == productId))
        {
            return ProductNotFound();
        }

        // PostgreSQL puts the entries without a date last.
        var entries = context.InventoryEntries
            .Where(e => e.ProductId == productId)
            .OrderBy(e => e.ExpiryDate)
            .ThenBy(e => e.Id);

        if (pageOf is int entryId)
        {
            page = await entries.Select(e => e.Id).FindPageAsync(entryId, pageSize) ?? page;
        }

        return TypedResults.Ok(await entries.Select(ToResponse).ReadPageAsync(page, pageSize));
    }

    private static async Task<Results<Created<EntryResponse>, ProblemHttpResult>> AddEntryAsync(
        int productId, EntryRequest request, ComvraDbContext context)
    {
        // Validation has already rejected a request without a measure, a quantity or a cost.
        var entry = new InventoryEntry
        {
            ProductId = productId,
            Measure = request.Measure!,
            Quantity = request.Quantity!.Value,
            Cost = request.Cost!.Value,
            ExpiryDate = request.ExpiryDate,
            SerialNumber = request.SerialNumber,
            Location = request.Location,
        };
        context.InventoryEntries.Add(entry);
        try
        {
            // Without a cancellation token: a browser that stops waiting must not undo the save.
            await context.SaveChangesAsync();
        }
        // Only the database can decide about duplicates and the product, because two requests can
        // arrive at once.
        catch (DbUpdateException exception)
            when (exception.InnerException is PostgresException { ConstraintName: SerialNumberIndex })
        {
            return DuplicateSerialNumber();
        }
        catch (DbUpdateException exception)
            when (exception.InnerException is PostgresException { ConstraintName: ProductForeignKey })
        {
            return await context.Products.AnyAsync(p => p.Id == productId) ? MeasureChanged() : ProductNotFound();
        }

        // The answer has no Location header, because no client needs it.
        return TypedResults.Created((string?)null, CreateResponse(entry.Id, request));
    }

    private static async Task<Results<Ok<EntryResponse>, ProblemHttpResult>> GetEntryAsync(
        int productId, int entryId, ComvraDbContext context)
    {
        var entry = await FindEntry(context, productId, entryId).Select(ToResponse).SingleOrDefaultAsync();
        return entry is null ? await EntryNotFoundAsync(context, productId) : TypedResults.Ok(entry);
    }

    private static async Task<Results<Ok<EntryResponse>, ProblemHttpResult>> UpdateEntryAsync(
        int productId, int entryId, EntryRequest request, ComvraDbContext context)
    {
        try
        {
            // One UPDATE of the five values, so that two changes at once are never mixed. Without a
            // cancellation token: a browser that stops waiting must not undo the save.
            var entry = FindEntry(context, productId, entryId);
            var count = await entry.Where(e => e.Measure == request.Measure).ExecuteUpdateAsync(set => set
                .SetProperty(e => e.Quantity, request.Quantity!.Value)
                .SetProperty(e => e.Cost, request.Cost!.Value)
                .SetProperty(e => e.ExpiryDate, request.ExpiryDate)
                .SetProperty(e => e.SerialNumber, request.SerialNumber)
                .SetProperty(e => e.Location, request.Location));
            if (count == 0)
            {
                return await entry.AnyAsync() ? MeasureChanged() : await EntryNotFoundAsync(context, productId);
            }

            return TypedResults.Ok(CreateResponse(entryId, request));
        }
        // Unlike SaveChangesAsync, ExecuteUpdateAsync doesn't wrap it in a DbUpdateException.
        catch (PostgresException exception) when (exception.ConstraintName == SerialNumberIndex)
        {
            return DuplicateSerialNumber();
        }
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteEntryAsync(
        int productId, int entryId, ComvraDbContext context)
    {
        // Without a cancellation token: a browser that stops waiting must not undo the deletion.
        var count = await FindEntry(context, productId, entryId).ExecuteDeleteAsync();
        return count == 0 ? await EntryNotFoundAsync(context, productId) : TypedResults.NoContent();
    }

    // With the product too, so that an entry of another product isn't found.
    private static IQueryable<InventoryEntry> FindEntry(ComvraDbContext context, int productId, int entryId) =>
        context.InventoryEntries.Where(e => e.Id == entryId && e.ProductId == productId);

    // The values of the request: those in the database could already be from someone else's later change.
    private static EntryResponse CreateResponse(int id, EntryRequest request) => new(
        id,
        request.Measure!,
        WithoutZeros(request.Quantity!.Value),
        request.Cost!.Value,
        request.ExpiryDate,
        request.SerialNumber,
        request.Location);

    // The web app uses the title to know which of the two no longer exists.
    private static async Task<ProblemHttpResult> EntryNotFoundAsync(ComvraDbContext context, int productId) =>
        await context.Products.AnyAsync(p => p.Id == productId)
            ? TypedResults.Problem(title: "Entry not found", statusCode: StatusCodes.Status404NotFound)
            : ProductNotFound();

    private static ProblemHttpResult MeasureChanged() => Conflict(
        nameof(EntryRequest.Measure),
        "El lote no se guardó porque cambió cómo se vende este producto. Cancelá y probá de nuevo.");

    private static ProblemHttpResult DuplicateSerialNumber() =>
        Conflict(nameof(EntryRequest.SerialNumber), "Este producto ya tiene un lote con este número de serie.");
}
