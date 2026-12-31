namespace Comvra.Api.Data;

public sealed class Product
{
    public int Id { get; private set; }

    public required string Sku { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>
    /// What the customer pays per unit, with 2 decimals. PostgreSQL rounds any others. Null is a product
    /// without a price, which isn't the same as 0.
    /// </summary>
    public decimal? Price { get; set; }

    public List<InventoryEntry> Entries { get; } = [];
}
