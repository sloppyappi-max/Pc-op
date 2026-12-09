using System.IO;
using System.Reflection;

namespace DayZModMaker.Desktop;

/// <summary>Unpacks the editor UI that is embedded in the .exe, once per build of the app.</summary>
internal static class UiFiles
{
    public static string Extract(string root)
    {
        var asm = Assembly.GetExecutingAssembly();
        var build = asm.ManifestModule.ModuleVersionId.ToString("N");
        var target = Path.Combine(root, build);
        var marker = Path.Combine(target, ".complete");
        if (!File.Exists(marker))
        {
            if (Directory.Exists(target)) Directory.Delete(target, true);
            foreach (var name in asm.GetManifestResourceNames())
            {
                var rel = name.Replace('\\', '/');
                if (!rel.StartsWith("ui/", StringComparison.Ordinal)) continue;
                var dest = Path.GetFullPath(Path.Combine(target, rel[3..]));
                if (!dest.StartsWith(Path.GetFullPath(target), StringComparison.OrdinalIgnoreCase)) continue;
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                using var src = asm.GetManifestResourceStream(name)!;
                using var fs = File.Create(dest);
                src.CopyTo(fs);
            }
            File.WriteAllText(marker, DateTime.Now.ToString("O"));
        }
        // remove UI folders left by older versions of the app
        foreach (var old in Directory.GetDirectories(root))
        {
            if (string.Equals(old, target, StringComparison.OrdinalIgnoreCase)) continue;
            try { Directory.Delete(old, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        return target;
    }
}
