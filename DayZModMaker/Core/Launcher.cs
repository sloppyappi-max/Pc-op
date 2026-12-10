namespace DayZModMaker.Core;

/// <summary>Command lines for testing a mod locally: a DayZ server and the game joining it.</summary>
public static class Launcher
{
    public const int Port = 2302;

    /// <summary>With the Test menu (@mod_Test) both mods load on the server and in the game, even for a server-only mod.</summary>
    public static string ServerArgs(string mod, bool clientNeeded, bool testMenu = false) =>
        $"-config=serverDZ.cfg -port={Port} -profiles=profiles -dologs -adminlog -netlog -freezecheck " +
        (testMenu ? $"\"-mod=@{mod};@{TestMod(mod)}\"" : $"\"{(clientNeeded ? "-mod" : "-servermod")}=@{mod}\"");

    public static string GameArgs(string mod, bool clientNeeded, bool testMenu = false) =>
        (testMenu ? $"\"-mod=@{mod};@{TestMod(mod)}\" " : clientNeeded ? $"\"-mod=@{mod}\" " : "") + $"-connect=127.0.0.1 -port={Port}";

    /// <summary>The Test menu mod made for a mod (see testmenu.js).</summary>
    public static string TestMod(string mod) => mod + "_Test";

    /// <summary>Server command line for a modded server: mods players also load, and server-only mods, in load order.</summary>
    public static string ServerArgs(IEnumerable<string> mods, IEnumerable<string> serverMods, int port = Port, int cpuCount = 0)
    {
        var args = $"-config=serverDZ.cfg -port={port} -profiles=profiles" + (cpuCount > 0 ? $" -cpuCount={cpuCount}" : "") +
                   " -dologs -adminlog -netlog -freezecheck";
        var m = mods.ToList();
        var s = serverMods.ToList();
        if (m.Count > 0) args += $" \"-mod={string.Join(';', m)}\"";
        if (s.Count > 0) args += $" \"-servermod={string.Join(';', s)}\"";
        return args;
    }

    /// <summary>Game command line that loads these mod folders (full paths or names in the game folder) and joins the local server.</summary>
    public static string GameArgs(IEnumerable<string> modFolders, int port = Port)
    {
        var m = modFolders.ToList();
        return (m.Count > 0 ? $"\"-mod={string.Join(';', m)}\" " : "") + $"-connect=127.0.0.1 -port={port}";
    }

    /// <summary>Sets the map (mission template) in serverDZ.cfg, with a backup. Returns a message.</summary>
    public static string SetMission(string serverDir, string mission)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(mission, "^[A-Za-z0-9_.-]+$")) throw new InvalidDataException("That isn't a valid mission folder name.");
        if (!Directory.Exists(Path.Combine(serverDir, "mpmissions", mission)))
            return $"The map wasn't changed: mpmissions\\{mission} isn't in your server folder. Copy the map's mission folder there first.";
        var cfg = Path.Combine(serverDir, "serverDZ.cfg");
        if (!File.Exists(cfg)) throw new FileNotFoundException("serverDZ.cfg was not found in the server folder.", cfg);
        var text = File.ReadAllText(cfg);
        // the template line sits inside class Missions { class DayZ { ... } }; only change it where it already is
        if (ConfigPatcher.GetCfgValue(text, "template") == null)
            return $"The map wasn't changed: serverDZ.cfg has no template line. Add  template=\"{mission}\";  inside class Missions → class DayZ.";
        var updated = ConfigPatcher.SetCfgValue(text, "template", $"\"{mission}\"");
        if (updated == text) return $"serverDZ.cfg already uses {mission}.";
        var bak = ConfigPatcher.Backup(cfg);
        File.WriteAllText(cfg, updated);
        return $"Set the map to {mission} in serverDZ.cfg (backup: {Path.GetFileName(bak)}).";
    }

    /// <summary>
    /// Makes serverDZ.cfg accept a local, unsigned test mod and a game started without BattlEye.
    /// Only for a private test server. A backup of the file is made first.
    /// </summary>
    public static List<string> PrepareTestServer(string serverDir)
    {
        var cfg = Path.Combine(serverDir, "serverDZ.cfg");
        if (!File.Exists(cfg)) throw new FileNotFoundException("serverDZ.cfg was not found in the server folder.", cfg);
        var text = File.ReadAllText(cfg);
        var log = new List<string>();
        var updated = ConfigPatcher.SetCfgValue(text, "verifySignatures", "0");
        updated = ConfigPatcher.SetCfgValue(updated, "BattlEye", "0");
        if (updated == text)
        {
            log.Add("serverDZ.cfg is already set up for local testing.");
            return log;
        }
        var bak = ConfigPatcher.Backup(cfg);
        File.WriteAllText(cfg, updated);
        log.Add($"Set verifySignatures = 0 and BattlEye = 0 in serverDZ.cfg (backup: {Path.GetFileName(bak)}).");
        log.Add("Undo this before opening the server to the public.");
        return log;
    }
}
