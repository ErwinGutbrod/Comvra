namespace Convra.Api.Data;

/// <summary>A batch: a quantity received together, with one cost, price, expiry date and location.</summary>
public sealed class InventoryEntry
{
    public int Id { get; private set; }

    public int ProductId { get; set; }

    public required int Quantity { get; set; }

    /// <summary>Per unit, with 2 decimals. PostgreSQL rounds any others.</summary>
    public required decimal Cost { get; set; }

    /// <summary>Per unit, with 2 decimals. PostgreSQL rounds any others.</summary>
    public required decimal Price { get; set; }

    public DateOnly? ExpiryDate { get; set; }

    public string? SerialNumber { get; set; }

    public string? Location { get; set; }
}
