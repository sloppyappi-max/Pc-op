using System.Diagnostics;
using System.Text;

namespace DayZModMaker.Core;

/// <summary>Runs Bohemia's DayZ Tools (free on Steam): key creation, signing and image conversion.</summary>
public sealed class DayZTools
{
    private readonly string _root;
    public DayZTools(string toolsDir) => _root = toolsDir;

    public string DsCreateKey => Path.Combine(_root, "Bin", "DsUtils", "DSCreateKey.exe");
    public string DsSignFile => Path.Combine(_root, "Bin", "DsUtils", "DSSignFile.exe");
    public string ImageToPaa => Path.Combine(_root, "Bin", "ImageToPAA", "ImageToPAA.exe");
    public string Publisher => Path.Combine(_root, "Bin", "Publisher", "Publisher.exe");

    public static (int Exit, string Output) Run(string exe, string args, string workDir, int timeoutMs = 120_000)
    {
        if (!File.Exists(exe)) throw new FileNotFoundException($"{Path.GetFileName(exe)} was not found. Is DayZ Tools installed?", exe);
        var psi = new ProcessStartInfo(exe, args)
        {
            WorkingDirectory = workDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        using var p = Process.Start(psi)!;
        var sb = new StringBuilder();
        p.OutputDataReceived += (_, e) => { if (e.Data != null) lock (sb) sb.AppendLine(e.Data); };
        p.ErrorDataReceived += (_, e) => { if (e.Data != null) lock (sb) sb.AppendLine(e.Data); };
        p.BeginOutputReadLine();
        p.BeginErrorReadLine();
        if (!p.WaitForExit(timeoutMs))
        {
            try { p.Kill(true); } catch (InvalidOperationException) { }
            throw new TimeoutException($"{Path.GetFileName(exe)} took too long and was stopped.");
        }
        p.WaitForExit();
        return (p.ExitCode, sb.ToString().Trim());
    }

    /// <summary>
    /// Signs buildDir\@mod\addons\*.pbo. The private key lives in keysDir (outside the build, never shared);
    /// it is created on first use. The public .bikey is copied into @mod\keys.
    /// </summary>
    public List<string> Sign(string buildDir, string mod, string keysDir)
    {
        var log = new List<string>();
        Directory.CreateDirectory(keysDir);
        var priv = Path.Combine(keysDir, mod + ".biprivatekey");
        var pub = Path.Combine(keysDir, mod + ".bikey");
        if (!File.Exists(priv))
        {
            var (code, output) = Run(DsCreateKey, Quote(mod), keysDir);
            if (code != 0 || !File.Exists(priv)) throw new InvalidOperationException("Making the key failed: " + output);
            log.Add($"Made a new signing key in {keysDir}");
        }
        var addons = Path.Combine(buildDir, "@" + mod, "addons");
        var pbos = Directory.Exists(addons) ? Directory.GetFiles(addons, "*.pbo") : Array.Empty<string>();
        if (pbos.Length == 0) throw new FileNotFoundException("Build the mod first: no .pbo found.");
        foreach (var f in Directory.GetFiles(addons, "*.bisign")) File.Delete(f);
        foreach (var pbo in pbos)
        {
            var (code, output) = Run(DsSignFile, $"{Quote(priv)} {Quote(pbo)}", addons);
            if (code != 0) throw new InvalidOperationException($"Signing {Path.GetFileName(pbo)} failed: {output}");
            log.Add($"Signed {Path.GetFileName(pbo)}");
        }
        var keys = Path.Combine(buildDir, "@" + mod, "keys");
        Directory.CreateDirectory(keys);
        foreach (var txt in Directory.GetFiles(keys, "*.txt")) File.Delete(txt);
        File.Copy(pub, Path.Combine(keys, mod + ".bikey"), overwrite: true);
        log.Add($"Copied {mod}.bikey into @{mod}\\keys (servers need this file)");
        return log;
    }

    /// <summary>Converts an image (png, tga, jpg…) to .paa. Returns the .paa bytes.</summary>
    public byte[] ConvertToPaa(string imagePath, string workDir)
    {
        Directory.CreateDirectory(workDir);
        var name = Path.GetFileNameWithoutExtension(imagePath);
        var src = Path.Combine(workDir, Path.GetFileName(imagePath));
        File.Copy(imagePath, src, overwrite: true);
        var dest = Path.Combine(workDir, name + ".paa");
        if (File.Exists(dest)) File.Delete(dest);
        var (code, output) = Run(ImageToPaa, $"{Quote(src)} {Quote(dest)}", workDir);
        if (code != 0 || !File.Exists(dest))
            throw new InvalidOperationException($"Converting {Path.GetFileName(imagePath)} failed. Texture sizes must be powers of two (256, 512, 1024, 2048…). {output}");
        return File.ReadAllBytes(dest);
    }

    public static string Quote(string s) => "\"" + s.Replace("\"", "") + "\"";
}
