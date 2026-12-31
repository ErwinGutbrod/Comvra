namespace Comvra.Api.Data;

public sealed class Product
{
    public int Id { get; private set; }

    public required string Sku { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>One of <see cref="Measures"/>. It can't change while the product has entries.</summary>
    public required string Measure { get; set; }

    /// <summary>
    /// What the customer pays per unit or per kilo, with 2 decimals. PostgreSQL rounds any others. Null is
    /// a product without a price, which isn't the same as 0.
    /// </summary>
    public decimal? Price { get; set; }

    public List<InventoryEntry> Entries { get; } = [];
}
