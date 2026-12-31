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
            table.HasCheckConstraint("ck_products_measure", "measure IN ('unit', 'weight')");
            table.HasCheckConstraint("ck_products_price", "price >= 0");
        });
        product.HasKey(p => p.Id).HasName("pk_products");
        product.Property(p => p.Id).HasColumnName("id");
        product.Property(p => p.Sku).HasColumnName("sku");
        product.Property(p => p.Name).HasColumnName("name");
        product.Property(p => p.Description).HasColumnName("description");
        product.Property(p => p.Measure).HasColumnName("measure");
        product.Property(p => p.Price).HasColumnName("price").HasPrecision(12, 2);

        product.Property<string>("SkuKey").HasColumnName("sku_key")
            .HasComputedColumnSql(IgnoringCase("sku"), stored: true).UseCollation("C");
        product.HasIndex("SkuKey").IsUnique().HasDatabaseName("ux_products_sku");

        // With the measure, so that PostgreSQL rejects changing it in a product with entries, and an entry
        // with another one, also when both arrive at once.
        product.HasAlternateKey(p => new { p.Id, p.Measure }).HasName("ak_products_id_measure");

        // PostgreSQL rejects deleting a product with entries. The other options make EF Core act
        // first when the entries are loaded, so the same mistake would give a different error.
        product.HasMany(p => p.Entries).WithOne()
            .HasForeignKey(e => new { e.ProductId, e.Measure })
            .HasPrincipalKey(p => new { p.Id, p.Measure })
            .OnDelete(DeleteBehavior.ClientNoAction).HasConstraintName("fk_inventory_entries_product");
    }

    private static void Configure(EntityTypeBuilder<InventoryEntry> entry)
    {
        // EF Core doesn't know the trigger tr_inventory_entries_measure, which is only in the migration
        // AddMeasure. It rejects changing the measure of an entry: without it, one statement could change
        // a product and its entries together.
        entry.ToTable("inventory_entries", table =>
        {
            // The maximum also rejects NaN, which PostgreSQL orders above every number.
            table.HasCheckConstraint(
                "ck_inventory_entries_quantity",
                "quantity >= 0 AND quantity <= CASE measure WHEN 'unit' THEN 2147483647 ELSE 999999.999 END");
            table.HasCheckConstraint(
                "ck_inventory_entries_quantity_whole", "measure = 'weight' OR quantity = trunc(quantity)");
            table.HasCheckConstraint("ck_inventory_entries_cost", "cost >= 0");
            table.HasCheckConstraint("ck_inventory_entries_serial_number", IsTrimmed("serial_number"));
            table.HasCheckConstraint(
                "ck_inventory_entries_serial_number_quantity",
                "serial_number IS NULL OR quantity <= 1 OR measure = 'weight'");
        });
        entry.HasKey(e => e.Id).HasName("pk_inventory_entries");
        entry.Property(e => e.Id).HasColumnName("id");
        entry.Property(e => e.ProductId).HasColumnName("product_id");
        entry.Property(e => e.Measure).HasColumnName("measure");
        entry.Property(e => e.Quantity).HasColumnName("quantity").HasPrecision(13, 3);
        entry.Property(e => e.Cost).HasColumnName("cost").HasPrecision(12, 2);
        entry.Property(e => e.ExpiryDate).HasColumnName("expiry_date");
        entry.Property(e => e.SerialNumber).HasColumnName("serial_number");
        entry.Property(e => e.Location).HasColumnName("location");

        entry.HasIndex(e => new { e.ProductId, e.Measure })
            .HasDatabaseName("ix_inventory_entries_product_measure");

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
