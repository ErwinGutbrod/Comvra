using System.ComponentModel.DataAnnotations;

namespace Comvra.Api;

/// <summary>
/// The values of an entry that the user writes. The rules check the texts already trimmed. It must
/// be public: validation skips internal types without a warning. The numbers can be null so that a
/// missing one is an error and never 0.
/// </summary>
public sealed record EntryRequest
{
    [Required(ErrorMessage = "Enter a quantity.")]
    [Range(0, int.MaxValue, ErrorMessage = "The quantity can't be negative.")]
    [OneUnitWithSerialNumber(ErrorMessage = "The quantity can only be 0 or 1 with a serial number.")]
    public int? Quantity { get; init; }

    [Required(ErrorMessage = "Enter a cost.")]
    [Amount("cost")]
    public decimal? Cost { get; init; }

    [Required(ErrorMessage = "Enter a price.")]
    [Amount("price")]
    public decimal? Price { get; init; }

    [Range(typeof(DateOnly), "1900-01-01", "9999-12-31", ParseLimitsInInvariantCulture = true,
        ErrorMessage = "Enter a complete date from the year 1900 on, or leave it empty.")]
    public DateOnly? ExpiryDate { get; init; }

    [StringLength(100, ErrorMessage = "The serial number can have at most 100 characters.")]
    [NoControlCharacters(ErrorMessage = "The serial number has line breaks or other characters that can't be used.")]
    public string? SerialNumber { get; init => field = TextInput.Clean(value); }

    [StringLength(100, ErrorMessage = "The location can have at most 100 characters.")]
    [NoControlCharacters(ErrorMessage = "The location has line breaks or other characters that can't be used.")]
    public string? Location { get; init => field = TextInput.Clean(value); }
}

/// <summary>
/// Rejects an amount that is negative, too large or has more than 2 decimals, which PostgreSQL would
/// round. It gives only the first error.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class AmountAttribute(string name) : ValidationAttribute
{
    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        var error = value switch
        {
            < 0m => $"The {name} can't be negative.",
            > 9_999_999_999.99m => $"The {name} can be at most 9999999999.99.",
            decimal amount when decimal.Round(amount, 2) != amount => $"The {name} can have at most 2 decimals.",
            _ => null,
        };
        return error is null ? ValidationResult.Success : new(error, [validationContext.MemberName!]);
    }
}

/// <summary>
/// Rejects a quantity above 1 with a serial number. It isn't IValidatableObject, which runs only
/// when no field has an error, so this error would be missing from the answer.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class OneUnitWithSerialNumberAttribute : ValidationAttribute
{
    public override bool RequiresValidationContext => true;

    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext) =>
        value is > 1 && validationContext.ObjectInstance is EntryRequest { SerialNumber: not null }
            ? new(ErrorMessage, [validationContext.MemberName!])
            : ValidationResult.Success;
}
