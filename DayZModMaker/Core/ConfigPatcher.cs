using System.Text.RegularExpressions;

namespace DayZModMaker.Core;

/// <summary>Small, careful edits to the server's own files. Callers make a backup first.</summary>
public static class ConfigPatcher
{
    /// <summary>
    /// Makes sure cfgeconomycore.xml has &lt;ce folder="..."&gt; listing each file (types.xml, cfgspawnabletypes.xml…).
    /// Adds the block just before &lt;/economycore&gt;, or adds missing &lt;file&gt; lines to an existing block.
    /// </summary>
    public static (string Text, bool Changed) EnsureCeFolder(string xml, string folder, IReadOnlyList<(string Name, string Type)> files)
    {
        var nl = xml.Contains("\r\n") ? "\r\n" : "\n";
        string FileLine((string Name, string Type) f) => $"\t\t<file name=\"{f.Name}\" type=\"{f.Type}\" />{nl}";
        var block = new Regex($"(<ce\\s+folder\\s*=\\s*\"{Regex.Escape(folder)}\"\\s*>)([\\s\\S]*?)(</ce>)", RegexOptions.IgnoreCase);
        var m = block.Match(xml);
        if (m.Success)
        {
            var missing = files.Where(f => !Regex.IsMatch(m.Groups[2].Value, $"name\\s*=\\s*\"{Regex.Escape(f.Name)}\"", RegexOptions.IgnoreCase)).ToList();
            if (missing.Count == 0) return (xml, false);
            var inner = m.Groups[2].Value;
            var closeLineStart = inner.LastIndexOf('\n') + 1;
            var insert = string.Concat(missing.Select(FileLine));
            var newInner = inner[..closeLineStart] + insert + inner[closeLineStart..];
            return (xml[..m.Groups[2].Index] + newInner + xml[(m.Groups[2].Index + m.Groups[2].Length)..], true);
        }
        var close = xml.LastIndexOf("</economycore>", StringComparison.OrdinalIgnoreCase);
        if (close < 0) throw new InvalidDataException("cfgeconomycore.xml has no </economycore> tag.");
        var text = $"\t<ce folder=\"{folder}\">{nl}" + string.Concat(files.Select(FileLine)) + $"\t</ce>{nl}";
        // keep the closing tag on its own line
        var lineStart = xml.LastIndexOf('\n', Math.Max(0, close - 1)) + 1;
        bool onlyWhitespaceBefore = xml.Substring(lineStart, close - lineStart).Trim().Length == 0;
        var insertAt = onlyWhitespaceBefore ? lineStart : close;
        return (xml.Insert(insertAt, (onlyWhitespaceBefore ? "" : nl) + text), true);
    }

    /// <summary>Registers a folder with just types.xml (kept for older callers).</summary>
    public static (string Text, bool Changed) AddCeFolder(string xml, string folder, string file = "types.xml") =>
        EnsureCeFolder(xml, folder, new[] { (file, "types") });

    /// <summary>Sets "key = value;" in serverDZ.cfg, replacing the existing line or adding one at the end.</summary>
    public static string SetCfgValue(string cfg, string key, string value)
    {
        var re = new Regex($"^(\\s*){Regex.Escape(key)}\\s*=\\s*[^;\\r\\n]*;", RegexOptions.Multiline | RegexOptions.IgnoreCase);
        if (re.IsMatch(cfg)) return re.Replace(cfg, m => $"{m.Groups[1].Value}{key} = {value};", 1);
        var nl = cfg.Contains("\r\n") ? "\r\n" : "\n";
        if (cfg.Length > 0 && !cfg.EndsWith('\n')) cfg += nl;
        return cfg + $"{key} = {value};{nl}";
    }

    public static string? GetCfgValue(string cfg, string key)
    {
        var m = Regex.Match(cfg, $"^\\s*{Regex.Escape(key)}\\s*=\\s*([^;\\r\\n]*);", RegexOptions.Multiline | RegexOptions.IgnoreCase);
        return m.Success ? m.Groups[1].Value.Trim() : null;
    }

    /// <summary>Reads the given keys from serverDZ.cfg text. Strings lose their quotes.</summary>
    public static Dictionary<string, string> ReadCfgValues(string cfg, IEnumerable<string> keys)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var k in keys)
        {
            var v = GetCfgValue(cfg, k);
            if (v == null) continue;
            if (v.Length >= 2 && v[0] == '"' && v[^1] == '"') v = v[1..^1];
            result[k] = v;
        }
        return result;
    }

    /// <summary>Checks a key and a ready-to-write value (numbers, or text in quotes) before it goes into serverDZ.cfg.</summary>
    public static bool IsSafeCfgPair(string key, string value) =>
        Regex.IsMatch(key, "^[A-Za-z][A-Za-z0-9_]*$") &&
        !value.Contains(';') && !value.Contains('\n') && !value.Contains('\r') &&
        (Regex.IsMatch(value, "^-?[0-9]+(\\.[0-9]+)?$") || Regex.IsMatch(value, "^\"[^\"]*\"$"));

    /// <summary>The newest name.bak-* file next to a file, or null.</summary>
    public static string? LatestBackup(string file)
    {
        var dir = Path.GetDirectoryName(file)!;
        if (!Directory.Exists(dir)) return null;
        return Directory.GetFiles(dir, Path.GetFileName(file) + ".bak-*").OrderByDescending(f => f, StringComparer.Ordinal).FirstOrDefault();
    }

    /// <summary>Puts the newest backup back. Returns the backup's name, or null if there was none.</summary>
    public static string? RestoreLatestBackup(string file)
    {
        var bak = LatestBackup(file);
        if (bak == null) return null;
        File.Copy(bak, file, overwrite: true);
        File.Delete(bak);
        return Path.GetFileName(bak);
    }

    /// <summary>Copies a file to name.bak-yyyyMMdd-HHmmss next to it and returns the backup path.</summary>
    public static string Backup(string file)
    {
        var bak = $"{file}.bak-{DateTime.Now:yyyyMMdd-HHmmss}";
        File.Copy(file, bak, overwrite: true);
        return bak;
    }
}
