using Microsoft.Extensions.Configuration.Ini;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.FileProviders.Physical;

namespace Convra.Api;

internal static class EnvFile
{
    /// <summary>Reads the .env file in the repository root, in Development only.</summary>
    public static void AddEnvFile(this WebApplicationBuilder builder)
    {
        if (!builder.Environment.IsDevelopment())
        {
            return;
        }

        var path = Path.GetFullPath(
            builder.Configuration["ENV_FILE"] ?? "../../../.env",
            builder.Environment.ContentRootPath);
        if (!File.Exists(path))
        {
            return;
        }

        // First means lowest priority, so environment variables and the command line win.
        builder.Configuration.Sources.Insert(0, new IniConfigurationSource
        {
            // By default, the provider hides files whose name starts with a dot.
            FileProvider = new PhysicalFileProvider(Path.GetDirectoryName(path)!, ExclusionFilters.None),
            Path = Path.GetFileName(path),
        });
    }
}
