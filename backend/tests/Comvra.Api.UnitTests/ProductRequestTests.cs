using System.ComponentModel.DataAnnotations;
using Xunit;

namespace Convra.Api.UnitTests;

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
        var request = new ProductRequest { Sku = blank, Name = blank, Description = blank };

        Assert.Equal((null, null, null), (request.Sku, request.Name, request.Description));
        Assert.Equal(["Enter a SKU.", "Enter a name."], Validate(request));
    }

    [Fact]
    public void Lengths_AreCountedAfterTrimming()
    {
        Assert.Empty(Validate(CreateRequest(50, 200, 1000)));
        Assert.Equal(
            [
                "The SKU can have at most 50 characters.",
                "The name can have at most 200 characters.",
                "The description can have at most 1,000 characters.",
            ],
            Validate(CreateRequest(51, 201, 1001)));

        static ProductRequest CreateRequest(int sku, int name, int description) => new()
        {
            Sku = $" {new string('a', sku)} ",
            Name = $" {new string('a', name)} ",
            Description = $" {new string('a', description)} ",
        };
    }

    [Fact]
    public void AnEmoji_CountsAsTwoCharacters()
    {
        var emoji = string.Concat(Enumerable.Repeat("\U0001F600", 25));
        Assert.Empty(Validate(new ProductRequest { Sku = emoji, Name = "Drill" }));
        Assert.Equal(
            ["The SKU can have at most 50 characters."],
            Validate(new ProductRequest { Sku = emoji + "\U0001F600", Name = "Drill" }));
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
            "The SKU has line breaks or other characters that can't be used.",
            "The name has line breaks or other characters that can't be used.",
            .. isAllowedInDescription
                ? Array.Empty<string>()
                : ["The description has characters that can't be used."],
        ];

        Assert.Equal(expected, Validate(new ProductRequest { Sku = text, Name = text, Description = text }));
    }

    private static IEnumerable<string?> Validate(ProductRequest request)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(request, new ValidationContext(request), results, validateAllProperties: true);
        return results.Select(result => result.ErrorMessage);
    }
}
