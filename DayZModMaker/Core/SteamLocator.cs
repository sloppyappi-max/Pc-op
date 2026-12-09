using System.Text.RegularExpressions;

namespace DayZModMaker.Core;

/// <summary>Finds DayZ, DayZ Server and DayZ Tools in the user's Steam libraries.</summary>
public static partial class SteamLocator
{
    public const string GameFolder = "DayZ";
    public const string ServerFolder = "DayZServer";
    public const string ToolsFolder = "DayZ Tools";

    [GeneratedRegex("\"path\"\\s+\"((?:[^\"\\\\]|\\\\.)*)\"", RegexOptions.IgnoreCase)]
    private static partial Regex PathEntry();

    /// <summary>Reads the library paths out of steamapps\libraryfolders.vdf.</summary>
    public static List<string> ParseLibraryFolders(string vdf)
    {
        var result = new List<string>();
        foreach (Match m in PathEntry().Matches(vdf))
        {
            var p = m.Groups[1].Value.Replace("\\\\", "\\");
            if (!result.Contains(p, StringComparer.OrdinalIgnoreCase)) result.Add(p);
        }
        return result;
    }

    /// <summary>All Steam library roots: the Steam folder itself plus the ones in libraryfolders.vdf.</summary>
    public static List<string> Libraries(string? steamPath)
    {
        var libs = new List<string>();
        if (string.IsNullOrWhiteSpace(steamPath)) return libs;
        libs.Add(steamPath);
        var vdf = Path.Combine(steamPath, "steamapps", "libraryfolders.vdf");
        try
        {
            if (File.Exists(vdf))
                foreach (var p in ParseLibraryFolders(File.ReadAllText(vdf)))
                    if (!libs.Contains(p, StringComparer.OrdinalIgnoreCase)) libs.Add(p);
        }
        catch (IOException) { }
        return libs;
    }

    public static string? FindApp(IEnumerable<string> libraries, string folder, string mustContain)
    {
        foreach (var lib in libraries)
        {
            var dir = Path.Combine(lib, "steamapps", "common", folder);
            if (File.Exists(Path.Combine(dir, mustContain))) return dir;
        }
        return null;
    }

    public static bool IsGameDir(string? d) => d != null && File.Exists(Path.Combine(d, "DayZ_x64.exe"));
    public static bool IsServerDir(string? d) => d != null && File.Exists(Path.Combine(d, "DayZServer_x64.exe"));
    public static bool IsToolsDir(string? d) => d != null && Directory.Exists(Path.Combine(d, "Bin"));

    /// <summary>Fills in any folder the settings don't have yet. Returns true if something changed.</summary>
    public static bool Detect(AppSettings s, string? steamPath)
    {
        var libs = Libraries(steamPath);
        bool changed = false;
        if (!IsGameDir(s.DayZDir)) { var d = FindApp(libs, GameFolder, "DayZ_x64.exe"); if (d != null) { s.DayZDir = d; changed = true; } }
        if (!IsServerDir(s.ServerDir)) { var d = FindApp(libs, ServerFolder, "DayZServer_x64.exe"); if (d != null) { s.ServerDir = d; changed = true; } }
        if (!IsToolsDir(s.ToolsDir))
        {
            var d = libs.Select(l => Path.Combine(l, "steamapps", "common", ToolsFolder)).FirstOrDefault(IsToolsDir);
            if (d != null) { s.ToolsDir = d; changed = true; }
        }
        if (s.Mission == null && IsServerDir(s.ServerDir))
        {
            var m = Missions(s.ServerDir!);
            s.Mission = m.FirstOrDefault(x => x.Contains("chernarus", StringComparison.OrdinalIgnoreCase)) ?? m.FirstOrDefault();
            changed |= s.Mission != null;
        }
        return changed;
    }

    /// <summary>Mission folders in the server's mpmissions folder (the ones with a cfgeconomycore.xml).</summary>
    public static List<string> Missions(string serverDir)
    {
        var dir = Path.Combine(serverDir, "mpmissions");
        if (!Directory.Exists(dir)) return new();
        return Directory.GetDirectories(dir)
            .Where(d => File.Exists(Path.Combine(d, "cfgeconomycore.xml")))
            .Select(Path.GetFileName).OfType<string>()
            .OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
    }
}
