using System.ComponentModel.DataAnnotations;

namespace Comvra.Api;

/// <summary>
/// The values of an entry that the user writes. The rules check the texts already trimmed. It must
/// be public: validation skips internal types without a warning. The numbers can be null so that a
/// missing one is an error and never 0.
/// </summary>
public sealed record EntryRequest
{
    [Required(ErrorMessage = "Escribí una cantidad.")]
    [Range(0, int.MaxValue, ErrorMessage = "La cantidad no puede ser menor que 0.")]
    [OneUnitWithSerialNumber(ErrorMessage = "Si hay número de serie, la cantidad solo puede ser 0 o 1.")]
    public int? Quantity { get; init; }

    [Required(ErrorMessage = "Escribí un costo.")]
    [Amount("costo")]
    public decimal? Cost { get; init; }

    [Required(ErrorMessage = "Escribí un precio.")]
    [Amount("precio")]
    public decimal? Price { get; init; }

    [Range(typeof(DateOnly), "1900-01-01", "9999-12-31", ParseLimitsInInvariantCulture = true,
        ErrorMessage = "Escribí una fecha completa, desde el año 1900, o dejá el campo vacío. Por ejemplo: 31/12/2026.")]
    public DateOnly? ExpiryDate { get; init; }

    [StringLength(100, ErrorMessage = "El número de serie puede tener hasta 100 caracteres.")]
    [NoControlCharacters(ErrorMessage = "El número de serie tiene más de un renglón o símbolos que no se pueden usar.")]
    public string? SerialNumber { get; init => field = TextInput.Clean(value); }

    [StringLength(100, ErrorMessage = "La ubicación puede tener hasta 100 caracteres.")]
    [NoControlCharacters(ErrorMessage = "La ubicación tiene más de un renglón o símbolos que no se pueden usar.")]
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
            < 0m => $"El {name} no puede ser menor que 0.",
            > 9_999_999_999.99m => $"El {name} no puede ser mayor que 9.999.999.999,99 pesos.",
            decimal amount when decimal.Round(amount, 2) != amount => $"El {name} puede tener 2 decimales como máximo.",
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
