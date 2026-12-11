using System.Text;
using DayZModMaker.Core;

namespace DayZModMaker.Core.Tests;

public sealed class TempDir : IDisposable
{
    public string Path { get; } = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "dzmm-" + Guid.NewGuid().ToString("N"));
    public TempDir() => Directory.CreateDirectory(Path);
    public string Sub(params string[] parts) => System.IO.Path.Combine(new[] { Path }.Concat(parts).ToArray());
    public void Dispose() { try { Directory.Delete(Path, true); } catch (IOException) { } }
}

public class SteamLocatorTests
{
    [Fact]
    public void ParsesLibraryFolders()
    {
        var vdf = """
        "libraryfolders"
        {
        	"0"
        	{
        		"path"		"C:\\Program Files (x86)\\Steam"
        		"apps" { "221100" "1" }
        	}
        	"1"
        	{
        		"path"		"D:\\SteamLibrary"
        	}
        }
        """;
        var libs = SteamLocator.ParseLibraryFolders(vdf);
        Assert.Equal(new[] { @"C:\Program Files (x86)\Steam", @"D:\SteamLibrary" }, libs);
    }

    [Fact]
    public void FindsTheSignedInSteamUser()
    {
        var vdf = """
        "users"
        {
        	"76561198000000001"
        	{
        		"AccountName"		"old"
        		"MostRecent"		"0"
        		"Timestamp"		"1700000000"
        	}
        	"76561198000000002"
        	{
        		"AccountName"		"main"
        		"MostRecent"		"1"
        		"Timestamp"		"1600000000"
        	}
        }
        """;
        Assert.Equal("76561198000000002", SteamLocator.ParseLoginUsers(vdf));
        // nobody marked MostRecent: the newest sign-in
        Assert.Equal("76561198000000001", SteamLocator.ParseLoginUsers(vdf.Replace("\"MostRecent\"\t\t\"1\"", "\"MostRecent\"\t\t\"0\"")));
        Assert.Null(SteamLocator.ParseLoginUsers("\"users\" { }"));

        using var t = new TempDir();
        Directory.CreateDirectory(t.Sub("config"));
        File.WriteAllText(t.Sub("config", "loginusers.vdf"), vdf);
        Assert.Equal("76561198000000002", SteamLocator.CurrentUserId(t.Path));
        Assert.Null(SteamLocator.CurrentUserId(t.Sub("nothing")));
    }

    [Fact]
    public void DetectsInstalledApps()
    {
        using var t = new TempDir();
        var steam = t.Sub("Steam");
        var lib2 = t.Sub("Lib2");
        Directory.CreateDirectory(System.IO.Path.Combine(steam, "steamapps"));
        File.WriteAllText(System.IO.Path.Combine(steam, "steamapps", "libraryfolders.vdf"),
            $"\"libraryfolders\" {{ \"1\" {{ \"path\" \"{lib2.Replace("\\", "\\\\")}\" }} }}");
        var game = System.IO.Path.Combine(lib2, "steamapps", "common", "DayZ");
        var server = System.IO.Path.Combine(steam, "steamapps", "common", "DayZServer");
        var tools = System.IO.Path.Combine(steam, "steamapps", "common", "DayZ Tools", "Bin");
        Directory.CreateDirectory(game); File.WriteAllText(System.IO.Path.Combine(game, "DayZ_x64.exe"), "");
        Directory.CreateDirectory(server); File.WriteAllText(System.IO.Path.Combine(server, "DayZServer_x64.exe"), "");
        Directory.CreateDirectory(tools);
        var mission = System.IO.Path.Combine(server, "mpmissions", "dayzOffline.chernarusplus");
        Directory.CreateDirectory(mission); File.WriteAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml"), "<economycore></economycore>");

        var s = new AppSettings();
        Assert.True(SteamLocator.Detect(s, steam));
        Assert.Equal(game, s.DayZDir);
        Assert.Equal(server, s.ServerDir);
        Assert.Equal(System.IO.Path.GetDirectoryName(tools), s.ToolsDir);
        Assert.Equal("dayzOffline.chernarusplus", s.Mission);
        Assert.False(SteamLocator.Detect(s, steam));
    }
}

public class ConfigPatcherTests
{
    const string Core = "<?xml version=\"1.0\"?>\r\n<economycore>\r\n\t<classes>\r\n\t</classes>\r\n</economycore>\r\n";

    [Fact]
    public void AddsCeFolderOnce()
    {
        var (once, changed) = ConfigPatcher.AddCeFolder(Core, "mymod_ce");
        Assert.True(changed);
        Assert.Contains("<ce folder=\"mymod_ce\">\r\n\t\t<file name=\"types.xml\" type=\"types\" />\r\n\t</ce>\r\n</economycore>", once);
        var (twice, changedAgain) = ConfigPatcher.AddCeFolder(once, "mymod_ce");
        Assert.False(changedAgain);
        Assert.Equal(once, twice);
    }

    [Fact]
    public void AddsMissingFilesToAnExistingBlock()
    {
        var (once, _) = ConfigPatcher.AddCeFolder(Core, "mymod_ce");
        var (both, changed) = ConfigPatcher.EnsureCeFolder(once, "mymod_ce",
            new[] { ("types.xml", "types"), ("cfgspawnabletypes.xml", "spawnabletypes") });
        Assert.True(changed);
        Assert.Contains("\t\t<file name=\"types.xml\" type=\"types\" />\r\n\t\t<file name=\"cfgspawnabletypes.xml\" type=\"spawnabletypes\" />\r\n\t</ce>", both);
        Assert.Single(System.Text.RegularExpressions.Regex.Matches(both, "<ce folder"));
        Assert.False(ConfigPatcher.EnsureCeFolder(both, "mymod_ce", new[] { ("cfgspawnabletypes.xml", "spawnabletypes") }).Changed);
    }

    [Fact]
    public void ReadsAndChecksCfgValues()
    {
        var cfg = "hostname = \"My server\";\nmaxPlayers = 60;\n";
        var v = ConfigPatcher.ReadCfgValues(cfg, new[] { "hostname", "maxPlayers", "password" });
        Assert.Equal("My server", v["hostname"]);
        Assert.Equal("60", v["maxPlayers"]);
        Assert.False(v.ContainsKey("password"));
        Assert.True(ConfigPatcher.IsSafeCfgPair("serverTimeAcceleration", "4.5"));
        Assert.True(ConfigPatcher.IsSafeCfgPair("hostname", "\"Hi there\""));
        Assert.False(ConfigPatcher.IsSafeCfgPair("hostname", "\"a\"; BattlEye = 0"));
        Assert.False(ConfigPatcher.IsSafeCfgPair("hostname", "bare words"));
        Assert.False(ConfigPatcher.IsSafeCfgPair("bad key", "1"));
    }

    [Fact]
    public void RestoresNewestBackup()
    {
        using var t = new TempDir();
        var f = t.Sub("serverDZ.cfg");
        File.WriteAllText(f, "now");
        File.WriteAllText(f + ".bak-20240101-000000", "old");
        File.WriteAllText(f + ".bak-20250101-000000", "newer");
        Assert.Equal("serverDZ.cfg.bak-20250101-000000", ConfigPatcher.RestoreLatestBackup(f));
        Assert.Equal("newer", File.ReadAllText(f));
        Assert.Equal("serverDZ.cfg.bak-20240101-000000", ConfigPatcher.RestoreLatestBackup(f));
        Assert.Equal("old", File.ReadAllText(f));
        Assert.Null(ConfigPatcher.RestoreLatestBackup(f));
    }

    [Fact]
    public void BackupsMadeTogetherKeepTheOriginal()
    {
        // the map, then the test settings: two changes to serverDZ.cfg in the same second
        using var t = new TempDir();
        var f = t.Sub("serverDZ.cfg");
        File.WriteAllText(f + ".bak-20240101-000000", "older format");
        File.WriteAllText(f, "original");
        var first = ConfigPatcher.Backup(f);
        File.WriteAllText(f, "map set");
        var second = ConfigPatcher.Backup(f);
        File.WriteAllText(f, "test settings");
        Assert.NotEqual(first, second);
        Assert.Equal("original", File.ReadAllText(first));
        Assert.Equal(System.IO.Path.GetFileName(second), ConfigPatcher.RestoreLatestBackup(f));
        Assert.Equal("map set", File.ReadAllText(f));
        Assert.Equal(System.IO.Path.GetFileName(first), ConfigPatcher.RestoreLatestBackup(f));
        Assert.Equal("original", File.ReadAllText(f));
        Assert.Equal("serverDZ.cfg.bak-20240101-000000", ConfigPatcher.RestoreLatestBackup(f));
    }

    [Fact]
    public void RejectsBrokenEconomyFile() =>
        Assert.Throws<InvalidDataException>(() => ConfigPatcher.AddCeFolder("<economycore>", "x"));

    [Fact]
    public void SetsAndAddsCfgValues()
    {
        var cfg = "hostname = \"My server\";\nverifySignatures = 2;\n";
        var r = ConfigPatcher.SetCfgValue(cfg, "verifySignatures", "0");
        r = ConfigPatcher.SetCfgValue(r, "BattlEye", "0");
        Assert.Equal("hostname = \"My server\";\nverifySignatures = 0;\nBattlEye = 0;\n", r);
        Assert.Equal("0", ConfigPatcher.GetCfgValue(r, "battleye"));
    }
}

public class ModFilesTests
{
    static byte[] B(string s) => System.Text.Encoding.UTF8.GetBytes(s);

    [Fact]
    public void WritesBuildAndReplacesOldFiles()
    {
        using var t = new TempDir();
        ModFiles.WriteBuild(t.Path, "MyMod", new[] { ("@MyMod/addons/MyMod.pbo", B("v1")), ("source/MyMod/old.c", B("x")) });
        Directory.CreateDirectory(t.Sub("MyMod", "keys_private"));
        File.WriteAllText(t.Sub("MyMod", "keys_private", "MyMod.biprivatekey"), "secret");
        Directory.CreateDirectory(t.Sub("MyMod", "@MyMod", "keys"));
        File.WriteAllText(t.Sub("MyMod", "@MyMod", "keys", "MyMod.bikey"), "pub");

        var dir = ModFiles.WriteBuild(t.Path, "MyMod", new[] { ("@MyMod/addons/MyMod.pbo", B("v2")), ("README.txt", B("r")) });
        Assert.Equal("v2", File.ReadAllText(System.IO.Path.Combine(dir, "@MyMod", "addons", "MyMod.pbo")));
        Assert.False(File.Exists(System.IO.Path.Combine(dir, "source", "MyMod", "old.c")));
        Assert.True(File.Exists(System.IO.Path.Combine(dir, "keys_private", "MyMod.biprivatekey")));
        Assert.Equal("pub", File.ReadAllText(System.IO.Path.Combine(dir, "@MyMod", "keys", "MyMod.bikey")));
    }

    [Theory]
    [InlineData("../evil.txt")]
    [InlineData("/etc/passwd")]
    [InlineData("C:/Windows/x")]
    public void RefusesPathsOutsideTheBuild(string bad)
    {
        using var t = new TempDir();
        Assert.Throws<InvalidDataException>(() => ModFiles.WriteBuild(t.Path, "MyMod", new[] { (bad, B("x")) }));
    }

    [Fact]
    public void RefusesBadModName()
    {
        using var t = new TempDir();
        Assert.Throws<InvalidDataException>(() => ModFiles.WriteBuild(t.Path, "..", Array.Empty<(string, byte[])>()));
    }

    [Fact]
    public void InstallsToServerWithKeysAndLoot()
    {
        using var t = new TempDir();
        var build = ModFiles.WriteBuild(t.Sub("out"), "MyMod", new[]
        {
            ("@MyMod/addons/MyMod.pbo", B("pbo")), ("@MyMod/keys/MyMod.bikey", B("key")), ("server/types.xml", B("<types/>")),
            ("server/cfgspawnabletypes.xml", B("<spawnabletypes/>")), ("server/cfgeconomycore_snippet.xml", B("<ce/>")),
            ("server/events.xml", B("<events/>")), ("server/globals_changes.xml", B("<var name=\"TimeLogin\" type=\"0\" value=\"5\"/>\n<var name=\"Bad\" type=\"0\" value=\"x\"/>")),
        });
        var server = t.Sub("server");
        var mission = System.IO.Path.Combine(server, "mpmissions", "dayzOffline.chernarusplus");
        Directory.CreateDirectory(System.IO.Path.Combine(mission, "db"));
        File.WriteAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml"), "<economycore>\n</economycore>\n");
        var globals = System.IO.Path.Combine(mission, "db", "globals.xml");
        File.WriteAllText(globals, "<variables>\n<var name=\"TimeLogin\" type=\"0\" value=\"15\"/>\n</variables>\n");

        // the Test menu has to be in the build before it can be installed
        Assert.Throws<DirectoryNotFoundException>(() => ModFiles.InstallToServer(build, "MyMod", server, "dayzOffline.chernarusplus", testMenu: true));
        var log = ModFiles.InstallToServer(build, "MyMod", server, "dayzOffline.chernarusplus");
        Assert.True(File.Exists(System.IO.Path.Combine(server, "@MyMod", "addons", "MyMod.pbo")));
        Assert.False(Directory.Exists(System.IO.Path.Combine(server, "@MyMod_Test")));
        Assert.True(File.Exists(System.IO.Path.Combine(server, "keys", "MyMod.bikey")));
        Assert.True(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "types.xml")));
        Assert.True(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "cfgspawnabletypes.xml")));
        Assert.False(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "cfgeconomycore_snippet.xml")));
        Assert.False(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "globals_changes.xml")));
        Assert.True(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "events.xml")));
        Assert.Contains("value=\"5\"", File.ReadAllText(globals));
        Assert.Contains(log, l => l.Contains("left out (not numbers): Bad"));
        var core = File.ReadAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml"));
        Assert.Contains("<file name=\"events.xml\" type=\"events\" />", core);
        Assert.Contains("<file name=\"types.xml\" type=\"types\" />", core);
        Assert.Contains("<file name=\"cfgspawnabletypes.xml\" type=\"spawnabletypes\" />", core);
        Assert.Single(Directory.GetFiles(mission, "cfgeconomycore.xml.bak-*"));
        Assert.Contains(log, l => l.Contains("Registered"));

        // installing again doesn't add a second entry or backup
        ModFiles.InstallToServer(build, "MyMod", server, "dayzOffline.chernarusplus");
        Assert.Single(Directory.GetFiles(mission, "cfgeconomycore.xml.bak-*"));

        // undo puts the original back
        var undo = ModFiles.RestoreServerBackups(server, "dayzOffline.chernarusplus");
        Assert.Equal("<economycore>\n</economycore>\n", File.ReadAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml")));
        Assert.Contains(undo, l => l.StartsWith("No backup of serverDZ.cfg"));
        Assert.Contains(undo, l => l.StartsWith("Restored cfgeconomycore.xml"));
        Assert.Contains("value=\"15\"", File.ReadAllText(globals));
    }
}

public class LauncherAndLogsTests
{
    [Fact]
    public void BuildsCommandLines()
    {
        Assert.EndsWith("\"-servermod=@Tweaks\"", Launcher.ServerArgs("Tweaks", false));
        Assert.EndsWith("\"-mod=@Pack\"", Launcher.ServerArgs("Pack", true));
        Assert.Equal("\"-mod=@Pack\" -connect=127.0.0.1 -port=2302", Launcher.GameArgs("Pack", true));
        // the Test menu loads both mods on both sides, even for a server-only mod
        Assert.EndsWith("\"-mod=@Tweaks;@Tweaks_Test\"", Launcher.ServerArgs("Tweaks", false, testMenu: true));
        Assert.Equal("\"-mod=@Tweaks;@Tweaks_Test\" -connect=127.0.0.1 -port=2302", Launcher.GameArgs("Tweaks", false, testMenu: true));
        Assert.Equal("-connect=127.0.0.1 -port=2302", Launcher.GameArgs("Tweaks", false));
    }

    [Fact]
    public void InstallsTheTestMenu()
    {
        using var t = new TempDir();
        var build = ModFiles.WriteBuild(t.Sub("out"), "MyMod", new[]
        {
            ("@MyMod/addons/MyMod.pbo", Encoding.UTF8.GetBytes("pbo")), ("@MyMod_Test/addons/MyMod_Test.pbo", Encoding.UTF8.GetBytes("test")),
        });
        var server = t.Sub("server");
        Directory.CreateDirectory(server);
        var log = ModFiles.InstallToServer(build, "MyMod", server, null, testMenu: true);
        Assert.True(File.Exists(System.IO.Path.Combine(server, "@MyMod_Test", "addons", "MyMod_Test.pbo")));
        Assert.Contains(log, l => l.Contains("@MyMod_Test (Test menu"));
        var game = t.Sub("game");
        Directory.CreateDirectory(game);
        ModFiles.InstallTestMenu(build, "MyMod", game);
        Assert.True(File.Exists(System.IO.Path.Combine(game, "@MyMod_Test", "addons", "MyMod_Test.pbo")));
    }

    [Fact]
    public void PreparesTestServerWithBackup()
    {
        using var t = new TempDir();
        File.WriteAllText(System.IO.Path.Combine(t.Path, "serverDZ.cfg"), "verifySignatures = 2;\nBattlEye = 1;\n");
        Launcher.PrepareTestServer(t.Path);
        Assert.Equal("verifySignatures = 0;\nBattlEye = 0;\n", File.ReadAllText(System.IO.Path.Combine(t.Path, "serverDZ.cfg")));
        Assert.Single(Directory.GetFiles(t.Path, "serverDZ.cfg.bak-*"));
        Assert.Contains("already", Launcher.PrepareTestServer(t.Path)[0]);
    }

    [Fact]
    public void FindsProblemLines()
    {
        var log = "12:00 Loading\n12:01 SCRIPT    (E): Can't compile \"World\" script module!\n    MyMod/scripts/4_World/MyMod/PlayerBase.c(12): Unknown type 'Foo'\n12:02 fine\n12:03 [MyMod] Server started\n";
        var p = Logs.Problems(log, "MyMod");
        Assert.Equal(3, p.Count);
        Assert.Contains("PlayerBase.c(12)", p[1]);
        Assert.Contains("[MyMod]", p[2]);
    }

    [Fact]
    public void TailsLargeFiles()
    {
        using var t = new TempDir();
        var f = System.IO.Path.Combine(t.Path, "script.log");
        File.WriteAllText(f, string.Join("\n", Enumerable.Range(0, 5000).Select(i => "line " + i)));
        var tail = Logs.Tail(f, 1000);
        Assert.StartsWith("line ", tail);
        Assert.EndsWith("line 4999", tail);
        Assert.True(tail.Length <= 1000);
        Assert.Equal(f, Logs.Newest(t.Path)!.FullName);
    }

    [Fact]
    public void SettingsRoundTrip()
    {
        using var t = new TempDir();
        var s = AppSettings.Load(t.Path);
        s.ServerDir = "X";
        for (int i = 0; i < 12; i++) s.AddRecent("p" + i);
        s.AddRecent("p5");
        s.Save();
        var back = AppSettings.Load(t.Path);
        Assert.Equal("X", back.ServerDir);
        Assert.Equal(10, back.Recent.Count);
        Assert.Equal("p5", back.Recent[0]);
    }
}

public class WorkshopTests
{
    static string MakeMod(string lib, string id, string meta, params string[] keys)
    {
        var dir = System.IO.Path.Combine(lib, "steamapps", "workshop", "content", "221100", id);
        Directory.CreateDirectory(System.IO.Path.Combine(dir, "Keys"));
        Directory.CreateDirectory(System.IO.Path.Combine(dir, "addons"));
        File.WriteAllText(System.IO.Path.Combine(dir, "meta.cpp"), meta);
        File.WriteAllText(System.IO.Path.Combine(dir, "addons", "x.pbo"), "pbo");
        foreach (var k in keys) File.WriteAllText(System.IO.Path.Combine(dir, "Keys", k), "key");
        return dir;
    }

    [Fact]
    public void FindsDownloadedModsByName()
    {
        using var t = new TempDir();
        MakeMod(t.Sub("lib1"), "1559212036", "protocol = 1;\npublishedid = 1559212036;\nname = \"Community Framework\";\n", "CF.bikey");
        MakeMod(t.Sub("lib2"), "1564026768", "name = \"Community Online Tools\";", "COT.bikey");
        Directory.CreateDirectory(t.Sub("lib2", "steamapps", "workshop", "content", "221100", "not-a-mod"));
        var mods = Workshop.Find(new[] { t.Sub("lib1"), t.Sub("lib2"), t.Sub("missing") });
        Assert.Equal(new[] { "Community Framework", "Community Online Tools" }, mods.Select(m => m.Name));
        Assert.Equal("@Community-Framework", mods[0].FolderName);
        Assert.Equal(1, mods[1].Keys);
        Assert.Equal("@Mod", Workshop.FolderName("!!!"));
        Assert.False(Workshop.ValidFolderName("@Has space"));
        Assert.False(Workshop.ValidFolderName("@..\\evil") && Workshop.ValidFolderName("..\\evil"));
    }

    [Fact]
    public void InstallsModsOnTheServer()
    {
        using var t = new TempDir();
        var lib = t.Sub("lib");
        MakeMod(lib, "111", "name = \"CF\";", "CF.bikey");
        var server = t.Sub("server");
        Directory.CreateDirectory(System.IO.Path.Combine(server, "@Mine"));
        Directory.CreateDirectory(System.IO.Path.Combine(server, "@Kept"));
        MakeMod(lib, "222", "name = \"Kept\";");

        var log = Workshop.InstallOnServer(new[] { lib }, server, new (string, string?)[] { ("@CF", "111"), ("@Mine", null), ("@Kept", "222"), ("@Gone", "333"), ("@Other", null) });
        Assert.True(File.Exists(System.IO.Path.Combine(server, "@CF", "addons", "x.pbo")));
        Assert.True(File.Exists(System.IO.Path.Combine(server, "keys", "CF.bikey")));
        Assert.Contains(log, l => l.StartsWith("@CF: linked") || l.StartsWith("@CF: copied"));
        Assert.Contains("@Mine: already in the server folder.", log);
        Assert.Contains(log, l => l.StartsWith("@Kept: your own copy"));
        Assert.False(File.Exists(System.IO.Path.Combine(server, "@Kept", "meta.cpp")));
        Assert.Contains(log, l => l.StartsWith("@Gone: not downloaded yet"));
        Assert.Contains(log, l => l.StartsWith("@Other: not found"));

        // running again replaces the link instead of failing
        var again = Workshop.InstallOnServer(new[] { lib }, server, new (string, string?)[] { ("@CF", "111") });
        Assert.Contains(again, l => l.StartsWith("@CF: linked") || l.StartsWith("@CF: copied"));
        Assert.Throws<InvalidDataException>(() => Workshop.InstallOnServer(new[] { lib }, server, new (string, string?)[] { ("..\\x", "111") }));
    }

    [Fact]
    public void ReadsAndChangesGlobals()
    {
        var xml = "<variables>\r\n\t<var name=\"ZombieMaxCount\" type=\"0\" value=\"1000\"/>\r\n\t<var name=\"LootDamageMax\" type=\"1\" value=\"0.82\"/>\r\n\t<var name=\"TimeLogin\" type=\"0\" value=\"15\"/>\r\n</variables>\r\n";
        var read = ConfigPatcher.ReadGlobals(xml);
        Assert.Equal("1000", read["zombiemaxcount"]);
        Assert.Equal("0.82", read["LootDamageMax"]);
        var values = new Dictionary<string, string> { ["ZombieMaxCount"] = "600.4", ["LootDamageMax"] = "0.5", ["NotThere"] = "1" };
        var updated = ConfigPatcher.SetGlobals(xml, values, out var missing);
        Assert.Contains("<var name=\"ZombieMaxCount\" type=\"0\" value=\"600\"/>", updated);
        Assert.Contains("<var name=\"LootDamageMax\" type=\"1\" value=\"0.5\"/>", updated);
        Assert.Contains("<var name=\"TimeLogin\" type=\"0\" value=\"15\"/>\r\n", updated);
        Assert.Equal(new[] { "NotThere" }, missing);
        Assert.True(ConfigPatcher.IsSafeGlobal("TimeLogin", "30"));
        Assert.False(ConfigPatcher.IsSafeGlobal("TimeLogin", "30\"/><x"));
        Assert.False(ConfigPatcher.IsSafeGlobal("Bad name", "1"));
    }

    [Fact]
    public void BuildsModdedCommandLines()
    {
        Assert.Equal("-config=serverDZ.cfg -port=2402 -profiles=profiles -cpuCount=4 -dologs -adminlog -netlog -freezecheck \"-mod=@CF;@Pack\" \"-servermod=@Tools\"",
            Launcher.ServerArgs(new[] { "@CF", "@Pack" }, new[] { "@Tools" }, 2402, 4));
        Assert.DoesNotContain("-servermod", Launcher.ServerArgs(new[] { "@CF" }, Array.Empty<string>()));
        Assert.Equal("\"-mod=C:\\w\\111;@Pack\" -connect=127.0.0.1 -port=2302", Launcher.GameArgs(new[] { "C:\\w\\111", "@Pack" }));
    }

    [Fact]
    public void SetsTheMapAndWritesServerFiles()
    {
        using var t = new TempDir();
        Directory.CreateDirectory(t.Sub("mpmissions", "dayzOffline.enoch"));
        File.WriteAllText(t.Sub("serverDZ.cfg"), "class Missions\n{\n    class DayZ\n    {\n        template=\"dayzOffline.chernarusplus\";\n    };\n};\n");
        Assert.StartsWith("Set the map", Launcher.SetMission(t.Path, "dayzOffline.enoch"));
        Assert.Contains("template = \"dayzOffline.enoch\";", File.ReadAllText(t.Sub("serverDZ.cfg")));
        Assert.StartsWith("The map wasn't changed", Launcher.SetMission(t.Path, "dayzOffline.sakhal"));
        Assert.Throws<InvalidDataException>(() => Launcher.SetMission(t.Path, "..\\x y"));

        Assert.StartsWith("Wrote", ModFiles.WriteServerFile(t.Path, "start_server.bat", "a"));
        Assert.EndsWith("up to date.", ModFiles.WriteServerFile(t.Path, "start_server.bat", "a"));
        Assert.StartsWith("Updated", ModFiles.WriteServerFile(t.Path, "start_server.bat", "b"));
        Assert.Single(Directory.GetFiles(t.Path, "start_server.bat.bak-*"));
        Assert.Throws<InvalidDataException>(() => ModFiles.WriteServerFile(t.Path, "../x.bat", "c"));
    }
}

public class GameChangesTests
{
    [Fact]
    public void ReadsTheServersSaveFileAndAnswersIt()
    {
        using var t = new TempDir();
        Assert.Null(GameChanges.Read(t.Path, "MyMod"));
        var folder = t.Sub("profiles", "MyMod_Test");
        Directory.CreateDirectory(folder);
        Assert.Equal(System.IO.Path.Combine(folder, "changes.json"), GameChanges.ChangesPath(t.Path, "MyMod"));

        // half-written or broken files are ignored until they're whole
        File.WriteAllText(System.IO.Path.Combine(folder, "changes.json"), "{\"mod\": \"MyMod\", \"seq\"");
        Assert.Null(GameChanges.Read(t.Path, "MyMod"));
        File.WriteAllText(System.IO.Path.Combine(folder, "changes.json"), "{\"mod\": \"MyMod\", \"seq\": 4, \"objects\": []}");
        Assert.Contains("\"seq\": 4", GameChanges.Read(t.Path, "MyMod"));

        GameChanges.WriteImported(t.Path, "MyMod", "{\"session\": \"s\", \"seq\": 4, \"ids\": [], \"rows\": []}");
        Assert.True(File.Exists(GameChanges.ImportedPath(t.Path, "MyMod")));
        Assert.False(File.Exists(GameChanges.ImportedPath(t.Path, "MyMod") + ".tmp"));
        Assert.Throws<InvalidDataException>(() => GameChanges.WriteImported(t.Path, "MyMod", "{\"session\": \"s\"}"));

        var log = GameChanges.Clear(t.Path, "MyMod");
        Assert.Equal(2, log.Count);
        Assert.False(File.Exists(GameChanges.ChangesPath(t.Path, "MyMod")));
        Assert.Empty(GameChanges.Clear(t.Path, "MyMod"));
    }

    [Fact]
    public void RefusesModNamesThatLeaveTheFolder()
    {
        using var t = new TempDir();
        Assert.Throws<ArgumentException>(() => GameChanges.ChangesPath(t.Path, "..\\x"));
        Assert.Throws<ArgumentException>(() => GameChanges.Read(t.Path, "a/b"));
    }
}
