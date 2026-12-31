namespace Comvra.Api.Data;

/// <summary>
/// How a product is sold. They are texts and not an enum, so that an unknown value reaches the validation.
/// </summary>
public static class Measures
{
    public const string Unit = "unit";

    /// <summary>In kilos.</summary>
    public const string Weight = "weight";
}
