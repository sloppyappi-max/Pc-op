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
        });
        var server = t.Sub("server");
        var mission = System.IO.Path.Combine(server, "mpmissions", "dayzOffline.chernarusplus");
        Directory.CreateDirectory(mission);
        File.WriteAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml"), "<economycore>\n</economycore>\n");

        var log = ModFiles.InstallToServer(build, "MyMod", server, "dayzOffline.chernarusplus");
        Assert.True(File.Exists(System.IO.Path.Combine(server, "@MyMod", "addons", "MyMod.pbo")));
        Assert.True(File.Exists(System.IO.Path.Combine(server, "keys", "MyMod.bikey")));
        Assert.True(File.Exists(System.IO.Path.Combine(mission, "mymod_ce", "types.xml")));
        Assert.Contains("mymod_ce", File.ReadAllText(System.IO.Path.Combine(mission, "cfgeconomycore.xml")));
        Assert.Single(Directory.GetFiles(mission, "cfgeconomycore.xml.bak-*"));
        Assert.Contains(log, l => l.Contains("Registered"));

        // installing again doesn't add a second entry or backup
        ModFiles.InstallToServer(build, "MyMod", server, "dayzOffline.chernarusplus");
        Assert.Single(Directory.GetFiles(mission, "cfgeconomycore.xml.bak-*"));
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
