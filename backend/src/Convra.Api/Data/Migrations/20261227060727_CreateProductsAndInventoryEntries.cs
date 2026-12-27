using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Convra.Api.Data.Migrations;

/// <inheritdoc />
public partial class CreateProductsAndInventoryEntries : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "products",
            columns: table => new
            {
                id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                sku = table.Column<string>(type: "text", nullable: false),
                name = table.Column<string>(type: "text", nullable: false),
                description = table.Column<string>(type: "text", nullable: true),
                sku_key = table.Column<string>(type: "text", nullable: true, computedColumnSql: "lower(sku COLLATE \"pg_c_utf8\")", stored: true, collation: "C")
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_products", x => x.id);
                table.CheckConstraint("ck_products_name", "name COLLATE \"pg_c_utf8\" ~ '\\S'");
                table.CheckConstraint("ck_products_sku", "sku COLLATE \"pg_c_utf8\" ~ '^\\S(.*\\S)?$'");
            });

        migrationBuilder.CreateTable(
            name: "inventory_entries",
            columns: table => new
            {
                id = table.Column<int>(type: "integer", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                product_id = table.Column<int>(type: "integer", nullable: false),
                quantity = table.Column<int>(type: "integer", nullable: false),
                cost = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                price = table.Column<decimal>(type: "numeric(12,2)", precision: 12, scale: 2, nullable: false),
                expiry_date = table.Column<DateOnly>(type: "date", nullable: true),
                serial_number = table.Column<string>(type: "text", nullable: true),
                location = table.Column<string>(type: "text", nullable: true),
                serial_number_key = table.Column<string>(type: "text", nullable: true, computedColumnSql: "lower(serial_number COLLATE \"pg_c_utf8\")", stored: true, collation: "C")
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_inventory_entries", x => x.id);
                table.CheckConstraint("ck_inventory_entries_cost", "cost >= 0");
                table.CheckConstraint("ck_inventory_entries_price", "price >= 0");
                table.CheckConstraint("ck_inventory_entries_quantity", "quantity >= 0");
                table.CheckConstraint("ck_inventory_entries_serial_number", "serial_number COLLATE \"pg_c_utf8\" ~ '^\\S(.*\\S)?$'");
                table.CheckConstraint("ck_inventory_entries_serial_number_quantity", "serial_number IS NULL OR quantity <= 1");
                table.ForeignKey(
                    name: "fk_inventory_entries_product",
                    column: x => x.product_id,
                    principalTable: "products",
                    principalColumn: "id");
            });

        migrationBuilder.CreateIndex(
            name: "ux_inventory_entries_product_serial_number",
            table: "inventory_entries",
            columns: new[] { "product_id", "serial_number_key" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ux_products_sku",
            table: "products",
            column: "sku_key",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "inventory_entries");

        migrationBuilder.DropTable(
            name: "products");
    }
}
