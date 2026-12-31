using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using Comvra.Api.Data;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Comvra.Api;

internal sealed record ProductResponse(
    int Id, string Sku, string Name, string? Description, string Measure, decimal? Price, decimal TotalQuantity);

internal static class InventoryEndpoints
{
    public const string ProductForeignKey = "fk_inventory_entries_product";

    private static readonly Expression<Func<Product, ProductResponse>> ToResponse = p => new ProductResponse(
        p.Id, p.Sku, p.Name, p.Description, p.Measure, p.Price, WithoutZeros(p.Entries.Sum(e => e.Quantity)));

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
        app.MapEntries();
    }

    // [Range] must be on the parameters: in an internal type, it is ignored without a warning.
    private static async Task<Ok<PageResponse<ProductResponse>>> GetProductsAsync(
        ComvraDbContext context,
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
            page = await products.Select(p => p.Id).FindPageAsync(productId, pageSize) ?? page;
        }

        return TypedResults.Ok(await products.Select(ToResponse).ReadPageAsync(page, pageSize));
    }

    private static async Task<Results<Created<ProductResponse>, ProblemHttpResult>> AddProductAsync(
        ProductRequest request, ComvraDbContext context)
    {
        // Validation has already rejected a request without a SKU, a name, a measure or the field of the
        // price.
        var product = new Product
        {
            Sku = request.Sku!,
            Name = request.Name!,
            Description = request.Description,
            Measure = request.Measure!,
            Price = request.Price,
        };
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
            (string?)null,
            new ProductResponse(
                product.Id, product.Sku, product.Name, product.Description, product.Measure, product.Price, 0));
    }

    private static async Task<Results<Ok<ProductResponse>, ProblemHttpResult>> GetProductAsync(
        int productId, ComvraDbContext context)
    {
        var product = await context.Products
            .Where(p => p.Id == productId)
            .Select(ToResponse)
            .SingleOrDefaultAsync();
        return product is null ? ProductNotFound() : TypedResults.Ok(product);
    }

    private static async Task<Results<Ok<ProductResponse>, ProblemHttpResult>> UpdateProductAsync(
        int productId, ProductRequest request, ComvraDbContext context)
    {
        // Validation has already rejected a request without a SKU, a name, a measure or the field of the
        // price.
        var (sku, name, description) = (request.Sku!, request.Name!, request.Description);
        var (measure, price) = (request.Measure!, request.Price);
        var product = context.Products.Where(p => p.Id == productId);
        try
        {
            // One UPDATE of the five values, so that two changes at once are never mixed. Without a
            // cancellation token: a browser that stops waiting must not undo the save.
            var count = await product.ExecuteUpdateAsync(set => set
                .SetProperty(p => p.Sku, sku)
                .SetProperty(p => p.Name, name)
                .SetProperty(p => p.Description, description)
                .SetProperty(p => p.Measure, measure)
                .SetProperty(p => p.Price, price));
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
        // Only the database can decide about entries, because someone can add one at the same time.
        catch (PostgresException exception) when (exception.ConstraintName == ProductForeignKey)
        {
            return Conflict(
                nameof(ProductRequest.Measure),
                "No se puede cambiar cómo se vende porque este producto tiene lotes. Los lotes con cantidad 0 " +
                "también cuentan. Borrá los lotes o agregá otro producto.");
        }

        // Only the total is read: the other values could already be from someone else's later change.
        // It is null when the product was deleted just after saving.
        var total = await product
            .Select(p => (decimal?)p.Entries.Sum(e => e.Quantity))
            .SingleOrDefaultAsync();
        return total is decimal quantity
            ? TypedResults.Ok(
                new ProductResponse(productId, sku, name, description, measure, price, WithoutZeros(quantity)))
            : ProductNotFound();
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeleteProductAsync(
        int productId, ComvraDbContext context)
    {
        try
        {
            // Without a cancellation token: a browser that stops waiting must not undo the deletion.
            var count = await context.Products.Where(p => p.Id == productId).ExecuteDeleteAsync();
            return count == 0 ? ProductNotFound() : TypedResults.NoContent();
        }
        // Only the database can decide about entries, because someone can add one at the same time.
        catch (PostgresException exception) when (exception.ConstraintName == ProductForeignKey)
        {
            return Conflict(
                nameof(Product.Entries),
                "Este producto no se puede borrar porque tiene lotes. Los lotes con cantidad 0 también cuentan.");
        }
    }

    /// <summary>0.350 becomes 0.35, because a division removes the zeros at the end.</summary>
    public static decimal WithoutZeros(decimal quantity) => quantity / 1.000m;

    // The web app recognizes a product that no longer exists by this title.
    public static ProblemHttpResult ProductNotFound() =>
        TypedResults.Problem(title: "Product not found", statusCode: StatusCodes.Status404NotFound);

    private static ProblemHttpResult DuplicateSku() =>
        Conflict(nameof(ProductRequest.Sku), "Ya hay un producto con este código.");

    public static ProblemHttpResult Conflict(string key, string text) =>
        TypedResults.Problem(new HttpValidationProblemDetails(new Dictionary<string, string[]>
        {
            [key] = [text],
        })
        {
            Title = "Conflict",
            Status = StatusCodes.Status409Conflict,
        });
}
