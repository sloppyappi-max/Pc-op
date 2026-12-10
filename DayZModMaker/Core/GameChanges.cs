using System.Text.Json;

namespace DayZModMaker.Core;

/// <summary>
/// What was built and edited with the in-game Test menu. The server saves it to
/// profiles\&lt;mod&gt;_Test\changes.json in the server folder; the app adds it to the project, then
/// either deletes the file (server stopped) or writes imported.json so the running server
/// knows those changes are part of the mod now (see testbuild.js).
/// </summary>
public static class GameChanges
{
    public const string ChangesFile = "changes.json";
    public const string ImportedFile = "imported.json";

    public static string Folder(string serverDir, string mod)
    {
        if (!ModFiles.ValidModName(mod)) throw new ArgumentException("The mod name can only use letters, numbers and _.");
        return Path.Combine(serverDir, "profiles", Launcher.TestMod(mod));
    }

    public static string ChangesPath(string serverDir, string mod) => Path.Combine(Folder(serverDir, mod), ChangesFile);

    public static string ImportedPath(string serverDir, string mod) => Path.Combine(Folder(serverDir, mod), ImportedFile);

    /// <summary>The save file's text, or null when there's none (or it isn't JSON yet, e.g. mid-write).</summary>
    public static string? Read(string serverDir, string mod)
    {
        var path = ChangesPath(serverDir, mod);
        if (!File.Exists(path)) return null;
        string text;
        try
        {
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var reader = new StreamReader(stream);
            text = reader.ReadToEnd();
        }
        catch (IOException)
        {
            return null;
        }
        try
        {
            using var doc = JsonDocument.Parse(text);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return null;
        }
        catch (JsonException)
        {
            return null;
        }
        return text;
    }

    /// <summary>Tells the running server which changes are in the mod now. Returns a message.</summary>
    public static string WriteImported(string serverDir, string mod, string json)
    {
        using (var doc = JsonDocument.Parse(json))
        {
            if (doc.RootElement.ValueKind != JsonValueKind.Object || !doc.RootElement.TryGetProperty("seq", out _))
                throw new InvalidDataException("imported.json needs a seq.");
        }
        var folder = Folder(serverDir, mod);
        Directory.CreateDirectory(folder);
        var path = ImportedPath(serverDir, mod);
        var temp = path + ".tmp";
        File.WriteAllText(temp, json);
        File.Move(temp, path, true);
        return "Told the running server those changes are in your mod now.";
    }

    /// <summary>Deletes the save file and any answer to it (the server is stopped, so nothing is waiting). Returns messages.</summary>
    public static List<string> Clear(string serverDir, string mod)
    {
        var log = new List<string>();
        foreach (var path in new[] { ChangesPath(serverDir, mod), ImportedPath(serverDir, mod) })
        {
            if (!File.Exists(path)) continue;
            File.Delete(path);
            log.Add($"Removed {Path.GetFileName(path)} from the server's profiles\\{Launcher.TestMod(mod)} folder.");
        }
        return log;
    }
}
