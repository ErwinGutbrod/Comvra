using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Comvra.Api.Data;

/// <summary>The tables and their rules. PostgreSQL enforces them, also for writes that don't use the API.</summary>
public sealed class ComvraDbContext(DbContextOptions<ComvraDbContext> options) : DbContext(options)
{
    public DbSet<Product> Products => Set<Product>();

    public DbSet<InventoryEntry> InventoryEntries => Set<InventoryEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Product>(Configure);
        modelBuilder.Entity<InventoryEntry>(Configure);
    }

    private static void Configure(EntityTypeBuilder<Product> product)
    {
        product.ToTable("products", table =>
        {
            table.HasCheckConstraint("ck_products_sku", IsTrimmed("sku"));
            table.HasCheckConstraint("ck_products_name", """name COLLATE "pg_c_utf8" ~ '\S'""");
        });
        product.HasKey(p => p.Id).HasName("pk_products");
        product.Property(p => p.Id).HasColumnName("id");
        product.Property(p => p.Sku).HasColumnName("sku");
        product.Property(p => p.Name).HasColumnName("name");
        product.Property(p => p.Description).HasColumnName("description");

        product.Property<string>("SkuKey").HasColumnName("sku_key")
            .HasComputedColumnSql(IgnoringCase("sku"), stored: true).UseCollation("C");
        product.HasIndex("SkuKey").IsUnique().HasDatabaseName("ux_products_sku");

        // PostgreSQL rejects deleting a product with entries. The other options make EF Core act
        // first when the entries are loaded, so the same mistake would give a different error.
        product.HasMany(p => p.Entries).WithOne().HasForeignKey(e => e.ProductId)
            .OnDelete(DeleteBehavior.ClientNoAction).HasConstraintName("fk_inventory_entries_product");
    }

    private static void Configure(EntityTypeBuilder<InventoryEntry> entry)
    {
        entry.ToTable("inventory_entries", table =>
        {
            table.HasCheckConstraint("ck_inventory_entries_quantity", "quantity >= 0");
            table.HasCheckConstraint("ck_inventory_entries_cost", "cost >= 0");
            table.HasCheckConstraint("ck_inventory_entries_price", "price >= 0");
            table.HasCheckConstraint("ck_inventory_entries_serial_number", IsTrimmed("serial_number"));
            table.HasCheckConstraint(
                "ck_inventory_entries_serial_number_quantity", "serial_number IS NULL OR quantity <= 1");
        });
        entry.HasKey(e => e.Id).HasName("pk_inventory_entries");
        entry.Property(e => e.Id).HasColumnName("id");
        entry.Property(e => e.ProductId).HasColumnName("product_id");
        entry.Property(e => e.Quantity).HasColumnName("quantity");
        entry.Property(e => e.Cost).HasColumnName("cost").HasPrecision(12, 2);
        entry.Property(e => e.Price).HasColumnName("price").HasPrecision(12, 2);
        entry.Property(e => e.ExpiryDate).HasColumnName("expiry_date");
        entry.Property(e => e.SerialNumber).HasColumnName("serial_number");
        entry.Property(e => e.Location).HasColumnName("location");

        entry.Property<string?>("SerialNumberKey").HasColumnName("serial_number_key")
            .HasComputedColumnSql(IgnoringCase("serial_number"), stored: true).UseCollation("C");
        entry.HasIndex("ProductId", "SerialNumberKey").IsUnique()
            .HasDatabaseName("ux_inventory_entries_product_serial_number");
    }

    // pg_c_utf8 is part of PostgreSQL, so these rules don't depend on the server's language, and
    // \s means the same characters as string.Trim() in .NET, including the no-break space.
    private static string IsTrimmed(string column) => $"""{column} COLLATE "pg_c_utf8" ~ '^\S(.*\S)?$'""";

    private static string IgnoringCase(string column) => $"""lower({column} COLLATE "pg_c_utf8")""";
}
