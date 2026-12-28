using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Xunit;

namespace Convra.Api.UnitTests;

public class EntryRequestTests
{
    private const string OneUnit = "The quantity can only be 0 or 1 with a serial number.";

    private static readonly EntryRequest Valid = new() { Quantity = 1, Cost = 1, Price = 2 };

    [Fact]
    public void MissingNumbers_AreRejected_AndTheOtherFieldsAreOptional()
    {
        Assert.Equal(["Enter a quantity.", "Enter a cost.", "Enter a price."], Validate(new EntryRequest()));
        Assert.Empty(Validate(Valid));
    }

    [Theory]
    [InlineData(int.MinValue, "The quantity can't be negative.")]
    [InlineData(-1, "The quantity can't be negative.")]
    [InlineData(0)]
    [InlineData(int.MaxValue)]
    public void AQuantity_IsZeroOrMore(int quantity, params string[] expected) =>
        Assert.Equal(expected, Validate(Valid with { Quantity = quantity }));

    // Each amount gives only the first error.
    [Theory]
    [InlineData("-0.01", "The {0} can't be negative.")]
    [InlineData("-0.001", "The {0} can't be negative.")]
    [InlineData("0")]
    [InlineData("0.01")]
    [InlineData("12.5")]
    [InlineData("12.500")]
    [InlineData("12.505", "The {0} can have at most 2 decimals.")]
    [InlineData("0.001", "The {0} can have at most 2 decimals.")]
    [InlineData("9999999999.99")]
    [InlineData("9999999999.990")]
    [InlineData("9999999999.991", "The {0} can be at most 9999999999.99.")]
    [InlineData("10000000000", "The {0} can be at most 9999999999.99.")]
    public void Amounts_HaveLimits_AndTwoDecimals(string text, params string[] expected)
    {
        var amount = decimal.Parse(text, CultureInfo.InvariantCulture);
        Assert.Equal(
            expected.Select(error => error.Replace("{0}", "cost")), Validate(Valid with { Cost = amount }));
        Assert.Equal(
            expected.Select(error => error.Replace("{0}", "price")), Validate(Valid with { Price = amount }));
    }

    [Theory]
    [InlineData("0027-12-31", false)]
    [InlineData("1899-12-31", false)]
    [InlineData("1900-01-01", true)]
    [InlineData("9999-12-31", true)]
    public void AnExpiryDate_IsFromTheYear1900On(string date, bool isValid)
    {
        string[] expected = isValid ? [] : ["Enter a complete date from the year 1900 on, or leave it empty."];
        var request = Valid with { ExpiryDate = DateOnly.Parse(date, CultureInfo.InvariantCulture) };
        Assert.Equal(expected, Validate(request));
    }

    [Theory]
    [InlineData(0, "S")]
    [InlineData(1, "S")]
    [InlineData(2, "S", OneUnit)]
    [InlineData(int.MaxValue, "S", OneUnit)]
    [InlineData(-1, "S", "The quantity can't be negative.")]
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
                "The serial number can have at most 100 characters.",
                "The location can have at most 100 characters.",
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
                "The serial number has line breaks or other characters that can't be used.",
                "The location has line breaks or other characters that can't be used.",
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
