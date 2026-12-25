using System;
using System.Collections.Concurrent;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Threading;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace SnapAppWindows
{
    /// <summary>One click, with the picture of the screen from just before it. Places are in the screen's own points, from its top left corner.</summary>
    internal sealed class Step
    {
        public string Kind, Label, App, Button;
        public double X, Y, W, H;
        public double[] Box;
        public byte[] Image;
        /// <summary>The second click of a double click: no step of its own, it says what the step before it was.</summary>
        public bool Again;
    }

    /// <summary>
    /// Watches the mouse while a recording runs, and only then. For every click it takes the picture of that screen before
    /// the click reaches the program, and asks Windows for the name of what is there. The keyboard is never watched.
    /// </summary>
    internal sealed class Recorder
    {
        private readonly Action<Step> found;
        private readonly Native.HookProc proc;
        private readonly uint self = (uint)Process.GetCurrentProcess().Id;
        private readonly BlockingCollection<Action> queue = new BlockingCollection<Action>();
        private Eyes eyes;
        private Thread hooking, saving;
        private uint hookThread;
        private IntPtr hook;
        private volatile bool paused;
        private (int Button, Native.POINT At, uint Time)? last;

        public bool Paused { get => paused; set => paused = value; }

        /// <param name="found">Called for every step, in order, on a thread of the recorder's own.</param>
        public Recorder(Action<Step> found) { this.found = found; proc = Mouse; }

        public void Start()
        {
            eyes = new Eyes();
            saving = new Thread(() => { foreach (var work in queue.GetConsumingEnumerable()) try { work(); } catch (Exception e) { Log.Write("step: " + e); } }) { IsBackground = true, Name = "steps" };
            saving.Start();
            using (var ready = new ManualResetEventSlim())
            {
                hooking = new Thread(() =>
                {
                    hookThread = Native.GetCurrentThreadId();
                    hook = Native.SetWindowsHookEx(Native.WH_MOUSE_LL, proc, Native.GetModuleHandle(null), 0);
                    if (hook == IntPtr.Zero) Log.Write("the mouse cannot be watched: " + Marshal.GetLastWin32Error());
                    ready.Set();
                    while (Native.GetMessage(out var msg, IntPtr.Zero, 0, 0) > 0) Native.DispatchMessage(ref msg);
                    Native.UnhookWindowsHookEx(hook);
                }) { IsBackground = true, Name = "mouse", Priority = ThreadPriority.Highest };
                hooking.Start();
                ready.Wait();
            }
        }

        /// <summary>Ends the recording and waits for the picture of the last click.</summary>
        public void Stop()
        {
            Native.PostThreadMessage(hookThread, Native.WM_QUIT, IntPtr.Zero, IntPtr.Zero);
            hooking.Join(1000);
            queue.CompleteAdding();
            saving.Join(8000);
            eyes.Dispose();
        }

        private IntPtr Mouse(int code, IntPtr wParam, IntPtr lParam)
        {
            if (code >= 0 && !paused)
            {
                int message = (int)wParam;
                try
                {
                    if (message == Native.WM_MOUSEMOVE) eyes.Moved(((Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT))).pt);
                    else if (message == Native.WM_LBUTTONDOWN || message == Native.WM_RBUTTONDOWN) Down(message, (Native.MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.MSLLHOOKSTRUCT)));
                }
                catch (Exception e) { Log.Write("click: " + e); }
            }
            return Native.CallNextHookEx(hook, code, wParam, lParam);
        }

        private void Down(int button, Native.MSLLHOOKSTRUCT mouse)
        {
            var window = Native.WindowFromPoint(mouse.pt);
            var root = Native.GetAncestor(window, Native.GA_ROOT);
            Native.GetWindowThreadProcessId(root, out uint pid);
            if (pid == self) return; // the recorder's own bar

            // Two quick clicks on one place are a double click: one step. A third one is still that same step.
            bool again = last.HasValue && last.Value.Button == button && mouse.time - last.Value.Time <= Native.GetDoubleClickTime()
                && Math.Abs(last.Value.At.X - mouse.pt.X) < 6 && Math.Abs(last.Value.At.Y - mouse.pt.Y) < 6;
            last = (button, mouse.pt, mouse.time);
            if (again) { if (button == Native.WM_LBUTTONDOWN) queue.Add(() => found(new Step { Again = true })); return; }

            var screen = Native.MonitorAt(mouse.pt, out double scale).rcMonitor;
            var question = eyes.Ask(mouse.pt);
            var picture = Picture(screen);
            question.Done.Wait(110); // the click waits no longer than this
            int released = Environment.TickCount;
            queue.Add(() =>
            {
                var seen = Eyes.Answer(question, released, () => Native.WindowFromPoint(mouse.pt) == window);
                double In(double value, int from) => Math.Round((value - from) / scale, 1);
                double[] box = null;
                if (seen.Box is Native.RECT b)
                {
                    int left = Math.Max(b.Left, screen.Left), top = Math.Max(b.Top, screen.Top), right = Math.Min(b.Right, screen.Right), bottom = Math.Min(b.Bottom, screen.Bottom);
                    if (right > left && bottom > top) box = new[] { In(left, screen.Left), In(top, screen.Top), Math.Round((right - left) / scale, 1), Math.Round((bottom - top) / scale, 1) };
                }
                using (picture)
                    found(new Step
                    {
                        Kind = seen.Kind, Label = seen.Label, App = Programs.NameOf(root, pid), Button = button == Native.WM_RBUTTONDOWN ? "right" : "left",
                        X = In(mouse.pt.X, screen.Left), Y = In(mouse.pt.Y, screen.Top), W = Math.Round(screen.Width / scale, 1), H = Math.Round(screen.Height / scale, 1), Box = box, Image = Jpeg(picture),
                    });
            });
        }

        private static Bitmap Picture(Native.RECT screen)
        {
            var bitmap = new Bitmap(screen.Width, screen.Height, PixelFormat.Format32bppRgb);
            using (var pen = Graphics.FromImage(bitmap))
            {
                var to = pen.GetHdc(); var from = Native.GetDC(IntPtr.Zero);
                try { Native.BitBlt(to, 0, 0, screen.Width, screen.Height, from, screen.Left, screen.Top, Native.SRCCOPY | Native.CAPTUREBLT); }
                finally { Native.ReleaseDC(IntPtr.Zero, from); pen.ReleaseHdc(to); }
            }
            return bitmap;
        }

        private static readonly ImageCodecInfo jpeg = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
        private static byte[] Jpeg(Bitmap picture)
        {
            using (var quality = new EncoderParameters(1)) using (var file = new MemoryStream())
            {
                quality.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 92L);
                picture.Save(file, jpeg, quality);
                return file.ToArray();
            }
        }
    }
}
