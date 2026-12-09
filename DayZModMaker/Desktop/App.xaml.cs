using System.IO;
using System.Windows;
using System.Windows.Threading;

namespace DayZModMaker.Desktop;

public partial class App : Application
{
    /// <summary>%LocalAppData%\DayZModMaker: unpacked UI and the WebView2 profile.</summary>
    public static string LocalDir { get; } =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DayZModMaker");

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        DispatcherUnhandledException += OnUnhandled;

        // DayZModMaker.exe "C:\path\MyMod.dzmod" opens that project (used when a .dzmod file is double-clicked).
        string? file = e.Args.FirstOrDefault(a => File.Exists(a));
        var win = new MainWindow(file);
        MainWindow = win;
        win.Show();
    }

    private static void OnUnhandled(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        MessageBox.Show("Something went wrong:\n\n" + e.Exception.Message +
                        "\n\nYour work is autosaved. If this keeps happening, restart DayZ Mod Maker.",
            "DayZ Mod Maker", MessageBoxButton.OK, MessageBoxImage.Warning);
        e.Handled = true;
    }
}
