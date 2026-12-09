using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace DayZModMaker.Desktop;

public partial class MainWindow : Window
{
    private const string Host = "app.dayzmodmaker";
    private readonly string? _startupFile;
    private Bridge? _bridge;
    private bool _dirty;
    private bool _allowClose;
    private string _docTitle = "Untitled";

    public MainWindow(string? startupFile)
    {
        _startupFile = startupFile;
        InitializeComponent();
        Loaded += async (_, _) => await InitWebAsync();
        Closing += OnClosing;
    }

    private async Task InitWebAsync()
    {
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(
                userDataFolder: Path.Combine(App.LocalDir, "WebView2"));
            await Web.EnsureCoreWebView2Async(env);
            var core = Web.CoreWebView2;
            core.Settings.AreDevToolsEnabled = Debugger.IsAttached;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false; // no F5 reload, Ctrl+P print, zoom keys…
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;

            var ui = UiFiles.Extract(Path.Combine(App.LocalDir, "ui"));
            core.SetVirtualHostNameToFolderMapping(Host, ui, CoreWebView2HostResourceAccessKind.Deny);

            // Links to other sites open in the normal browser, never inside the app.
            core.NewWindowRequested += (_, a) => { a.Handled = true; OpenExternal(a.Uri); };
            core.NavigationStarting += (_, a) =>
            {
                if (!a.Uri.StartsWith($"https://{Host}/", StringComparison.OrdinalIgnoreCase))
                {
                    a.Cancel = true;
                    OpenExternal(a.Uri);
                }
            };
            core.NavigationCompleted += (_, _) => Status.Visibility = Visibility.Collapsed;

            _bridge = new Bridge(this, core, _startupFile);
            core.WebMessageReceived += _bridge.OnMessage;
            Web.Source = new Uri($"https://{Host}/index.html");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Status.Text = "DayZ Mod Maker needs the Microsoft Edge WebView2 Runtime, which is missing on this PC.\n\n" +
                          "It comes with Windows 10 and 11. Install it from Microsoft (search \"WebView2 Runtime\"), " +
                          "then open DayZ Mod Maker again.";
        }
    }

    private static void OpenExternal(string uri)
    {
        if (uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
    }

    /// <summary>Called by the editor whenever the project's name or saved state changes.</summary>
    public void SetDocState(string title, bool dirty)
    {
        _docTitle = string.IsNullOrWhiteSpace(title) ? "Untitled" : title;
        _dirty = dirty;
        Title = $"{(dirty ? "● " : "")}{_docTitle} – DayZ Mod Maker";
    }

    public void CloseWithoutAsking()
    {
        _allowClose = true;
        Dispatcher.BeginInvoke(Close);
    }

    private void OnClosing(object? sender, CancelEventArgs e)
    {
        if (_allowClose || !_dirty || _bridge == null) return;
        var r = MessageBox.Show(this, $"Save changes to {_docTitle} before closing?", "DayZ Mod Maker",
            MessageBoxButton.YesNoCancel, MessageBoxImage.Question);
        if (r == MessageBoxResult.No) return;
        e.Cancel = true;
        if (r == MessageBoxResult.Yes) _bridge.SendEvent("saveAndClose"); // the editor saves, then asks to close
    }
}
