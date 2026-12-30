using System.ComponentModel.DataAnnotations;

namespace Comvra.Api;

/// <summary>
/// The values of a product that the user writes. The rules check them already trimmed. It must be
/// public: validation skips internal types without a warning.
/// </summary>
public sealed record ProductRequest
{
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
}
