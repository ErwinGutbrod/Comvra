using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Comvra.Api.Data.Migrations;

/// <inheritdoc />
public partial class AddMeasure : Migration
{
    // Changed by hand: the default of the two new columns, which existing rows need and is then removed,
    // the trigger, and the check before going back.

    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // First, because it locks both tables until the end.
        migrationBuilder.DropForeignKey(
            name: "fk_inventory_entries_product",
            table: "inventory_entries");

        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_quantity",
            table: "inventory_entries");

        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_serial_number_quantity",
            table: "inventory_entries");

        migrationBuilder.AddColumn<string>(
            name: "measure",
            table: "products",
            type: "text",
            nullable: false,
            defaultValue: "unit");

        migrationBuilder.AlterColumn<string>(
            name: "measure",
            table: "products",
            type: "text",
            nullable: false,
            oldClrType: typeof(string),
            oldType: "text",
            oldDefaultValue: "unit");

        migrationBuilder.AlterColumn<decimal>(
            name: "quantity",
            table: "inventory_entries",
            type: "numeric(13,3)",
            precision: 13,
            scale: 3,
            nullable: false,
            oldClrType: typeof(int),
            oldType: "integer");

        migrationBuilder.AddColumn<string>(
            name: "measure",
            table: "inventory_entries",
            type: "text",
            nullable: false,
            defaultValue: "unit");

        migrationBuilder.AlterColumn<string>(
            name: "measure",
            table: "inventory_entries",
            type: "text",
            nullable: false,
            oldClrType: typeof(string),
            oldType: "text",
            oldDefaultValue: "unit");

        migrationBuilder.AddUniqueConstraint(
            name: "ak_products_id_measure",
            table: "products",
            columns: new[] { "id", "measure" });

        migrationBuilder.AddCheckConstraint(
            name: "ck_products_measure",
            table: "products",
            sql: "measure IN ('unit', 'weight')");

        migrationBuilder.CreateIndex(
            name: "ix_inventory_entries_product_measure",
            table: "inventory_entries",
            columns: new[] { "product_id", "measure" });

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_quantity",
            table: "inventory_entries",
            sql: "quantity >= 0 AND quantity <= CASE measure WHEN 'unit' THEN 2147483647 ELSE 999999.999 END");

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_quantity_whole",
            table: "inventory_entries",
            sql: "measure = 'weight' OR quantity = trunc(quantity)");

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_serial_number_quantity",
            table: "inventory_entries",
            sql: "serial_number IS NULL OR quantity <= 1 OR measure = 'weight'");

        migrationBuilder.AddForeignKey(
            name: "fk_inventory_entries_product",
            table: "inventory_entries",
            columns: new[] { "product_id", "measure" },
            principalTable: "products",
            principalColumns: new[] { "id", "measure" });

        // OR REPLACE, because recovering a copy of the old tables leaves the function in the database.
        migrationBuilder.Sql(
            """
            CREATE OR REPLACE FUNCTION reject_measure_change() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'The measure of an entry can''t change.'
                    USING ERRCODE = 'check_violation', CONSTRAINT = 'tr_inventory_entries_measure';
            END $$;
            CREATE TRIGGER tr_inventory_entries_measure BEFORE UPDATE ON inventory_entries
                FOR EACH ROW WHEN (OLD.measure IS DISTINCT FROM NEW.measure) EXECUTE FUNCTION reject_measure_change();
            """);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // The old tables can't keep a weight, so it stops before changing anything.
        migrationBuilder.Sql(
            """
            LOCK TABLE inventory_entries, products;
            DO $$
            DECLARE
                found bigint;
                examples text;
            BEGIN
                SELECT count(*), string_agg(sku, ', ' ORDER BY id) FILTER (WHERE place <= 5) INTO found, examples
                FROM (SELECT id, sku, row_number() OVER (ORDER BY id) AS place FROM products WHERE measure = 'weight') AS p;
                IF found > 0 THEN
                    RAISE EXCEPTION 'Nothing was changed. % product(s) are sold by weight, which the old version cannot keep. The first ones: %. Delete them, or recover a copy made before.', found, examples;
                END IF;
            END $$;
            DROP TRIGGER tr_inventory_entries_measure ON inventory_entries;
            DROP FUNCTION reject_measure_change();
            """);

        migrationBuilder.DropForeignKey(
            name: "fk_inventory_entries_product",
            table: "inventory_entries");

        migrationBuilder.DropUniqueConstraint(
            name: "ak_products_id_measure",
            table: "products");

        migrationBuilder.DropCheckConstraint(
            name: "ck_products_measure",
            table: "products");

        migrationBuilder.DropIndex(
            name: "ix_inventory_entries_product_measure",
            table: "inventory_entries");

        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_quantity",
            table: "inventory_entries");

        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_quantity_whole",
            table: "inventory_entries");

        migrationBuilder.DropCheckConstraint(
            name: "ck_inventory_entries_serial_number_quantity",
            table: "inventory_entries");

        migrationBuilder.DropColumn(
            name: "measure",
            table: "products");

        migrationBuilder.DropColumn(
            name: "measure",
            table: "inventory_entries");

        migrationBuilder.AlterColumn<int>(
            name: "quantity",
            table: "inventory_entries",
            type: "integer",
            nullable: false,
            oldClrType: typeof(decimal),
            oldType: "numeric(13,3)",
            oldPrecision: 13,
            oldScale: 3);

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_quantity",
            table: "inventory_entries",
            sql: "quantity >= 0");

        migrationBuilder.AddCheckConstraint(
            name: "ck_inventory_entries_serial_number_quantity",
            table: "inventory_entries",
            sql: "serial_number IS NULL OR quantity <= 1");

        migrationBuilder.AddForeignKey(
            name: "fk_inventory_entries_product",
            table: "inventory_entries",
            column: "product_id",
            principalTable: "products",
            principalColumn: "id");
    }
}
