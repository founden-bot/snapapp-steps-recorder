using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SnapAppSteps
{
    /// <summary>
    /// The app's one window: the guide page (web/guide.html, the same page as in SnapApp's browser extension), shown by the
    /// WebView2 that Windows has. The page keeps the guides and makes the files; this window records, saves and prints for it.
    /// </summary>
    internal sealed class GuideWindow : Form
    {
        /// <summary>Set by tests/live.mjs alone: the folder files are saved in without asking. With it, SNAPAPP_STEPS_BROWSER lets the test read the page.</summary>
        private const string TestSaves = "SNAPAPP_STEPS_SAVE";
        private const string Origin = "https://steps.snapapp.example", Site = "https://snapapp.im";
        private readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.White };
        private readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
        private readonly bool recordAtOnce;
        private Recorder recorder; private Bar bar; private int count;

        public GuideWindow(bool recordAtOnce)
        {
            this.recordAtOnce = recordAtOnce;
            Text = Words.Get("appShort");
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode = AutoScaleMode.Dpi; AutoScaleDimensions = new SizeF(96, 96);
            ClientSize = new Size(1040, 780); MinimumSize = new Size(460, 420); StartPosition = FormStartPosition.CenterScreen; BackColor = Color.White;
            Controls.Add(view);
            http.DefaultRequestHeaders.UserAgent.ParseAdd("SnapAppSteps/" + Program.Version);
            Load += async (s, e) =>
            {
                try { await Open(); }
                catch (Exception error)
                {
                    Log.Write("start: " + error);
                    MessageBox.Show(this, "SnapApp Steps Recorder could not open its window.\n\nIt needs Microsoft Edge WebView2, which Windows 11 has and Windows 10 gets with Microsoft Edge. Install it from Microsoft and open Steps Recorder again:\nhttps://go.microsoft.com/fwlink/p/?LinkId=2124703\n\n" + error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    Close();
                }
            };
        }

        private async Task Open()
        {
            var options = new CoreWebView2EnvironmentOptions { Language = Words.Language.Replace('_', '-'), AdditionalBrowserArguments = Environment.GetEnvironmentVariable(TestSaves) == null ? null : Environment.GetEnvironmentVariable("SNAPAPP_STEPS_BROWSER") };
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Log.Folder, "Browser"), options);
            await view.EnsureCoreWebView2Async(environment);
            var web = view.CoreWebView2;
            web.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable(TestSaves) != null; // the test on a real PC reads the page
            web.Settings.AreBrowserAcceleratorKeysEnabled = web.Settings.IsStatusBarEnabled = web.Settings.IsZoomControlEnabled = web.Settings.IsPasswordAutosaveEnabled = web.Settings.IsGeneralAutofillEnabled = false;
            web.SetVirtualHostNameToFolderMapping(new Uri(Origin).Host, Path.Combine(Program.Folder, "web"), CoreWebView2HostResourceAccessKind.Deny);
            web.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith(Origin + "/", StringComparison.Ordinal)) { e.Cancel = true; Browse(e.Uri); } };
            web.NewWindowRequested += (s, e) => { e.Handled = true; Browse(e.Uri); };
            web.ContextMenuRequested += (s, e) => { if (!e.ContextMenuTarget.IsEditable && !e.ContextMenuTarget.HasSelection) e.Handled = true; };
            web.ProcessFailed += (s, e) => { Log.Write("page: " + e.ProcessFailedKind); if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) web.Reload(); };
            web.PermissionRequested += (s, e) => { if (e.Uri.StartsWith(Origin + "/", StringComparison.Ordinal) && e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads) e.State = CoreWebView2PermissionState.Allow; };
            web.DownloadStarting += Save;
            web.WebMessageReceived += async (s, e) => { try { await Heard(Json.Read(e.WebMessageAsJson)); } catch (Exception error) { Log.Write("message: " + error); } };
            web.Navigate(Origin + "/guide.html?lang=" + Words.Language);
        }

        private void Tell(object message) => view.CoreWebView2.PostWebMessageAsJson(Json.Write(message));

        /// <summary>Opens SnapApp's own pages in the person's browser, and nothing else.</summary>
        private static void Browse(string url)
        {
            if (!url.StartsWith(Site + "/", StringComparison.Ordinal)) return;
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch (Exception e) { Log.Write("browser: " + e.GetType().Name); }
        }

        private async Task Heard(Dictionary<string, object> message)
        {
            switch (Json.Text(message, "t"))
            {
                case "ready": if (recordAtOnce) Tell(new { t = "begin" }); break;
                case "record": Record(Convert.ToInt32(message["count"])); break;
                case "open": Browse(Json.Text(message, "url")); break;
                case "pdf": await Pdf(Json.Text(message, "name")); break;
                case "fetch": await Fetch(message); break;
            }
        }

        // ---------- recording ----------
        internal bool Recording => recorder != null;

        private async void Record(int already)
        {
            if (Recording) return;
            count = already;
            recorder = new Recorder(step => BeginInvoke(new Action(() => Took(step))));
            Hide();
            await Task.Delay(260); // until this window has left the screen
            bar = new Bar(count);
            bar.Done += Finish;
            bar.Paused += paused => recorder.Paused = paused;
            bar.Show();
            recorder.Start();
        }

        private void Took(Step step)
        {
            if (step.Again) { Tell(new { t = "again" }); return; }
            bar?.Count(++count);
            Tell(new { t = "step", kind = step.Kind, label = step.Label, app = step.App, button = step.Button, x = step.X, y = step.Y, w = step.W, h = step.H, box = step.Box, image = Convert.ToBase64String(step.Image) });
        }

        internal async void Finish()
        {
            var ending = recorder;
            if (ending == null || bar == null) return;
            bar.Close(); bar = null;
            await Task.Run(() => ending.Stop());
            // The last step was handed to this thread before Stop came back, so it is told first.
            BeginInvoke(new Action(() => { recorder = null; Tell(new { t = "stopped" }); Front(); }));
        }

        internal void Front()
        {
            if (Recording) { Finish(); return; }
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate(); Native.SetForegroundWindow(Handle);
            view.Focus();
        }

        // ---------- files ----------
        private string Ask(string name, string filter)
        {
            var automatic = Environment.GetEnvironmentVariable(TestSaves);
            if (automatic != null) return Path.Combine(automatic, name);
            using (var ask = new SaveFileDialog { FileName = name, Filter = filter + "|*" + Path.GetExtension(name), OverwritePrompt = true })
                return ask.ShowDialog(this) == DialogResult.OK ? ask.FileName : null;
        }

        private void Save(object sender, CoreWebView2DownloadStartingEventArgs e)
        {
            var wait = e.GetDeferral();
            e.Handled = true;
            BeginInvoke(new Action(() =>
            {
                try
                {
                    var name = Path.GetFileName(e.ResultFilePath);
                    var file = Ask(name, name.EndsWith(".docx", StringComparison.OrdinalIgnoreCase) ? "Word" : "HTML");
                    if (file == null) e.Cancel = true; else e.ResultFilePath = file;
                }
                finally { wait.Complete(); }
            }));
        }

        private async Task Pdf(string name)
        {
            var file = Ask(name + ".pdf", "PDF");
            if (file == null) return;
            var paper = view.CoreWebView2.Environment.CreatePrintSettings();
            bool metric = RegionInfo.CurrentRegion.IsMetric;
            paper.PageWidth = metric ? 8.27 : 8.5; paper.PageHeight = metric ? 11.69 : 11;
            paper.MarginTop = paper.MarginBottom = paper.MarginLeft = paper.MarginRight = 0.63;
            paper.ShouldPrintBackgrounds = true; paper.ShouldPrintHeaderAndFooter = false;
            try { if (!await view.CoreWebView2.PrintToPdfAsync(file, paper)) throw new IOException("not printed"); }
            catch (Exception e) { Log.Write("pdf: " + e.GetType().Name + " " + e.Message); Tell(new { t = "failed" }); }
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
