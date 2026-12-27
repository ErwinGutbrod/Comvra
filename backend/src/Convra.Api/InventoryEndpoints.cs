using System.ComponentModel.DataAnnotations;
using Convra.Api.Data;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;

namespace Convra.Api;

internal sealed record ProductResponse(int Id, string Sku, string Name, string? Description, long TotalQuantity);

internal sealed record EntryResponse(
    int Id, int Quantity, decimal Cost, decimal Price, DateOnly? ExpiryDate, string? SerialNumber, string? Location);

internal static class InventoryEndpoints
{
    public static void MapInventory(this WebApplication app)
    {
        app.MapGet("/products", GetProductsAsync)
            .ProducesValidationProblem();
        app.MapGet("/products/{productId:int}/entries", GetEntriesAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    // [Range] must be on the parameters: in an internal type, it is ignored without a warning.
    private static async Task<Ok<PageResponse<ProductResponse>>> GetProductsAsync(
        ConvraDbContext context,
        CancellationToken cancellationToken,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20)
    {
        // The collation is language-neutral, so the order doesn't depend on the server.
        var products = context.Products
            .OrderBy(p => EF.Functions.Collate(p.Name, "und-x-icu").ToLower())
            .ThenBy(p => EF.Property<string>(p, "SkuKey"))
            .Select(p => new ProductResponse(
                p.Id, p.Sku, p.Name, p.Description, p.Entries.Sum(e => (long)e.Quantity)));
        return TypedResults.Ok(await products.ReadPageAsync(page, pageSize, cancellationToken));
    }

    private static async Task<Results<Ok<PageResponse<EntryResponse>>, ProblemHttpResult>> GetEntriesAsync(
        int productId,
        ConvraDbContext context,
        CancellationToken cancellationToken,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20)
    {
        if (!await context.Products.AnyAsync(p => p.Id == productId, cancellationToken))
        {
            return TypedResults.Problem(title: "Product not found", statusCode: StatusCodes.Status404NotFound);
        }

        // PostgreSQL puts the entries without a date last.
        var entries = context.InventoryEntries
            .Where(e => e.ProductId == productId)
            .OrderBy(e => e.ExpiryDate)
            .ThenBy(e => e.Id)
            .Select(e => new EntryResponse(
                e.Id, e.Quantity, e.Cost, e.Price, e.ExpiryDate, e.SerialNumber, e.Location));
        return TypedResults.Ok(await entries.ReadPageAsync(page, pageSize, cancellationToken));
    }
}
