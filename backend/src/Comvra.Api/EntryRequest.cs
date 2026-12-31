using System.ComponentModel.DataAnnotations;
using Comvra.Api.Data;

namespace Comvra.Api;

/// <summary>
/// The values of an entry that the user writes. The rules check the texts already trimmed. It must
/// be public: validation skips internal types without a warning. The numbers can be null so that a
/// missing one is an error and never 0.
/// </summary>
public sealed record EntryRequest
{
    // How the product was sold for whoever wrote the quantity. It must still be the one of the product.
    [Required(ErrorMessage = ProductRequest.MeasureError)]
    [AllowedValues(Measures.Unit, Measures.Weight, ErrorMessage = ProductRequest.MeasureError)]
    public string? Measure { get; init; }

    [Required(ErrorMessage = "Escribí una cantidad.")]
    [Quantity]
    public decimal? Quantity { get; init; }

    [Required(ErrorMessage = "Escribí un costo.")]
    [Amount("costo")]
    public decimal? Cost { get; init; }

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
/// Rejects a quantity that doesn't fit how the product is sold. It gives only the first error. With an
/// unknown measure, only a negative quantity is wrong for sure. It isn't IValidatableObject, which runs only
/// when no field has an error, so this error would be missing from the answer.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class QuantityAttribute : ValidationAttribute
{
    public override bool RequiresValidationContext => true;

    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        var request = (EntryRequest)validationContext.ObjectInstance;
        var error = (request.Measure, value) switch
        {
            (_, < 0m) => "La cantidad no puede ser menor que 0.",
            (Measures.Unit, > 2_147_483_647m) => "La cantidad no puede ser mayor que 2.147.483.647.",
            (Measures.Weight, > 999_999.999m) => "La cantidad no puede ser mayor que 999.999,999 kilos.",
            (Measures.Unit, decimal quantity) when decimal.Truncate(quantity) != quantity =>
                "La cantidad por unidad tiene que ser un número entero.",
            (Measures.Weight, decimal quantity) when decimal.Round(quantity, 3) != quantity =>
                "La cantidad en kilos puede tener 3 decimales como máximo.",
            (Measures.Unit, > 1m) when request.SerialNumber is not null =>
                "Si hay número de serie, la cantidad solo puede ser 0 o 1.",
            _ => null,
        };
        return error is null ? ValidationResult.Success : new(error, [validationContext.MemberName!]);
    }
}
