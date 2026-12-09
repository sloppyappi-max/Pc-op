using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using DayZModMaker.Core;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace DayZModMaker.Desktop;

/// <summary>
/// Handles requests from the editor UI: { id, cmd, args } in, { id, ok, result | error } out.
/// Everything that touches the PC (dialogs, files, Steam folders, DayZ Tools, starting DayZ) lives here.
/// </summary>
internal sealed class Bridge
{
    private readonly MainWindow _win;
    private readonly CoreWebView2 _web;
    private readonly AppSettings _settings = AppSettings.Load();
    private string? _startupFile;

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private const string ProjectFilter = "DayZ Mod Maker project (*.dzmod.json)|*.dzmod.json|JSON files (*.json)|*.json";

    public Bridge(MainWindow win, CoreWebView2 web, string? startupFile)
    {
        _win = win;
        _web = web;
        _startupFile = startupFile;
        if (SteamLocator.Detect(_settings, SteamPath())) TrySaveSettings();
    }

    public void SendEvent(string name) => _web.PostWebMessageAsJson(JsonSerializer.Serialize(new { @event = name }, Json));

    public async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        int id = 0;
        object? result = null;
        string? error = null;
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            id = root.GetProperty("id").GetInt32();
            var cmd = root.GetProperty("cmd").GetString() ?? "";
            var args = root.TryGetProperty("args", out var a) ? a.Clone() : default;
            result = await Handle(cmd, args);
        }
        catch (Exception ex)
        {
            error = ex.Message;
        }
        _web.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, ok = error == null, result, error }, Json));
    }

    // ------------------------------------------------------------------ commands
    private async Task<object?> Handle(string cmd, JsonElement a)
    {
        switch (cmd)
        {
            case "app.startup":
            {
                object? open = null;
                if (_startupFile != null)
                {
                    open = ReadProject(_startupFile);
                    _startupFile = null;
                }
                return new { version = typeof(Bridge).Assembly.GetName().Version?.ToString(3), paths = PathsInfo(), open };
            }
            case "app.state":
                _win.SetDocState(Str(a, "title") ?? "Untitled", a.TryGetProperty("dirty", out var d) && d.GetBoolean());
                return null;
            case "app.close":
                _win.CloseWithoutAsking();
                return null;
            case "ui.ask":
                return MessageBox.Show(_win, Str(a, "text") ?? "", "DayZ Mod Maker", MessageBoxButton.YesNo, MessageBoxImage.Question)
                       == MessageBoxResult.Yes;

            // ---- projects
            case "project.open":
            {
                var path = Str(a, "path");
                if (path == null)
                {
                    var dlg = new OpenFileDialog { Filter = ProjectFilter, Title = "Open a DayZ Mod Maker project", InitialDirectory = ProjectsDir() };
                    if (dlg.ShowDialog(_win) != true) return null;
                    path = dlg.FileName;
                }
                if (!File.Exists(path)) throw new FileNotFoundException("That project file no longer exists.", path);
                return ReadProject(path);
            }
            case "project.save":
            {
                var path = Str(a, "path");
                var text = Str(a, "text") ?? throw new ArgumentException("Nothing to save.");
                if (path == null)
                {
                    var dlg = new SaveFileDialog
                    {
                        Filter = ProjectFilter, Title = "Save project", InitialDirectory = ProjectsDir(),
                        FileName = (Str(a, "name") ?? "MyMod") + ".dzmod.json", AddExtension = true,
                    };
                    if (dlg.ShowDialog(_win) != true) return null;
                    path = dlg.FileName;
                }
                await Task.Run(() =>
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    var tmp = path + ".saving";
                    File.WriteAllText(tmp, text, new UTF8Encoding(false));
                    File.Move(tmp, path, overwrite: true);
                });
                _settings.AddRecent(path);
                TrySaveSettings();
                return new { path, name = Path.GetFileName(path) };
            }
            case "project.recent":
                return _settings.Recent.Select(p => new
                {
                    path = p, name = Path.GetFileName(p), folder = Path.GetDirectoryName(p), exists = File.Exists(p),
                    modified = File.Exists(p) ? File.GetLastWriteTime(p).ToString("d MMM yyyy, HH:mm") : null,
                }).ToList();
            case "project.forget":
                _settings.Recent.RemoveAll(p => string.Equals(p, Str(a, "path"), StringComparison.OrdinalIgnoreCase));
                TrySaveSettings();
                return null;

            // ---- building
            case "build.write":
            {
                var mod = Str(a, "mod") ?? "";
                var files = a.GetProperty("files").EnumerateArray().Select(f =>
                    (Path: f.GetProperty("path").GetString()!,
                     Data: f.TryGetProperty("b64", out var b) ? Convert.FromBase64String(b.GetString()!) : Encoding.UTF8.GetBytes(f.GetProperty("text").GetString() ?? ""))).ToList();
                var outRoot = _settings.EffectiveOutputDir;
                var dir = await Task.Run(() => ModFiles.WriteBuild(outRoot, mod, files));
                return new { dir, files = files.Count, built = DateTime.Now.ToString("HH:mm:ss") };
            }
            case "build.chooseOutput":
            {
                var dlg = new OpenFolderDialog { Title = "Where should built mods go?", InitialDirectory = _settings.EffectiveOutputDir };
                if (dlg.ShowDialog(_win) != true) return null;
                _settings.OutputDir = dlg.FolderName;
                TrySaveSettings();
                return PathsInfo();
            }
            case "build.exportZip":
            {
                var dlg = new SaveFileDialog { Filter = "Zip file (*.zip)|*.zip", FileName = Str(a, "name") ?? "mod.zip", Title = "Export mod as .zip" };
                if (dlg.ShowDialog(_win) != true) return null;
                var bytes = Convert.FromBase64String(Str(a, "b64")!);
                await File.WriteAllBytesAsync(dlg.FileName, bytes);
                return new { path = dlg.FileName };
            }

            // ---- folders and tools
            case "paths.get":
                return PathsInfo();
            case "paths.detect":
                if (!SteamLocator.IsGameDir(_settings.DayZDir)) _settings.DayZDir = null;
                if (!SteamLocator.IsServerDir(_settings.ServerDir)) _settings.ServerDir = null;
                if (!SteamLocator.IsToolsDir(_settings.ToolsDir)) _settings.ToolsDir = null;
                SteamLocator.Detect(_settings, SteamPath());
                TrySaveSettings();
                return PathsInfo();
            case "paths.choose":
            {
                var which = Str(a, "which");
                var (title, check, error) = which switch
                {
                    "dayz" => ("Pick your DayZ game folder (with DayZ_x64.exe)", (Func<string, bool>)SteamLocator.IsGameDir, "DayZ_x64.exe isn't in that folder."),
                    "server" => ("Pick your DayZ Server folder (with DayZServer_x64.exe)", SteamLocator.IsServerDir, "DayZServer_x64.exe isn't in that folder."),
                    "tools" => ("Pick your DayZ Tools folder (with a Bin folder)", SteamLocator.IsToolsDir, "That doesn't look like DayZ Tools (no Bin folder)."),
                    _ => throw new ArgumentException("Unknown folder."),
                };
                var dlg = new OpenFolderDialog { Title = title };
                if (dlg.ShowDialog(_win) != true) return null;
                if (!check(dlg.FolderName)) throw new InvalidOperationException(error);
                if (which == "dayz") _settings.DayZDir = dlg.FolderName;
                else if (which == "server") { _settings.ServerDir = dlg.FolderName; _settings.Mission = null; SteamLocator.Detect(_settings, null); }
                else _settings.ToolsDir = dlg.FolderName;
                TrySaveSettings();
                return PathsInfo();
            }
            case "paths.setMission":
                _settings.Mission = Str(a, "mission");
                TrySaveSettings();
                return PathsInfo();
            case "shell.open":
            {
                var p = Str(a, "path");
                if (p == null || !(Directory.Exists(p) || File.Exists(p))) throw new FileNotFoundException("That folder doesn't exist yet. Build the mod first.");
                Process.Start(new ProcessStartInfo("explorer.exe", File.Exists(p) ? $"/select,\"{p}\"" : $"\"{p}\"") { UseShellExecute = true });
                return null;
            }
            case "shell.url":
            {
                var u = Str(a, "url") ?? "";
                if (u.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || u.StartsWith("steam://", StringComparison.OrdinalIgnoreCase))
                    Process.Start(new ProcessStartInfo(u) { UseShellExecute = true });
                return null;
            }

            case "tools.sign":
            {
                var mod = ModArg(a);
                var tools = new DayZTools(RequireTools());
                var keys = Path.Combine(AppSettings.DefaultFolder, "keys");
                var buildDir = BuildDir(mod);
                return await Task.Run(() => tools.Sign(buildDir, mod, keys));
            }
            case "tools.convert":
            {
                var tools = new DayZTools(RequireTools());
                var dlg = new OpenFileDialog
                {
                    Title = "Pick images to convert to .paa", Multiselect = true,
                    Filter = "Images (*.png;*.tga;*.jpg;*.jpeg;*.bmp)|*.png;*.tga;*.jpg;*.jpeg;*.bmp",
                };
                if (dlg.ShowDialog(_win) != true) return null;
                var work = Path.Combine(Path.GetTempPath(), "DayZModMaker-paa-" + Guid.NewGuid().ToString("N"));
                try
                {
                    var names = dlg.FileNames;
                    return await Task.Run(() => names.Select(f => new
                    {
                        name = Path.GetFileNameWithoutExtension(f) + ".paa",
                        b64 = Convert.ToBase64String(tools.ConvertToPaa(f, work)),
                    }).ToList());
                }
                finally
                {
                    try { Directory.Delete(work, true); } catch (IOException) { }
                }
            }

            // ---- testing on this PC
            case "install.server":
            {
                var mod = ModArg(a);
                var server = RequireServer();
                var buildDir = BuildDir(mod);
                var mission = _settings.Mission;
                return await Task.Run(() => ModFiles.InstallToServer(buildDir, mod, server, mission));
            }
            case "install.game":
            {
                var mod = ModArg(a);
                var game = _settings.DayZDir;
                if (!SteamLocator.IsGameDir(game)) throw new InvalidOperationException("Set your DayZ game folder first.");
                var buildDir = BuildDir(mod);
                var dest = await Task.Run(() => ModFiles.InstallModFolder(buildDir, mod, game!));
                return new[] { $"Copied @{mod} to {dest}" };
            }
            case "test.prepare":
                return Launcher.PrepareTestServer(RequireServer());
            case "launch.server":
            {
                var mod = ModArg(a);
                var server = RequireServer();
                if (!Directory.Exists(Path.Combine(server, "@" + mod))) throw new InvalidOperationException("Install the mod on the server first.");
                Process.Start(new ProcessStartInfo(Path.Combine(server, "DayZServer_x64.exe"), Launcher.ServerArgs(mod, Bool(a, "client")))
                {
                    WorkingDirectory = server, UseShellExecute = true,
                });
                return new[] { "Started DayZ Server. It takes a minute or two to load; its window shows when it's ready." };
            }
            case "launch.game":
            {
                var mod = ModArg(a);
                var client = Bool(a, "client");
                var game = _settings.DayZDir;
                if (!SteamLocator.IsGameDir(game)) throw new InvalidOperationException("Set your DayZ game folder first.");
                if (client && !Directory.Exists(Path.Combine(game!, "@" + mod))) throw new InvalidOperationException("Copy the mod to your DayZ game folder first.");
                Process.Start(new ProcessStartInfo(Path.Combine(game!, "DayZ_x64.exe"), Launcher.GameArgs(mod, client))
                {
                    WorkingDirectory = game, UseShellExecute = true,
                });
                return new[] { "Started DayZ. Steam must be running. It joins your local server on port 2302." };
            }
            case "logs.read":
            {
                var mod = Str(a, "mod");
                var server = _settings.ServerDir;
                return await Task.Run(() => new
                {
                    client = ReadLog(Logs.ClientLogDir, mod),
                    server = SteamLocator.IsServerDir(server) ? ReadLog(Logs.ServerProfileDir(server!), mod) : null,
                });
            }
            default:
                throw new ArgumentException($"Unknown command: {cmd}");
        }
    }

    // ------------------------------------------------------------------ helpers
    private static string? Str(JsonElement a, string name) =>
        a.ValueKind == JsonValueKind.Object && a.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static bool Bool(JsonElement a, string name) =>
        a.ValueKind == JsonValueKind.Object && a.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;

    private static string ModArg(JsonElement a)
    {
        var mod = Str(a, "mod") ?? "";
        if (!ModFiles.ValidModName(mod)) throw new ArgumentException("The mod name can only use letters, numbers and _.");
        return mod;
    }

    private string BuildDir(string mod)
    {
        var dir = Path.Combine(_settings.EffectiveOutputDir, mod);
        if (!Directory.Exists(Path.Combine(dir, "@" + mod))) throw new InvalidOperationException("Build the mod first.");
        return dir;
    }

    private string RequireServer() => SteamLocator.IsServerDir(_settings.ServerDir)
        ? _settings.ServerDir!
        : throw new InvalidOperationException("Set your DayZ Server folder first (install \"DayZ Server\" from Steam → Library → Tools).");

    private string RequireTools() => SteamLocator.IsToolsDir(_settings.ToolsDir)
        ? _settings.ToolsDir!
        : throw new InvalidOperationException("This needs DayZ Tools (free on Steam → Library → Tools). Install it, then set its folder on the Test in DayZ page.");

    private string ProjectsDir()
    {
        var dir = Path.Combine(_settings.EffectiveOutputDir, "Projects");
        Directory.CreateDirectory(dir);
        return dir;
    }

    private object ReadProject(string path)
    {
        var text = File.ReadAllText(path);
        _settings.AddRecent(path);
        TrySaveSettings();
        return new { path, name = Path.GetFileName(path), text };
    }

    private static object? ReadLog(string dir, string? mod)
    {
        var f = Logs.Newest(dir);
        if (f == null) return null;
        var text = Logs.Tail(f.FullName);
        return new
        {
            file = f.FullName,
            modified = f.LastWriteTime.ToString("d MMM, HH:mm:ss"),
            problems = Logs.Problems(text, mod),
            tail = text.Length > 30_000 ? text[^30_000..] : text,
        };
    }

    private object PathsInfo()
    {
        var s = _settings;
        var missions = SteamLocator.IsServerDir(s.ServerDir) ? SteamLocator.Missions(s.ServerDir!) : new List<string>();
        return new
        {
            dayz = new { path = s.DayZDir, ok = SteamLocator.IsGameDir(s.DayZDir) },
            server = new { path = s.ServerDir, ok = SteamLocator.IsServerDir(s.ServerDir) },
            tools = new { path = s.ToolsDir, ok = SteamLocator.IsToolsDir(s.ToolsDir) },
            output = s.EffectiveOutputDir,
            mission = s.Mission,
            missions,
            keys = Path.Combine(AppSettings.DefaultFolder, "keys"),
        };
    }

    private static string? SteamPath()
    {
        var p = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string
                ?? Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath", null) as string;
        return p?.Replace('/', '\\');
    }

    private void TrySaveSettings()
    {
        try { _settings.Save(); } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }
}
