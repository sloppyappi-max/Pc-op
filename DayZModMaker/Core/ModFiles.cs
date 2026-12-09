namespace DayZModMaker.Core;

/// <summary>Writes a built mod to disk and copies it into DayZ and DayZ Server folders.</summary>
public static class ModFiles
{
    /// <summary>Checks that a relative path from the editor stays inside the output folder.</summary>
    public static string SafeJoin(string root, string relative)
    {
        if (string.IsNullOrWhiteSpace(relative) || Path.IsPathRooted(relative) || relative.Contains(':'))
            throw new InvalidDataException($"Bad file path in build: {relative}");
        var full = Path.GetFullPath(Path.Combine(root, relative.Replace('\\', '/')));
        var rootFull = Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        if (!full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException($"Bad file path in build: {relative}");
        return full;
    }

    public static bool ValidModName(string mod) =>
        mod.Length is > 0 and < 80 && mod.All(c => char.IsAsciiLetterOrDigit(c) || c == '_');

    /// <summary>
    /// Writes the files into outputRoot\mod. The parts the maker generates (@mod, source\mod, server and the
    /// top-level scripts) are replaced so deleted items don't linger. keys_private and anything else is kept.
    /// </summary>
    public static string WriteBuild(string outputRoot, string mod, IEnumerable<(string Path, byte[] Data)> files)
    {
        if (!ValidModName(mod)) throw new InvalidDataException("The mod name can only use letters, numbers and _.");
        var dir = Path.Combine(outputRoot, mod);
        Directory.CreateDirectory(dir);
        var keep = Path.Combine(dir, "@" + mod, "keys");
        var savedKeys = Directory.Exists(keep)
            ? Directory.GetFiles(keep, "*.bikey").ToDictionary(f => Path.GetFileName(f), File.ReadAllBytes)
            : new Dictionary<string, byte[]>();
        foreach (var sub in new[] { "@" + mod, Path.Combine("source", mod), "server" })
        {
            var p = Path.Combine(dir, sub);
            if (Directory.Exists(p)) Directory.Delete(p, recursive: true);
        }
        foreach (var (rel, data) in files)
        {
            var full = SafeJoin(dir, rel);
            Directory.CreateDirectory(Path.GetDirectoryName(full)!);
            File.WriteAllBytes(full, data);
        }
        // a rebuilt PBO is unsigned again, but the public key stays valid for the next signing
        if (savedKeys.Count > 0)
        {
            Directory.CreateDirectory(keep);
            foreach (var (name, data) in savedKeys) File.WriteAllBytes(Path.Combine(keep, name), data);
        }
        return dir;
    }

    public static void CopyDirectory(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.GetFiles(from)) File.Copy(f, Path.Combine(to, Path.GetFileName(f)), overwrite: true);
        foreach (var d in Directory.GetDirectories(from)) CopyDirectory(d, Path.Combine(to, Path.GetFileName(d)));
    }

    /// <summary>Replaces target\@mod with the built @mod folder.</summary>
    public static string InstallModFolder(string buildDir, string mod, string targetDir)
    {
        var src = Path.Combine(buildDir, "@" + mod);
        if (!Directory.Exists(src)) throw new DirectoryNotFoundException("Build the mod first.");
        var dest = Path.Combine(targetDir, "@" + mod);
        if (Directory.Exists(dest)) Directory.Delete(dest, recursive: true);
        CopyDirectory(src, dest);
        return dest;
    }

    /// <summary>
    /// Installs the mod on a DayZ server: @mod folder, its .bikey (if signed) and, if the build has loot
    /// settings, types.xml registered in the mission's cfgeconomycore.xml. Returns a log for the user.
    /// </summary>
    public static List<string> InstallToServer(string buildDir, string mod, string serverDir, string? mission)
    {
        var log = new List<string>();
        var dest = InstallModFolder(buildDir, mod, serverDir);
        log.Add($"Copied @{mod} to {dest}");

        var keys = Path.Combine(dest, "keys");
        var bikeys = Directory.Exists(keys) ? Directory.GetFiles(keys, "*.bikey") : Array.Empty<string>();
        foreach (var k in bikeys)
        {
            Directory.CreateDirectory(Path.Combine(serverDir, "keys"));
            File.Copy(k, Path.Combine(serverDir, "keys", Path.GetFileName(k)), overwrite: true);
            log.Add($"Copied key {Path.GetFileName(k)} to the server's keys folder");
        }

        var types = Path.Combine(buildDir, "server", "types.xml");
        if (File.Exists(types))
        {
            if (string.IsNullOrWhiteSpace(mission))
            {
                log.Add("Loot settings were not installed: pick a mission folder first.");
                return log;
            }
            var missionDir = Path.Combine(serverDir, "mpmissions", mission);
            var core = Path.Combine(missionDir, "cfgeconomycore.xml");
            if (!File.Exists(core))
            {
                log.Add($"Loot settings were not installed: {core} was not found.");
                return log;
            }
            var folder = mod.ToLowerInvariant() + "_ce";
            Directory.CreateDirectory(Path.Combine(missionDir, folder));
            File.Copy(types, Path.Combine(missionDir, folder, "types.xml"), overwrite: true);
            log.Add($"Copied types.xml to mpmissions\\{mission}\\{folder}");
            var (text, changed) = ConfigPatcher.AddCeFolder(File.ReadAllText(core), folder);
            if (changed)
            {
                var bak = ConfigPatcher.Backup(core);
                File.WriteAllText(core, text);
                log.Add($"Registered it in cfgeconomycore.xml (backup: {Path.GetFileName(bak)})");
            }
            else log.Add("cfgeconomycore.xml already lists it");
        }
        return log;
    }
}
