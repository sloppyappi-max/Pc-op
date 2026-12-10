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

    /// <summary>The files a mod's own central economy folder can hold.</summary>
    public static readonly HashSet<string> CeFiles = new(StringComparer.OrdinalIgnoreCase) { "types.xml", "cfgspawnabletypes.xml", "events.xml" };

    /// <summary>
    /// Changes the given &lt;var&gt; values in the mission's db/globals.xml (a backup is kept). Only numbers, and only vars the file already has.
    /// </summary>
    public static List<string> ApplyGlobals(string serverDir, string mission, string varsXml)
    {
        var log = new List<string>();
        var values = ConfigPatcher.ReadGlobals(varsXml);
        var bad = values.Where(v => !ConfigPatcher.IsSafeGlobal(v.Key, v.Value)).Select(v => v.Key).ToList();
        foreach (var b in bad) values.Remove(b);
        if (bad.Count > 0) log.Add($"Economy settings left out (not numbers): {string.Join(", ", bad)}");
        if (values.Count == 0) return log;
        var file = Path.Combine(serverDir, "mpmissions", mission, "db", "globals.xml");
        if (!File.Exists(file))
        {
            log.Add($"Economy settings were not saved: {file} was not found.");
            return log;
        }
        var text = File.ReadAllText(file);
        var updated = ConfigPatcher.SetGlobals(text, values, out var missing);
        if (updated == text) log.Add("globals.xml already has your economy settings");
        else
        {
            var bak = ConfigPatcher.Backup(file);
            File.WriteAllText(file, updated);
            log.Add($"Saved {values.Count - missing.Count} economy settings to {mission}\\db\\globals.xml (backup: {Path.GetFileName(bak)})");
        }
        if (missing.Count > 0) log.Add($"Not in your globals.xml, so left out: {string.Join(", ", missing)}");
        return log;
    }

    /// <summary>The cfgeconomycore type for a loot file name.</summary>
    public static string EconomyType(string fileName) => fileName.ToLowerInvariant() switch
    {
        "cfgspawnabletypes.xml" => "spawnabletypes",
        "events.xml" => "events",
        _ => "types",
    };

    /// <summary>Undoes the mod maker's edits to the server: restores the newest backups of serverDZ.cfg, cfgeconomycore.xml and globals.xml.</summary>
    public static List<string> RestoreServerBackups(string serverDir, string? mission)
    {
        var log = new List<string>();
        var files = new List<string> { Path.Combine(serverDir, "serverDZ.cfg") };
        if (!string.IsNullOrWhiteSpace(mission))
        {
            files.Add(Path.Combine(serverDir, "mpmissions", mission, "cfgeconomycore.xml"));
            files.Add(Path.Combine(serverDir, "mpmissions", mission, "db", "globals.xml"));
        }
        foreach (var f in files)
        {
            var restored = ConfigPatcher.RestoreLatestBackup(f);
            log.Add(restored == null ? $"No backup of {Path.GetFileName(f)} to restore." : $"Restored {Path.GetFileName(f)} from {restored}");
        }
        return log;
    }

    /// <summary>Writes a file into the server folder (like start_server.bat). An existing, different file is backed up first.</summary>
    public static string WriteServerFile(string serverDir, string name, string text)
    {
        if (name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || name.Contains('/') || name.Contains('\\') || name.StartsWith('.'))
            throw new InvalidDataException("Bad file name.");
        var file = Path.Combine(serverDir, name);
        if (File.Exists(file))
        {
            if (File.ReadAllText(file) == text) return $"{name} is already up to date.";
            var bak = ConfigPatcher.Backup(file);
            File.WriteAllText(file, text);
            return $"Updated {name} in the server folder (backup: {Path.GetFileName(bak)}).";
        }
        File.WriteAllText(file, text);
        return $"Wrote {name} to the server folder.";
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
    /// <summary>Copies the Test menu mod (@mod_Test) next to the mod. Only for a local test server or game.</summary>
    public static string InstallTestMenu(string buildDir, string mod, string targetDir)
    {
        var test = Launcher.TestMod(mod);
        if (!Directory.Exists(Path.Combine(buildDir, "@" + test))) throw new DirectoryNotFoundException("The Test menu isn't in the build. Build the mod again with the Test menu switched on.");
        return $"Copied @{test} (Test menu, only for testing) to {InstallModFolder(buildDir, test, targetDir)}";
    }

    public static List<string> InstallToServer(string buildDir, string mod, string serverDir, string? mission, bool testMenu = false)
    {
        var log = new List<string>();
        var dest = InstallModFolder(buildDir, mod, serverDir);
        log.Add($"Copied @{mod} to {dest}");
        if (testMenu) log.Add(InstallTestMenu(buildDir, mod, serverDir));

        var keys = Path.Combine(dest, "keys");
        var bikeys = Directory.Exists(keys) ? Directory.GetFiles(keys, "*.bikey") : Array.Empty<string>();
        foreach (var k in bikeys)
        {
            Directory.CreateDirectory(Path.Combine(serverDir, "keys"));
            File.Copy(k, Path.Combine(serverDir, "keys", Path.GetFileName(k)), overwrite: true);
            log.Add($"Copied key {Path.GetFileName(k)} to the server's keys folder");
        }

        // central economy files from build\server (not the hand-install helpers or globals_changes.xml)
        var serverFiles = Directory.Exists(Path.Combine(buildDir, "server"))
            ? Directory.GetFiles(Path.Combine(buildDir, "server"), "*.xml")
                .Where(f => CeFiles.Contains(Path.GetFileName(f))).ToList()
            : new List<string>();
        var globalsFile = Path.Combine(buildDir, "server", "globals_changes.xml");
        if (File.Exists(globalsFile))
        {
            if (string.IsNullOrWhiteSpace(mission)) log.Add("Economy settings were not saved: pick a mission folder first.");
            else log.AddRange(ApplyGlobals(serverDir, mission, File.ReadAllText(globalsFile)));
        }
        if (serverFiles.Count > 0)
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
            var target = Path.Combine(missionDir, folder);
            if (Directory.Exists(target)) Directory.Delete(target, true); // drop files from older builds
            Directory.CreateDirectory(target);
            var entries = new List<(string, string)>();
            foreach (var f in serverFiles)
            {
                var name = Path.GetFileName(f);
                File.Copy(f, Path.Combine(target, name), overwrite: true);
                entries.Add((name, EconomyType(name)));
            }
            log.Add($"Copied {string.Join(", ", entries.Select(e => e.Item1))} to mpmissions\\{mission}\\{folder}");
            var (text, changed) = ConfigPatcher.EnsureCeFolder(File.ReadAllText(core), folder, entries);
            if (changed)
            {
                var bak = ConfigPatcher.Backup(core);
                File.WriteAllText(core, text);
                log.Add($"Registered them in cfgeconomycore.xml (backup: {Path.GetFileName(bak)})");
            }
            else log.Add("cfgeconomycore.xml already lists them");
        }
        return log;
    }
}
