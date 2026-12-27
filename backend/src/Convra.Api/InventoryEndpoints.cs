using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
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
    private static readonly Expression<Func<Product, ProductResponse>> ToResponse = p => new ProductResponse(
        p.Id, p.Sku, p.Name, p.Description, p.Entries.Sum(e => (long)e.Quantity));

    public static void MapInventory(this WebApplication app)
    {
        app.MapGet("/products", GetProductsAsync)
            .ProducesValidationProblem();
        app.MapPost("/products", AddProductAsync)
            .ProducesValidationProblem()
            .ProducesValidationProblem(StatusCodes.Status409Conflict);
        app.MapGet("/products/{productId:int}", GetProductAsync)
            .ProducesProblem(StatusCodes.Status404NotFound);
        app.MapPut("/products/{productId:int}", UpdateProductAsync)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesValidationProblem(StatusCodes.Status409Conflict);
        app.MapDelete("/products/{productId:int}", DeleteProductAsync)
            .ProducesProblem(StatusCodes.Status404NotFound)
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

        return TypedResults.Ok(await products.Select(ToResponse).ReadPageAsync(page, pageSize));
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
            return DuplicateSku();
        }

        // The answer has no Location header, because no client needs it.
        return TypedResults.Created(
            (string?)null, new ProductResponse(product.Id, product.Sku, product.Name, product.Description, 0));
    }

    private static async Task<Results<Ok<ProductResponse>, ProblemHttpResult>> GetProductAsync(
        int productId, ConvraDbContext context)
    {
        var product = await context.Products
            .Where(p => p.Id == productId)
            .Select(ToResponse)
            .SingleOrDefaultAsync();
        return product is null ? ProductNotFound() : TypedResults.Ok(product);
    }

    private static async Task<Results<Ok<ProductResponse>, ProblemHttpResult>> UpdateProductAsync(
        int productId, ProductRequest request, ConvraDbContext context)
    {
        // Validation has already rejected a request without a SKU or a name.
        var (sku, name, description) = (request.Sku!, request.Name!, request.Description);
        var product = context.Products.Where(p => p.Id == productId);
        try
        {
            // One UPDATE of the three values, so that two changes at once are never mixed. Without a
            // cancellation token: a browser that stops waiting must not undo the save.
            var count = await product.ExecuteUpdateAsync(set => set
                .SetProperty(p => p.Sku, sku)
                .SetProperty(p => p.Name, name)
                .SetProperty(p => p.Description, description));
            if (count == 0)
            {
                return ProductNotFound();
            }
        }
        // Unlike SaveChangesAsync, ExecuteUpdateAsync doesn't wrap it in a DbUpdateException.
        catch (PostgresException exception) when (exception.ConstraintName == "ux_products_sku")
        {
            return DuplicateSku();
        }

        // Only the total is read: the other values could already be from someone else's later change.
        // It is null when the product was deleted just after saving.
        var total = await product
            .Select(p => (long?)p.Entries.Sum(e => (long)e.Quantity))
            .SingleOrDefaultAsync();
        return total is long quantity
            ? TypedResults.Ok(new ProductResponse(productId, sku, name, description, quantity))
            : ProductNotFound();
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteProductAsync(
        int productId, ConvraDbContext context)
    {
        try
        {
            // Without a cancellation token: a browser that stops waiting must not undo the deletion.
            var count = await context.Products.Where(p => p.Id == productId).ExecuteDeleteAsync();
            return count == 0 ? ProductNotFound() : TypedResults.NoContent();
        }
        // Only the database can decide about entries, because someone can add one at the same time.
        catch (PostgresException exception) when (exception.ConstraintName == "fk_inventory_entries_product")
        {
            return Conflict(
                nameof(Product.Entries),
                "This product can't be deleted because it has inventory entries. Entries with quantity 0 also count.");
        }
    }

    private static async Task<Results<Ok<PageResponse<EntryResponse>>, ProblemHttpResult>> GetEntriesAsync(
        int productId,
        ConvraDbContext context,
        [Range(1, int.MaxValue)] int page = 1,
        [Range(1, Paging.MaxPageSize)] int pageSize = 20)
    {
        if (!await context.Products.AnyAsync(p => p.Id == productId))
        {
            return ProductNotFound();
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

    // The web app recognizes a product that no longer exists by this title.
    private static ProblemHttpResult ProductNotFound() =>
        TypedResults.Problem(title: "Product not found", statusCode: StatusCodes.Status404NotFound);

    private static ProblemHttpResult DuplicateSku() =>
        Conflict(nameof(ProductRequest.Sku), "A product with this SKU already exists.");

    private static ProblemHttpResult Conflict(string key, string text) =>
        TypedResults.Problem(new HttpValidationProblemDetails(new Dictionary<string, string[]>
        {
            [key] = [text],
        })
        {
            Title = "Conflict",
            Status = StatusCodes.Status409Conflict,
        });
}
