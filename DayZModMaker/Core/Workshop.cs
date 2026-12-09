using System.Text.RegularExpressions;

namespace DayZModMaker.Core;

/// <summary>A DayZ mod downloaded from the Steam Workshop.</summary>
public sealed record WorkshopMod(string Id, string Name, string Path, string FolderName, int Keys);

/// <summary>
/// Steam Workshop mods for DayZ (steamapps\workshop\content\221100\&lt;id&gt;) and setting them up on a
/// local DayZ Server: each one is linked (or copied) in as @Name and its .bikey goes into the keys folder.
/// </summary>
public static partial class Workshop
{
    public const string DayZAppId = "221100";

    [GeneratedRegex("^\\s*name\\s*=\\s*\"([^\"]*)\"", RegexOptions.Multiline | RegexOptions.IgnoreCase)]
    private static partial Regex NameLine();

    [GeneratedRegex("[^A-Za-z0-9_.-]+")]
    private static partial Regex NotFolderSafe();

    [GeneratedRegex("^@[A-Za-z0-9_.-]+$")]
    private static partial Regex ModFolder();

    public static bool ValidFolderName(string? name) => name != null && name.Length < 100 && ModFolder().IsMatch(name);
    public static bool ValidId(string? id) => !string.IsNullOrEmpty(id) && id.Length < 20 && id.All(char.IsAsciiDigit);

    /// <summary>The workshop download folders for DayZ in each Steam library that has one.</summary>
    public static List<string> ContentDirs(IEnumerable<string> libraries) =>
        libraries.Select(l => System.IO.Path.Combine(l, "steamapps", "workshop", "content", DayZAppId))
                 .Where(Directory.Exists).ToList();

    /// <summary>The mod's name from meta.cpp (written by Steam) or mod.cpp (written by the mod author).</summary>
    public static string? ReadName(string modDir)
    {
        foreach (var f in new[] { "meta.cpp", "mod.cpp" })
        {
            var file = System.IO.Path.Combine(modDir, f);
            try
            {
                if (!File.Exists(file)) continue;
                var m = NameLine().Match(File.ReadAllText(file));
                if (m.Success && m.Groups[1].Value.Trim().Length > 0) return m.Groups[1].Value.Trim();
            }
            catch (IOException) { }
        }
        return null;
    }

    /// <summary>"Community Online Tools" -> "@Community-Online-Tools": a folder name that works in -mod=.</summary>
    public static string FolderName(string name)
    {
        var s = NotFolderSafe().Replace(name.Trim(), "-").Trim('-', '.');
        return "@" + (s.Length == 0 ? "Mod" : s);
    }

    /// <summary>Every downloaded DayZ Workshop mod, by name.</summary>
    public static List<WorkshopMod> Find(IEnumerable<string> libraries)
    {
        var list = new List<WorkshopMod>();
        foreach (var root in ContentDirs(libraries))
        {
            foreach (var dir in Directory.GetDirectories(root))
            {
                var id = System.IO.Path.GetFileName(dir);
                if (!ValidId(id) || list.Any(m => m.Id == id)) continue;
                var name = ReadName(dir) ?? id;
                list.Add(new WorkshopMod(id, name, dir, FolderName(name), Keys(dir).Count));
            }
        }
        return list.OrderBy(m => m.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public static string? FindById(IEnumerable<string> libraries, string id) =>
        ValidId(id) ? ContentDirs(libraries).Select(d => System.IO.Path.Combine(d, id)).FirstOrDefault(Directory.Exists) : null;

    /// <summary>The .bikey files a mod ships (usually in keys\ or Keys\).</summary>
    public static List<string> Keys(string modDir)
    {
        try { return Directory.EnumerateFiles(modDir, "*.bikey", SearchOption.AllDirectories).ToList(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return new(); }
    }

    /// <summary>
    /// Puts a mod folder at dest: a directory junction on Windows (no copy, and it stays up to date when Steam
    /// updates the mod), a symbolic link elsewhere, or a copy if linking isn't possible. An existing link is
    /// replaced; a real folder someone made by hand is left alone.
    /// </summary>
    public static string LinkOrCopy(string source, string dest)
    {
        if (Directory.Exists(dest))
        {
            var info = new DirectoryInfo(dest);
            if (info.LinkTarget == null && !info.Attributes.HasFlag(FileAttributes.ReparsePoint)) return "kept";
            Directory.Delete(dest); // removes the link, not the files it points to
        }
        try
        {
            if (OperatingSystem.IsWindows())
            {
                var cmd = System.IO.Path.Combine(Environment.SystemDirectory, "cmd.exe");
                var parent = System.IO.Path.GetDirectoryName(dest)!;
                var (exit, _) = DayZTools.Run(cmd, $"/c mklink /J {DayZTools.Quote(dest)} {DayZTools.Quote(source)}", parent, 30_000);
                if (exit == 0 && Directory.Exists(dest)) return "linked";
            }
            else
            {
                Directory.CreateSymbolicLink(dest, source);
                return "linked";
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or TimeoutException) { }
        ModFiles.CopyDirectory(source, dest);
        return "copied";
    }

    /// <summary>
    /// Sets each mod up in the server folder: Workshop mods (with an ID) are linked in under their folder name and
    /// their keys copied to keys\. Mods without an ID must already be in the server folder. Returns a log.
    /// </summary>
    public static List<string> InstallOnServer(IEnumerable<string> libraries, string serverDir, IEnumerable<(string Name, string? Id)> mods)
    {
        var log = new List<string>();
        var libs = libraries.ToList();
        foreach (var (name, id) in mods)
        {
            if (!ValidFolderName(name)) throw new InvalidDataException($"\"{name}\" isn't a valid mod folder name (it starts with @, no spaces).");
            var dest = System.IO.Path.Combine(serverDir, name);
            if (string.IsNullOrEmpty(id))
            {
                log.Add(Directory.Exists(dest)
                    ? $"{name}: already in the server folder."
                    : $"{name}: not found. Add its Workshop ID, or copy the mod into the server folder yourself.");
                continue;
            }
            var source = FindById(libs, id);
            if (source == null)
            {
                log.Add($"{name}: not downloaded yet. Subscribe to it on the Steam Workshop (ID {id}) and let Steam download it.");
                continue;
            }
            var how = LinkOrCopy(source, dest);
            log.Add(how switch
            {
                "linked" => $"{name}: linked from the Workshop download.",
                "copied" => $"{name}: copied from the Workshop download.",
                _ => $"{name}: your own copy in the server folder was left as it is (delete it to use the Workshop version).",
            });
            var keys = Keys(source);
            if (keys.Count > 0)
            {
                var keyDir = System.IO.Path.Combine(serverDir, "keys");
                Directory.CreateDirectory(keyDir);
                foreach (var k in keys) File.Copy(k, System.IO.Path.Combine(keyDir, System.IO.Path.GetFileName(k)), overwrite: true);
                log.Add($"{name}: copied {string.Join(", ", keys.Select(System.IO.Path.GetFileName))} to the server's keys folder.");
            }
        }
        return log;
    }
}
