using System.Text.RegularExpressions;

namespace DayZModMaker.Core;

/// <summary>Small, careful edits to the server's own files. Callers make a backup first.</summary>
public static class ConfigPatcher
{
    /// <summary>
    /// Adds &lt;ce folder="..."&gt;&lt;file name="types.xml" type="types"/&gt;&lt;/ce&gt; to cfgeconomycore.xml,
    /// just before &lt;/economycore&gt;. Does nothing if that folder is already registered.
    /// </summary>
    public static (string Text, bool Changed) AddCeFolder(string xml, string folder, string file = "types.xml")
    {
        if (Regex.IsMatch(xml, $"<ce\\s+folder\\s*=\\s*\"{Regex.Escape(folder)}\"", RegexOptions.IgnoreCase))
            return (xml, false);
        var close = xml.LastIndexOf("</economycore>", StringComparison.OrdinalIgnoreCase);
        if (close < 0) throw new InvalidDataException("cfgeconomycore.xml has no </economycore> tag.");
        var nl = xml.Contains("\r\n") ? "\r\n" : "\n";
        var block = $"\t<ce folder=\"{folder}\">{nl}\t\t<file name=\"{file}\" type=\"types\" />{nl}\t</ce>{nl}";
        // keep the closing tag on its own line
        var lineStart = xml.LastIndexOf('\n', Math.Max(0, close - 1)) + 1;
        bool onlyWhitespaceBefore = xml.Substring(lineStart, close - lineStart).Trim().Length == 0;
        var insertAt = onlyWhitespaceBefore ? lineStart : close;
        var prefix = onlyWhitespaceBefore ? "" : nl;
        return (xml.Insert(insertAt, prefix + block), true);
    }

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

    /// <summary>Copies a file to name.bak-yyyyMMdd-HHmmss next to it and returns the backup path.</summary>
    public static string Backup(string file)
    {
        var bak = $"{file}.bak-{DateTime.Now:yyyyMMdd-HHmmss}";
        File.Copy(file, bak, overwrite: true);
        return bak;
    }
}
