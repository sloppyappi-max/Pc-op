using System.Text;

namespace DayZModMaker.Core;

/// <summary>Finds and reads DayZ's newest log files, and picks out the lines that point at problems.</summary>
public static class Logs
{
    public static string ClientLogDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DayZ");

    public static string ServerProfileDir(string serverDir) => Path.Combine(serverDir, "profiles");

    /// <summary>The newest script log, falling back to the newest .RPT crash/report log.</summary>
    public static FileInfo? Newest(string dir)
    {
        if (!Directory.Exists(dir)) return null;
        var d = new DirectoryInfo(dir);
        var script = d.GetFiles("script*.log").OrderByDescending(f => f.LastWriteTimeUtc).FirstOrDefault();
        var rpt = d.GetFiles("*.RPT").OrderByDescending(f => f.LastWriteTimeUtc).FirstOrDefault();
        return script ?? rpt;
    }

    /// <summary>The last maxBytes of a file that DayZ may still be writing to.</summary>
    public static string Tail(string file, int maxBytes = 200_000)
    {
        using var fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        var start = Math.Max(0, fs.Length - maxBytes);
        fs.Seek(start, SeekOrigin.Begin);
        using var sr = new StreamReader(fs, Encoding.UTF8);
        var text = sr.ReadToEnd();
        if (start > 0)
        {
            var nl = text.IndexOf('\n');
            if (nl >= 0) text = text[(nl + 1)..];
        }
        return text;
    }

    private static readonly string[] Markers =
    {
        "SCRIPT    (E)", "SCRIPT (E)", "Can't compile", "NULL pointer", "Error", "error:", "Undefined", "Unknown",
        "missing", "Cannot open", "No entry", "Updating base class", "requires addon",
    };

    /// <summary>Lines that look like errors, plus any line naming the mod. At most maxLines, newest last.</summary>
    public static List<string> Problems(string text, string? mod, int maxLines = 200)
    {
        var lines = text.Replace("\r", "").Split('\n');
        var hits = new List<string>();
        int taken = -1;
        for (int i = 0; i < lines.Length; i++)
        {
            if (i <= taken) continue;
            var l = lines[i];
            bool hit = Markers.Any(m => l.Contains(m, StringComparison.OrdinalIgnoreCase)) ||
                       (!string.IsNullOrEmpty(mod) && l.Contains(mod, StringComparison.OrdinalIgnoreCase));
            if (!hit) continue;
            hits.Add(l.TrimEnd());
            // script errors put the file and line on the following lines
            for (int k = 1; k <= 3 && i + k < lines.Length && lines[i + k].StartsWith(' '); k++)
            {
                hits.Add(lines[i + k].TrimEnd());
                taken = i + k;
            }
        }
        return hits.Count > maxLines ? hits.GetRange(hits.Count - maxLines, maxLines) : hits;
    }
}
