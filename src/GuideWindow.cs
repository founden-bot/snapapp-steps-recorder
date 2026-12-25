using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SnapAppWindows
{
    /// <summary>
    /// The app's one window: the guide page (web/guide.html, the same page as in SnapApp's browser extension). The page keeps
    /// the guides and makes the files; this window records and prints for it.
    /// </summary>
    internal sealed class GuideWindow : PageWindow
    {
        private readonly bool recordAtOnce;
        private Recorder recorder; private Bar bar; private int count;

        public GuideWindow(bool recordAtOnce) : base("guide.html", new Size(1040, 780), new Size(460, 420))
        {
            this.recordAtOnce = recordAtOnce;
            Load += async (s, e) => await Open();
        }

        protected override async Task Heard(Dictionary<string, object> message)
        {
            switch (Json.Text(message, "t"))
            {
                case "ready": if (recordAtOnce) Tell(new { t = "begin" }); break;
                case "record": Record(Convert.ToInt32(message["count"])); break;
                case "pdf": await Pdf(Json.Text(message, "name")); break;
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

        internal void Front() { if (Recording) Finish(); else Raise(); }

        // ---------- files ----------
        private async Task Pdf(string name)
        {
            var file = Ask(name + ".pdf");
            if (file == null) return;
            var paper = view.CoreWebView2.Environment.CreatePrintSettings();
            bool metric = RegionInfo.CurrentRegion.IsMetric;
            paper.PageWidth = metric ? 8.27 : 8.5; paper.PageHeight = metric ? 11.69 : 11;
            paper.MarginTop = paper.MarginBottom = paper.MarginLeft = paper.MarginRight = 0.63;
            paper.ShouldPrintBackgrounds = true; paper.ShouldPrintHeaderAndFooter = false;
            try { if (!await view.CoreWebView2.PrintToPdfAsync(file, paper)) throw new IOException("not printed"); }
            catch (Exception e) { Log.Write("pdf: " + e.GetType().Name + " " + e.Message); Tell(new { t = "failed" }); }
        }
    }
}
