using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SnapAppWindows
{
    /// <summary>
    /// A window that shows one page of the app's own (web/), with the WebView2 that Windows has. The page can open SnapApp's
    /// own site in the person's browser, save files, and ask snapapp.im the two things it may; nothing else leaves it.
    /// </summary>
    internal abstract class PageWindow : Form
    {
        protected const string Site = "https://snapapp.im";
        protected readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.White };
        private readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
        private readonly string page;

        protected PageWindow(string page, Size size, Size least)
        {
            this.page = page;
            Text = Words.Get("appShort");
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode = AutoScaleMode.Dpi; AutoScaleDimensions = new SizeF(96, 96);
            ClientSize = size; MinimumSize = least; StartPosition = FormStartPosition.CenterScreen; BackColor = Color.White;
            Controls.Add(view);
            http.DefaultRequestHeaders.UserAgent.ParseAdd(App.Agent + "/" + Program.Version);
        }

        /// <summary>Opens the page, or says what this PC lacks and closes. Answers whether it is open.</summary>
        protected async Task<bool> Open()
        {
            try { await Start(); return true; }
            catch (Exception error)
            {
                Log.Write("start: " + error);
                MessageBox.Show(this, App.Name + " could not open its window.\n\nIt needs Microsoft Edge WebView2, which Windows 11 has and Windows 10 gets with Microsoft Edge. Install it from Microsoft and open the app again:\nhttps://go.microsoft.com/fwlink/p/?LinkId=2124703\n\n" + error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Close(); return false;
            }
        }

        private async Task Start()
        {
            // The folder files are saved in without asking is set by the tests alone (SAVE); with it, BROWSER lets the test read the page.
            bool tested = App.Setting("SAVE") != null;
            var options = new CoreWebView2EnvironmentOptions { Language = Words.Language.Replace('_', '-'), AdditionalBrowserArguments = tested ? App.Setting("BROWSER") : null };
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Log.Folder, "Browser"), options);
            await view.EnsureCoreWebView2Async(environment);
            var web = view.CoreWebView2;
            web.Settings.AreDevToolsEnabled = tested;
            web.Settings.AreBrowserAcceleratorKeysEnabled = web.Settings.IsStatusBarEnabled = web.Settings.IsZoomControlEnabled = web.Settings.IsPasswordAutosaveEnabled = web.Settings.IsGeneralAutofillEnabled = false;
            web.SetVirtualHostNameToFolderMapping(new Uri(App.Origin).Host, Path.Combine(Program.Folder, "web"), CoreWebView2HostResourceAccessKind.Deny);
            web.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith(App.Origin + "/", StringComparison.Ordinal)) { e.Cancel = true; Browse(e.Uri); } };
            web.NewWindowRequested += (s, e) => { e.Handled = true; Browse(e.Uri); };
            web.ContextMenuRequested += (s, e) => { if (!e.ContextMenuTarget.IsEditable && !e.ContextMenuTarget.HasSelection) e.Handled = true; };
            web.ProcessFailed += (s, e) => { Log.Write("page: " + e.ProcessFailedKind); if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) web.Reload(); };
            web.PermissionRequested += (s, e) => { if (e.Uri.StartsWith(App.Origin + "/", StringComparison.Ordinal) && e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads) e.State = CoreWebView2PermissionState.Allow; };
            web.DownloadStarting += Save;
            web.WebMessageReceived += async (s, e) => { try { await Message(Json.Read(e.WebMessageAsJson)); } catch (Exception error) { Log.Write("message: " + error); } };
            Opened(web);
            web.Navigate(App.Origin + "/" + page + "?lang=" + Words.Language);
        }

        /// <summary>The page's engine is there, the page not yet.</summary>
        protected virtual void Opened(CoreWebView2 web) { }
        /// <summary>What the page says that is not the same for every app.</summary>
        protected abstract Task Heard(Dictionary<string, object> message);

        protected void Tell(object message) => view.CoreWebView2.PostWebMessageAsJson(Json.Write(message));

        private async Task Message(Dictionary<string, object> message)
        {
            switch (Json.Text(message, "t"))
            {
                case "open": Browse(Json.Text(message, "url")); break;
                case "fetch": await Fetch(message); break;
                default: await Heard(message); break;
            }
        }

        /// <summary>Opens SnapApp's own pages in the person's browser, and nothing else.</summary>
        protected static void Browse(string url)
        {
            if (!url.StartsWith(Site + "/", StringComparison.Ordinal)) return;
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch (Exception e) { Log.Write("browser: " + e.GetType().Name); }
        }

        /// <summary>In front of every other window, with the keyboard.</summary>
        protected void Raise()
        {
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate(); Native.SetForegroundWindow(Handle);
            view.Focus();
        }

        // ---------- files ----------
        private static readonly Dictionary<string, string> Kinds = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { [".docx"] = "Word", [".html"] = "HTML", [".pdf"] = "PDF", [".png"] = "PNG", [".jpg"] = "JPEG" };

        /// <summary>Where a file goes, or null when the person thinks better of it.</summary>
        protected string Ask(string name, string folder = null) => Files.Ask(this, name, folder);

        /// <summary>Where a file the page made goes, or null for nowhere.</summary>
        protected virtual string Goes(string name) => Ask(name);
        /// <summary>That file is there, whole.</summary>
        protected virtual void Came(string file) { }

        private void Save(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            var wait = e.GetDeferral();
            e.Handled = true;
            BeginInvoke(new Action(() =>
            {
                try
                {
                    var file = Goes(Path.GetFileName(e.ResultFilePath)); if (file == null) { e.Cancel = true; return; }
                    e.ResultFilePath = file; var download = e.DownloadOperation;
                    download.StateChanged += (_, __) => { if (download.State == CoreWebView2DownloadState.Completed) BeginInvoke(new Action(() => Came(file))); };
                }
                finally { wait.Complete(); }
            }));
        }

        internal static class Files
        {
            public static string Ask(IWin32Window owner, string name, string folder = null)
            {
                var automatic = App.Setting("SAVE");
                if (automatic != null) return Path.Combine(automatic, name);
                var end = Path.GetExtension(name);
                using (var ask = new SaveFileDialog { FileName = name, Filter = (Kinds.TryGetValue(end, out var kind) ? kind : end) + "|*" + end, OverwritePrompt = true, InitialDirectory = folder ?? "" })
                    return ask.ShowDialog(owner) == DialogResult.OK ? ask.FileName : null;
            }
        }

        /// <summary>The page's questions to SnapApp's site, asked from here: the prices, and the licence of someone who pressed Get Pro.</summary>
        private async Task Fetch(Dictionary<string, object> message)
        {
            object id = message["id"]; var path = Json.Text(message, "path");
            try
            {
                if (path != "/api/desktop/prices" && path != "/api/desktop/license") throw new InvalidOperationException();
                var body = Json.Text(message, "body");
                using (var answer = body == null ? await http.GetAsync(Site + path) : await http.PostAsync(Site + path, new StringContent(body, Encoding.UTF8, "application/json")))
                    Tell(new { t = "fetched", id, status = (int)answer.StatusCode, body = await answer.Content.ReadAsStringAsync() });
            }
            catch (Exception e) { Log.Write("site: " + e.GetType().Name); Tell(new { t = "fetched", id, status = 0, body = "" }); }
        }
    }
}
