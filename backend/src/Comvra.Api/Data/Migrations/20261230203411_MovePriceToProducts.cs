using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Comvra.Api.Data.Migrations;

/// <inheritdoc />
public partial class MovePriceToProducts : Migration
{
    // The order was changed by hand: the one that EF Core writes deletes the prices before copying them.

    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // First, because it locks the entries until the end, so no change of a price is lost.
        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_price",
            table: "inventory_entries");

        migrationBuilder.AddColumn<decimal>(
            name: "price",
            table: "products",
            type: "numeric(12,2)",
            precision: 12,
            scale: 2,
            nullable: true);

        // The last entry added, first among those with stock, and never a price of 0.
        migrationBuilder.Sql(
            """
            UPDATE products SET price = (
                SELECT e.price FROM inventory_entries e
                WHERE e.product_id = products.id AND e.price > 0
                ORDER BY (e.quantity > 0) DESC, e.id DESC
                LIMIT 1);
            """);

        migrationBuilder.DropColumn(
            name: "price",
            table: "inventory_entries");

        migrationBuilder.AddCheckConstraint(
            name: "ck_products_price",
            table: "products",
            sql: "price >= 0");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // It can be null until it has its values. A default of 0 would stay in the table.
        migrationBuilder.AddColumn<decimal>(
            name: "price",
            table: "inventory_entries",
            type: "numeric(12,2)",
            precision: 12,
            scale: 2,
            nullable: true);

        migrationBuilder.Sql(
            """
            UPDATE inventory_entries SET price = COALESCE(
                (SELECT p.price FROM products p WHERE p.id = inventory_entries.product_id), 0);
            """);

        migrationBuilder.AlterColumn<decimal>(
            name: "price",
            table: "inventory_entries",
            type: "numeric(12,2)",
            precision: 12,
            scale: 2,
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(12,2)",
            oldPrecision: 12,
            oldScale: 2,
            oldNullable: true);

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_price",
            table: "inventory_entries",
            sql: "price >= 0");

        migrationBuilder.DropCheckConstraint(
            name: "ck_products_price",
            table: "products");

        migrationBuilder.DropColumn(
            name: "price",
            table: "products");
    }
}
