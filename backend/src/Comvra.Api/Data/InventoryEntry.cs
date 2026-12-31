namespace Comvra.Api.Data;

/// <summary>A batch: a quantity received together, with one cost, expiry date and location.</summary>
public sealed class InventoryEntry
{
    public int Id { get; private set; }

    public int ProductId { get; set; }

    /// <summary>
    /// The one of the product, which the foreign key guarantees. EF Core fills it in when both are added
    /// together. The checks need this copy, because they can only read their own row.
    /// </summary>
    public string Measure { get; set; } = null!;

    /// <summary>Whole by unit. By weight, in kilos with 3 decimals. PostgreSQL rounds any others.</summary>
    public required decimal Quantity { get; set; }

    /// <summary>Per unit or per kilo, with 2 decimals. PostgreSQL rounds any others.</summary>
    public required decimal Cost { get; set; }

    public DateOnly? ExpiryDate { get; set; }

    public string? SerialNumber { get; set; }

    public string? Location { get; set; }
}
