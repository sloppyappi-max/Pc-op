using System.Text.Json;
using System.Text.Json.Serialization;

namespace DayZModMaker.Core;

/// <summary>User settings, stored as JSON in %AppData%\DayZModMaker\settings.json.</summary>
public sealed class AppSettings
{
    public string? DayZDir { get; set; }
    public string? ServerDir { get; set; }
    public string? ToolsDir { get; set; }
    public string? OutputDir { get; set; }
    public string? Mission { get; set; }
    public List<string> Recent { get; set; } = new();

    public static string DefaultFolder { get; } =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "DayZModMaker");

    private static readonly JsonSerializerOptions Json = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    [JsonIgnore] public string FilePath { get; private set; } = Path.Combine(DefaultFolder, "settings.json");

    public static AppSettings Load(string? folder = null)
    {
        var path = Path.Combine(folder ?? DefaultFolder, "settings.json");
        AppSettings s;
        try
        {
            s = File.Exists(path) ? JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(path), Json) ?? new() : new();
        }
        catch (Exception)
        {
            s = new(); // a broken settings file shouldn't stop the app
        }
        s.FilePath = path;
        s.Recent ??= new();
        return s;
    }

    public void Save()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        var tmp = FilePath + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, Json));
        File.Move(tmp, FilePath, overwrite: true);
    }

    public void AddRecent(string path, int max = 10)
    {
        Recent.RemoveAll(p => string.Equals(p, path, StringComparison.OrdinalIgnoreCase));
        Recent.Insert(0, path);
        if (Recent.Count > max) Recent.RemoveRange(max, Recent.Count - max);
    }

    /// <summary>Where builds go when the user hasn't picked a folder: Documents\DayZ Mod Maker.</summary>
    public string EffectiveOutputDir =>
        string.IsNullOrWhiteSpace(OutputDir)
            ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "DayZ Mod Maker")
            : OutputDir!;
}
