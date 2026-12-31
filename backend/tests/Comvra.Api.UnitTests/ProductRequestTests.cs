using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Xunit;

namespace Comvra.Api.UnitTests;

public class ProductRequestTests
{
    // Every white space character at both ends, including the no-break space and U+0085.
    private const string WhiteSpace =
        "\t\n\v\f\r \u0085\u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200A" +
        "\u2028\u2029\u202F\u205F\u3000";

    [Fact]
    public void Values_AreTrimmed_AndKeepTheirSpacesAndCase()
    {
        var request = new ProductRequest
        {
            Sku = $"{WhiteSpace}Ab  1{WhiteSpace}",
            Name = $"{WhiteSpace}Big  Drill{WhiteSpace}",
            Description = $"{WhiteSpace}One\n\tTwo{WhiteSpace}",
            Measure = "unit",
            Price = null,
        };

        Assert.Equal(("Ab  1", "Big  Drill", "One\n\tTwo"), (request.Sku, request.Name, request.Description));
        Assert.Empty(Validate(request));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(WhiteSpace)]
    public void BlankValues_AreEmpty(string? blank)
    {
        var request = new ProductRequest { Sku = blank, Name = blank, Description = blank, Measure = "unit", Price = null };

        Assert.Equal((null, null, null), (request.Sku, request.Name, request.Description));
        Assert.Equal(["Escribí un código.", "Escribí un nombre."], Validate(request));
    }

    [Fact]
    public void Lengths_AreCountedAfterTrimming()
    {
        Assert.Empty(Validate(CreateRequest(50, 200, 1000)));
        Assert.Equal(
            [
                "El código puede tener hasta 50 caracteres.",
                "El nombre puede tener hasta 200 caracteres.",
                "La descripción puede tener hasta 1.000 caracteres.",
            ],
            Validate(CreateRequest(51, 201, 1001)));

        static ProductRequest CreateRequest(int sku, int name, int description) => new()
        {
            Sku = $" {new string('a', sku)} ",
            Name = $" {new string('a', name)} ",
            Description = $" {new string('a', description)} ",
            Measure = "unit",
            Price = null,
        };
    }

    [Fact]
    public void AnEmoji_CountsAsTwoCharacters()
    {
        var emoji = string.Concat(Enumerable.Repeat("\U0001F600", 25));
        Assert.Empty(Validate(new ProductRequest { Sku = emoji, Name = "Drill", Measure = "unit", Price = null }));
        Assert.Equal(
            ["El código puede tener hasta 50 caracteres."],
            Validate(new ProductRequest { Sku = emoji + "\U0001F600", Name = "Drill", Measure = "unit", Price = null }));
    }

    [Theory]
    [InlineData('\t', true)]
    [InlineData('\n', true)]
    [InlineData('\r', true)]
    [InlineData('\u2028', true)]
    [InlineData('\u2029', true)]
    [InlineData('\0', false)]
    [InlineData('\v', false)]
    [InlineData('\u001F', false)]
    [InlineData('\u007F', false)]
    [InlineData('\u0085', false)]
    [InlineData('\u009F', false)]
    public void ControlCharacters_AreRejected_ExceptTabsAndLineBreaksInTheDescription(
        char character, bool isAllowedInDescription)
    {
        var text = $"a{character}b";
        string[] expected =
        [
            "El código tiene más de un renglón o símbolos que no se pueden usar.",
            "El nombre tiene más de un renglón o símbolos que no se pueden usar.",
            .. isAllowedInDescription
                ? Array.Empty<string>()
                : ["La descripción tiene símbolos que no se pueden usar."],
        ];

        Assert.Equal(
            expected,
            Validate(new ProductRequest { Sku = text, Name = text, Description = text, Measure = "unit", Price = null }));
    }

    [Theory]
    [InlineData("unit", true)]
    [InlineData("weight", true)]
    [InlineData(null, false)]
    [InlineData("", false)]
    [InlineData(" ", false)]
    [InlineData("liter", false)]
    [InlineData("Weight", false)]
    [InlineData(" unit", false)]
    public void AMeasure_IsUnitOrWeight(string? measure, bool isValid)
    {
        string[] expected = isValid ? [] : ["Falta cómo se vende el producto. Mandá \"unit\" o \"weight\"."];
        Assert.Equal(expected, Validate(new ProductRequest { Sku = "1", Name = "Cheese", Measure = measure, Price = null }));
    }

    [Fact]
    public void APrice_CanBeNull_ButNotMissing()
    {
        Assert.Empty(Validate(new ProductRequest { Sku = "1", Name = "Drill", Measure = "unit", Price = null }));
        Assert.Equal(
            ["Falta el precio. Para guardar el producto sin precio, mandá null."],
            Validate(new ProductRequest { Sku = "1", Name = "Drill", Measure = "unit" }));
    }

    // It gives only the first error.
    [Theory]
    [InlineData("-0.01", "El precio no puede ser menor que 0.")]
    [InlineData("-0.001", "El precio no puede ser menor que 0.")]
    [InlineData("0")]
    [InlineData("0.01")]
    [InlineData("12.500")]
    [InlineData("12.505", "El precio puede tener 2 decimales como máximo.")]
    [InlineData("9999999999.99")]
    [InlineData("9999999999.991", "El precio no puede ser mayor que 9.999.999.999,99 pesos.")]
    [InlineData("10000000000", "El precio no puede ser mayor que 9.999.999.999,99 pesos.")]
    public void APrice_HasLimits_AndTwoDecimals(string text, params string[] expected)
    {
        var price = decimal.Parse(text, CultureInfo.InvariantCulture);
        Assert.Equal(expected, Validate(new ProductRequest { Sku = "1", Name = "Drill", Measure = "unit", Price = price }));
    }

    private static IEnumerable<string?> Validate(ProductRequest request)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(request, new ValidationContext(request), results, validateAllProperties: true);
        return results.Select(result => result.ErrorMessage);
    }
}
