namespace DayZModMaker.Core;

/// <summary>Command lines for testing a mod locally: a DayZ server and the game joining it.</summary>
public static class Launcher
{
    public const int Port = 2302;

    public static string ServerArgs(string mod, bool clientNeeded) =>
        $"-config=serverDZ.cfg -port={Port} -profiles=profiles -dologs -adminlog -netlog -freezecheck " +
        $"\"{(clientNeeded ? "-mod" : "-servermod")}=@{mod}\"";

    public static string GameArgs(string mod, bool clientNeeded) =>
        (clientNeeded ? $"\"-mod=@{mod}\" " : "") + $"-connect=127.0.0.1 -port={Port}";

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
