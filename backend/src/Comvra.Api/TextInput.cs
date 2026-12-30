using System.ComponentModel.DataAnnotations;

namespace Comvra.Api;

internal static class TextInput
{
    /// <summary>Removes the white space at both ends. Blank text is the same as no text: null.</summary>
    public static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

/// <summary>Rejects control characters and line breaks. Tabs and line breaks can be allowed.</summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class NoControlCharactersAttribute : ValidationAttribute
{
    public bool AllowTabsAndLineBreaks { get; set; }

    public override bool IsValid(object? value) => value is not string text || !text.Any(IsRejected);

    private bool IsRejected(char c) => c switch
    {
        '\t' or '\n' or '\r' or '\u2028' or '\u2029' => !AllowTabsAndLineBreaks,
        _ => char.IsControl(c),
    };
}
