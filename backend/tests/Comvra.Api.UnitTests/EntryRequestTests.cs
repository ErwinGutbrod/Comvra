using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Xunit;

namespace Comvra.Api.UnitTests;

public class EntryRequestTests
{
    private const string OneUnit = "Si hay número de serie, la cantidad solo puede ser 0 o 1.";

    private static readonly EntryRequest Valid = new() { Quantity = 1, Cost = 1, Price = 2 };

    [Fact]
    public void MissingNumbers_AreRejected_AndTheOtherFieldsAreOptional()
    {
        Assert.Equal(["Escribí una cantidad.", "Escribí un costo.", "Escribí un precio."], Validate(new EntryRequest()));
        Assert.Empty(Validate(Valid));
    }

    [Theory]
    [InlineData(int.MinValue, "La cantidad no puede ser menor que 0.")]
    [InlineData(-1, "La cantidad no puede ser menor que 0.")]
    [InlineData(0)]
    [InlineData(int.MaxValue)]
    public void AQuantity_IsZeroOrMore(int quantity, params string[] expected) =>
        Assert.Equal(expected, Validate(Valid with { Quantity = quantity }));

    // Each amount gives only the first error.
    [Theory]
    [InlineData("-0.01", "El {0} no puede ser menor que 0.")]
    [InlineData("-0.001", "El {0} no puede ser menor que 0.")]
    [InlineData("0")]
    [InlineData("0.01")]
    [InlineData("12.5")]
    [InlineData("12.500")]
    [InlineData("12.505", "El {0} puede tener 2 decimales como máximo.")]
    [InlineData("0.001", "El {0} puede tener 2 decimales como máximo.")]
    [InlineData("9999999999.99")]
    [InlineData("9999999999.990")]
    [InlineData("9999999999.991", "El {0} no puede ser mayor que 9.999.999.999,99 pesos.")]
    [InlineData("10000000000", "El {0} no puede ser mayor que 9.999.999.999,99 pesos.")]
    public void Amounts_HaveLimits_AndTwoDecimals(string text, params string[] expected)
    {
        var amount = decimal.Parse(text, CultureInfo.InvariantCulture);
        Assert.Equal(
            expected.Select(error => error.Replace("{0}", "costo")), Validate(Valid with { Cost = amount }));
        Assert.Equal(
            expected.Select(error => error.Replace("{0}", "precio")), Validate(Valid with { Price = amount }));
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
    [InlineData(-1, "S", "La cantidad no puede ser menor que 0.")]
    [InlineData(2, null)]
    [InlineData(2, " \t")]
    public void AQuantityWithASerialNumber_IsZeroOrOne(int quantity, string? serialNumber, params string[] expected) =>
        Assert.Equal(expected, Validate(Valid with { Quantity = quantity, SerialNumber = serialNumber }));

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
            Quantity = 2,
            Cost = -1,
            ExpiryDate = new DateOnly(1899, 12, 31),
            SerialNumber = "a\nb",
            Location = new string('a', 101),
        });

        Assert.Equal(
            ["Quantity", "Cost", "Price", "ExpiryDate", "SerialNumber", "Location"],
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
