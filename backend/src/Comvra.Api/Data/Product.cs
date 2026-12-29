namespace Convra.Api.Data;

public sealed class Product
{
    public int Id { get; private set; }

    public required string Sku { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    public List<InventoryEntry> Entries { get; } = [];
}
