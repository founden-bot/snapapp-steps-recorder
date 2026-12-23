using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace SnapAppSteps
{
    /// <summary>
    /// The small bar over every window while a recording runs: how many steps there are, Pause and Done. It never takes
    /// the keyboard from the program being recorded, and Windows leaves it out of the pictures.
    /// </summary>
    internal sealed class Bar : Form
    {
        private static readonly Color Blue = Color.FromArgb(0, 117, 222), BlueDeep = Color.FromArgb(0, 104, 198), Ink = Color.FromArgb(24, 33, 47), Soft = Color.FromArgb(238, 241, 245), Red = Color.FromArgb(217, 45, 32), Grey = Color.FromArgb(152, 161, 174);
        private readonly Timer timer = new Timer { Interval = 500 };
        private readonly Font font;
        private readonly double scale;
        private readonly Point middle; // of the bar's foot
        private Rectangle pause, done, words;
        private string hover = "", pressed = "";
        private int count;
        private bool paused, administrator, bright = true;
        private Point? drag; private bool moved;

        public event Action Done;
        public event Action<bool> Paused;

        public Bar(int count)
        {
            this.count = count;
            Text = Words.Get("appShort");
            FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; TopMost = true; AutoScaleMode = AutoScaleMode.None;
            StartPosition = FormStartPosition.Manual; BackColor = Color.White; DoubleBuffered = true;
            AccessibleRole = AccessibleRole.ToolBar;
            var at = Cursor.Position;
            var screen = Native.MonitorAt(new Native.POINT { X = at.X, Y = at.Y }, out scale);
            middle = new Point((screen.rcWork.Left + screen.rcWork.Right) / 2, screen.rcWork.Bottom - S(20));
            font = new Font("Segoe UI Semibold", (float)(13 * scale), GraphicsUnit.Pixel);
            Place();
            timer.Tick += (s, e) => Look();
            timer.Start();
        }

        private int S(double points) => (int)Math.Round(points * scale);
        protected override bool ShowWithoutActivation => true;
        protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= Native.WS_EX_NOACTIVATE | Native.WS_EX_TOOLWINDOW | Native.WS_EX_TOPMOST; p.ClassStyle |= 0x20000; return p; } }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            if (Environment.GetEnvironmentVariable("SNAPAPP_STEPS_SHOW_BAR") == null) Native.SetWindowDisplayAffinity(Handle, Native.WDA_EXCLUDEFROMCAPTURE);
            int round = 2;
            if (Native.DwmSetWindowAttribute(Handle, 33, ref round, 4) != 0) Round(); // Windows 10 leaves corners to the window
        }

        private bool cut;
        private void Round() { cut = true; using (var path = Pill(new Rectangle(0, 0, Width, Height), S(10))) Region = new Region(path); }

        public void Count(int steps) { count = steps; Place(); }

        /// <summary>Windows hides the clicks of a program that runs as administrator from every other program: say so while one is in front.</summary>
        private void Look()
        {
            bright = !bright;
            bool now = false;
            if (!paused)
            {
                var front = Native.GetForegroundWindow();
                if (front != IntPtr.Zero && Native.GetWindowThreadProcessId(front, out uint pid) != 0) now = !Own && Native.RunsAsAdministrator(pid);
            }
            if (now != administrator) { administrator = now; Place(); } else Invalidate(new Rectangle(0, 0, words.Left, Height));
        }
        private static readonly bool Own = Native.RunsAsAdministrator((uint)System.Diagnostics.Process.GetCurrentProcess().Id);

        private string Line => administrator ? Words.Get("administrator") : paused ? Words.Get("paused") : count == 0 ? Words.Get("barHint") : count == 1 ? Words.Get("oneStep", 1) : Words.Get("manySteps", count);
        private string Hold => Words.Get(paused ? "resume" : "pause");

        private void Place()
        {
            int text = TextRenderer.MeasureText(Line, font).Width, height = S(46), button = S(32), top = (height - button) / 2;
            int hold = TextRenderer.MeasureText(Hold, font).Width + S(22), end = TextRenderer.MeasureText(Words.Get("done"), font).Width + S(26);
            words = new Rectangle(S(34), 0, text + S(6), height);
            pause = new Rectangle(words.Right + S(8), top, hold, button);
            done = new Rectangle(pause.Right + S(6), top, end, button);
            int width = done.Right + S(7);
            var foot = moved ? new Point(Left + Width / 2, Bottom) : middle;
            Bounds = new Rectangle(foot.X - width / 2, foot.Y - height, width, height);
            if (cut) Round();
            Invalidate();
        }

        private static GraphicsPath Pill(Rectangle r, int radius)
        {
            var path = new GraphicsPath(); int d = radius * 2;
            path.AddArc(r.X, r.Y, d, d, 180, 90); path.AddArc(r.Right - d, r.Y, d, d, 270, 90); path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            path.CloseFigure(); return path;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            var pen = e.Graphics; pen.SmoothingMode = SmoothingMode.AntiAlias;
            using (var dot = new SolidBrush(paused ? Grey : bright ? Red : Color.FromArgb(110, Red))) pen.FillEllipse(dot, S(16), Height / 2f - S(5), S(10), S(10));
            const TextFormatFlags centre = TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            TextRenderer.DrawText(pen, Line, font, words, Ink, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
            void Button(Rectangle at, string name, string text, Color back, Color fore)
            {
                using (var path = Pill(at, S(8))) using (var fill = new SolidBrush(back)) pen.FillPath(fill, path);
                TextRenderer.DrawText(pen, text, font, at, fore, centre);
            }
            Button(pause, "pause", Hold, hover == "pause" ? Color.FromArgb(226, 231, 237) : Soft, Ink);
            Button(done, "done", Words.Get("done"), hover == "done" ? BlueDeep : Blue, Color.White);
        }

        private string At(Point p) => done.Contains(p) ? "done" : pause.Contains(p) ? "pause" : "";
        protected override void OnMouseMove(MouseEventArgs e)
        {
            if (drag != null && e.Button == MouseButtons.Left) { moved = true; Location = new Point(Cursor.Position.X - drag.Value.X, Cursor.Position.Y - drag.Value.Y); return; }
            var now = At(e.Location); if (now != hover) { hover = now; Cursor = now == "" ? Cursors.Default : Cursors.Hand; Invalidate(); }
        }
        protected override void OnMouseLeave(EventArgs e) { hover = ""; Invalidate(); }
        protected override void OnMouseDown(MouseEventArgs e) { if (e.Button != MouseButtons.Left) return; pressed = At(e.Location); if (pressed == "") drag = e.Location; }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            drag = null;
            var on = At(e.Location); if (e.Button != MouseButtons.Left || on == "" || on != pressed) return;
            if (on == "done") Done?.Invoke();
            else { paused = !paused; Paused?.Invoke(paused); Place(); }
        }
        protected override void Dispose(bool all) { if (all) { timer.Dispose(); font.Dispose(); } base.Dispose(all); }

        /// <summary>The bar's two buttons for a screen reader.</summary>
        protected override AccessibleObject CreateAccessibilityInstance() => new Reader(this);
        private sealed class Reader : ControlAccessibleObject
        {
            private readonly Bar bar; public Reader(Bar bar) : base(bar) { this.bar = bar; }
            public override int GetChildCount() => 2;
            public override AccessibleObject GetChild(int index) => new Part(this, bar, index == 0);
            public override string Name { get => bar.Line; set { } }
        }
        private sealed class Part : AccessibleObject
        {
            private readonly AccessibleObject parent; private readonly Bar bar; private readonly bool hold;
            public Part(AccessibleObject parent, Bar bar, bool hold) { this.parent = parent; this.bar = bar; this.hold = hold; }
            public override AccessibleObject Parent => parent;
            public override AccessibleRole Role => AccessibleRole.PushButton;
            public override string Name { get => hold ? bar.Hold : Words.Get("done"); set { } }
            public override Rectangle Bounds => bar.RectangleToScreen(hold ? bar.pause : bar.done);
            public override string DefaultAction => Name;
            public override void DoDefaultAction() { if (!hold) bar.Done?.Invoke(); else { bar.paused = !bar.paused; bar.Paused?.Invoke(bar.paused); bar.Place(); } }
        }
    }
}
