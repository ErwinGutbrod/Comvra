using System.ComponentModel.DataAnnotations;
using Convra.Api.Data;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;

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
        app.MapPost("/products", AddProductAsync)
            .ProducesValidationProblem()
            .ProducesValidationProblem(StatusCodes.Status409Conflict);
        app.MapGet("/products/{productId:int}/entries", GetEntriesAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound);
    }

    // [Range] must be on the parameters: in an internal type, it is ignored without a warning.
    private static async Task<Ok<PageResponse<ProductResponse>>> GetProductsAsync(
        ConvraDbContext context,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20,
        [Range(1, int.MaxValue)] int? pageOf = null)
    {
        // The collation is language-neutral, so the order doesn't depend on the server.
        var products = context.Products
            .OrderBy(p => EF.Functions.Collate(p.Name, "und-x-icu").ToLower())
            .ThenBy(p => EF.Property<string>(p, "SkuKey"));

        if (pageOf is int productId)
        {
            var ids = await products.Select(p => p.Id).ToListAsync();
            var index = ids.IndexOf(productId);
            if (index >= 0)
            {
                page = index / pageSize + 1;
            }
        }

        var responses = products.Select(p => new ProductResponse(
            p.Id, p.Sku, p.Name, p.Description, p.Entries.Sum(e => (long)e.Quantity)));
        return TypedResults.Ok(await responses.ReadPageAsync(page, pageSize));
    }

    private static async Task<Results<Created<ProductResponse>, ProblemHttpResult>> AddProductAsync(
        ProductRequest request, ConvraDbContext context)
    {
        // Validation has already rejected a request without a SKU or a name.
        var product = new Product { Sku = request.Sku!, Name = request.Name!, Description = request.Description };
        context.Products.Add(product);
        try
        {
            // Without a cancellation token: a browser that stops waiting must not undo the save.
            await context.SaveChangesAsync();
        }
        // Only the database can decide about duplicates, because two requests can arrive at once.
        catch (DbUpdateException exception)
            when (exception.InnerException is PostgresException { ConstraintName: "ux_products_sku" })
        {
            return TypedResults.Problem(new HttpValidationProblemDetails(new Dictionary<string, string[]>
            {
                [nameof(ProductRequest.Sku)] = ["A product with this SKU already exists."],
            })
            {
                Title = "Conflict",
                Status = StatusCodes.Status409Conflict,
            });
        }

        // There is no address for one product yet, so the answer has no Location header.
        return TypedResults.Created(
            (string?)null, new ProductResponse(product.Id, product.Sku, product.Name, product.Description, 0));
    }

    private static async Task<Results<Ok<PageResponse<EntryResponse>>, ProblemHttpResult>> GetEntriesAsync(
        int productId,
        ConvraDbContext context,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20)
    {
        if (!await context.Products.AnyAsync(p => p.Id == productId))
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
        return TypedResults.Ok(await entries.ReadPageAsync(page, pageSize));
    }
}
