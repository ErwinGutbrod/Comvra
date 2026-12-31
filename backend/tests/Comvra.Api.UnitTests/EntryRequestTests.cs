using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Xunit;

namespace Comvra.Api.UnitTests;

public class EntryRequestTests
{
    private const string OneUnit = "Si hay número de serie, la cantidad solo puede ser 0 o 1.";

    private const string Negative = "La cantidad no puede ser menor que 0.";
    private const string NoMeasure = "Falta cómo se vende el producto. Mandá \"unit\" o \"weight\".";

    private static readonly EntryRequest Valid = new() { Measure = "unit", Quantity = 1, Cost = 1 };

    [Fact]
    public void MissingNumbers_AreRejected_AndTheOtherFieldsAreOptional()
    {
        Assert.Equal([NoMeasure, "Escribí una cantidad.", "Escribí un costo."], Validate(new EntryRequest()));
        Assert.Empty(Validate(Valid));
    }

    // It gives only the first error.
    [Theory]
    [InlineData("unit", "-1", Negative)]
    [InlineData("unit", "-0.5", Negative)]
    [InlineData("unit", "0")]
    [InlineData("unit", "1.0")]
    [InlineData("unit", "2147483647")]
    [InlineData("unit", "2147483647.5", "La cantidad no puede ser mayor que 2.147.483.647.")]
    [InlineData("unit", "2147483648", "La cantidad no puede ser mayor que 2.147.483.647.")]
    [InlineData("unit", "1.5", "La cantidad por unidad tiene que ser un número entero.")]
    [InlineData("unit", "0.0001", "La cantidad por unidad tiene que ser un número entero.")]
    [InlineData("weight", "-0.001", Negative)]
    [InlineData("weight", "-0.0001", Negative)]
    [InlineData("weight", "0")]
    [InlineData("weight", "0.001")]
    [InlineData("weight", "0.350")]
    [InlineData("weight", "0.3500")]
    [InlineData("weight", "1250")]
    [InlineData("weight", "999999.999")]
    [InlineData("weight", "999999.9991", "La cantidad no puede ser mayor que 999.999,999 kilos.")]
    [InlineData("weight", "1000000", "La cantidad no puede ser mayor que 999.999,999 kilos.")]
    [InlineData("weight", "0.0001", "La cantidad en kilos puede tener 3 decimales como máximo.")]
    [InlineData("weight", "1.2505", "La cantidad en kilos puede tener 3 decimales como máximo.")]
    public void AQuantity_HasTheLimitsAndDecimals_OfItsMeasure(string measure, string text, params string[] expected)
    {
        var quantity = decimal.Parse(text, CultureInfo.InvariantCulture);
        Assert.Equal(expected, Validate(Valid with { Measure = measure, Quantity = quantity }));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("liter")]
    [InlineData("Weight")]
    public void WithoutAKnownMeasure_TheQuantityIsOnlyMissingOrNegative(string? measure)
    {
        var request = Valid with { Measure = measure, SerialNumber = "S" };
        Assert.Equal([NoMeasure, "Escribí una cantidad."], Validate(request with { Quantity = null }));
        Assert.Equal([NoMeasure, Negative], Validate(request with { Quantity = -1 }));
        Assert.Equal([NoMeasure], Validate(request with { Quantity = 1.5m }));
        Assert.Equal([NoMeasure], Validate(request with { Quantity = 10_000_000_000.0001m }));
    }

    // It gives only the first error.
    [Theory]
    [InlineData("-0.01", "El costo no puede ser menor que 0.")]
    [InlineData("-0.001", "El costo no puede ser menor que 0.")]
    [InlineData("0")]
    [InlineData("0.01")]
    [InlineData("12.5")]
    [InlineData("12.500")]
    [InlineData("12.505", "El costo puede tener 2 decimales como máximo.")]
    [InlineData("0.001", "El costo puede tener 2 decimales como máximo.")]
    [InlineData("9999999999.99")]
    [InlineData("9999999999.990")]
    [InlineData("9999999999.991", "El costo no puede ser mayor que 9.999.999.999,99 pesos.")]
    [InlineData("10000000000", "El costo no puede ser mayor que 9.999.999.999,99 pesos.")]
    public void ACost_HasLimits_AndTwoDecimals(string text, params string[] expected)
    {
        var amount = decimal.Parse(text, CultureInfo.InvariantCulture);
        Assert.Equal(expected, Validate(Valid with { Cost = amount }));
    }

    [Theory]
    [InlineData("0027-12-31", false)]
    [InlineData("1899-12-31", false)]
    [InlineData("1900-01-01", true)]
    [InlineData("9999-12-31", true)]
    public void AnExpiryDate_IsFromTheYear1900On(string date, bool isValid)
    {
        string[] expected = isValid ? [] : ["Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026."];
        var request = Valid with { ExpiryDate = DateOnly.Parse(date, CultureInfo.InvariantCulture) };
        Assert.Equal(expected, Validate(request));
    }

    [Theory]
    [InlineData(0, "S")]
    [InlineData(1, "S")]
    [InlineData(2, "S", OneUnit)]
    [InlineData(int.MaxValue, "S", OneUnit)]
    [InlineData(-1, "S", Negative)]
    [InlineData(2, null)]
    [InlineData(2, " \t")]
    public void AQuantityWithASerialNumber_IsZeroOrOne(int quantity, string? serialNumber, params string[] expected) =>
        Assert.Equal(expected, Validate(Valid with { Quantity = quantity, SerialNumber = serialNumber }));

    [Fact]
    public void AWeight_CanHaveASerialNumber() =>
        Assert.Empty(Validate(Valid with { Measure = "weight", Quantity = 7.35m, SerialNumber = "S" }));

    [Fact]
    public void Texts_AreTrimmed_AndBlankIsEmpty()
    {
        var request = Valid with { SerialNumber = "\u00A0 Sn  1\n", Location = "\tShelf  A\u2028" };
        Assert.Equal(("Sn  1", "Shelf  A"), (request.SerialNumber, request.Location));
        Assert.Empty(Validate(request));

        var blank = Valid with { SerialNumber = "", Location = " \u00A0\n" };
        Assert.Equal((null, null), (blank.SerialNumber, blank.Location));
        Assert.Empty(Validate(blank));
    }

    [Fact]
    public void Lengths_AreCountedAfterTrimming()
    {
        Assert.Empty(Validate(WithLength(100)));
        Assert.Equal(
            [
                "El número de serie puede tener hasta 100 caracteres.",
                "La ubicación puede tener hasta 100 caracteres.",
            ],
            Validate(WithLength(101)));

        static EntryRequest WithLength(int length)
        {
            var text = $" {new string('a', length)} ";
            return Valid with { SerialNumber = text, Location = text };
        }
    }

    [Theory]
    [InlineData('\t')]
    [InlineData('\n')]
    [InlineData('\r')]
    [InlineData('\u2028')]
    [InlineData('\0')]
    [InlineData('\u007F')]
    [InlineData('\u0085')]
    public void ControlCharacters_AreRejected(char character)
    {
        var text = $"a{character}b";
        Assert.Equal(
            [
                "El número de serie tiene más de un renglón o símbolos que no se pueden usar.",
                "La ubicación tiene más de un renglón o símbolos que no se pueden usar.",
            ],
            Validate(Valid with { SerialNumber = text, Location = text }));
    }

    [Fact]
    public void EveryWrongField_HasItsError()
    {
        var results = GetResults(new EntryRequest
        {
            Measure = "unit",
            Quantity = 2,
            Cost = -1,
            ExpiryDate = new DateOnly(1899, 12, 31),
            SerialNumber = "a\nb",
            Location = new string('a', 101),
        });

        Assert.Equal(
            ["Quantity", "Cost", "ExpiryDate", "SerialNumber", "Location"],
            results.Select(result => Assert.Single(result.MemberNames)));
    }

    private static IEnumerable<string?> Validate(EntryRequest request) =>
        GetResults(request).Select(result => result.ErrorMessage);

    private static List<ValidationResult> GetResults(EntryRequest request)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(request, new ValidationContext(request), results, validateAllProperties: true);
        return results;
    }
}
