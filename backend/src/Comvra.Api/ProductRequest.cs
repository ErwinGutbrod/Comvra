using System.ComponentModel.DataAnnotations;
using Comvra.Api.Data;

namespace Comvra.Api;

/// <summary>
/// The values of a product that the user writes. The rules check them already trimmed. It must be
/// public: validation skips internal types without a warning.
/// </summary>
public sealed record ProductRequest
{
    internal const string MeasureError = "Falta cómo se vende el producto. Mandá \"unit\" o \"weight\".";

    [Required(ErrorMessage = "Escribí un código.")]
    [StringLength(50, ErrorMessage = "El código puede tener hasta 50 caracteres.")]
    [NoControlCharacters(ErrorMessage = "El código tiene más de un renglón o símbolos que no se pueden usar.")]
    public string? Sku { get; init => field = TextInput.Clean(value); }

    [Required(ErrorMessage = "Escribí un nombre.")]
    [StringLength(200, ErrorMessage = "El nombre puede tener hasta 200 caracteres.")]
    [NoControlCharacters(ErrorMessage = "El nombre tiene más de un renglón o símbolos que no se pueden usar.")]
    public string? Name { get; init => field = TextInput.Clean(value); }

    [StringLength(1000, ErrorMessage = "La descripción puede tener hasta 1.000 caracteres.")]
    [NoControlCharacters(
        AllowTabsAndLineBreaks = true, ErrorMessage = "La descripción tiene símbolos que no se pueden usar.")]
    public string? Description { get; init => field = TextInput.Clean(value); }

    [Required(ErrorMessage = MeasureError)]
    [AllowedValues(Measures.Unit, Measures.Weight, ErrorMessage = MeasureError)]
    public string? Measure { get; init; }

    // Null and a missing field both give null. JSON calls init only when the field is there, also with null.
    [SentPrice(ErrorMessage = "Falta el precio. Para guardar el producto sin precio, mandá null.")]
    [Amount("precio")]
    public decimal? Price { get; init { field = value; IsPriceSent = true; } }

    // Not public, so it isn't part of the JSON.
    internal bool IsPriceSent { get; private init; }
}

/// <summary>
/// Rejects a request without the field of the price, but accepts null. Otherwise, an old web app that
/// doesn't send it would erase the price. It inherits from [Required] so that the OpenAPI document says
/// that the field is required. [JsonRequired] would give a 400 without "errors".
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class SentPriceAttribute : RequiredAttribute
{
    public override bool RequiresValidationContext => true;

    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext) =>
        validationContext.ObjectInstance is ProductRequest { IsPriceSent: false }
            ? new(ErrorMessage, [validationContext.MemberName!])
            : ValidationResult.Success;
}
