using System.ComponentModel.DataAnnotations;

namespace Comvra.Api;

/// <summary>
/// The values of a product that the user writes. The rules check them already trimmed. It must be
/// public: validation skips internal types without a warning.
/// </summary>
public sealed record ProductRequest
{
    [Required(ErrorMessage = "Enter a SKU.")]
    [StringLength(50, ErrorMessage = "The SKU can have at most 50 characters.")]
    [NoControlCharacters(ErrorMessage = "The SKU has line breaks or other characters that can't be used.")]
    public string? Sku { get; init => field = TextInput.Clean(value); }

    [Required(ErrorMessage = "Enter a name.")]
    [StringLength(200, ErrorMessage = "The name can have at most 200 characters.")]
    [NoControlCharacters(ErrorMessage = "The name has line breaks or other characters that can't be used.")]
    public string? Name { get; init => field = TextInput.Clean(value); }

    [StringLength(1000, ErrorMessage = "The description can have at most 1,000 characters.")]
    [NoControlCharacters(
        AllowTabsAndLineBreaks = true, ErrorMessage = "The description has characters that can't be used.")]
    public string? Description { get; init => field = TextInput.Clean(value); }
}
