using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

namespace SnapAppWindows
{
    internal static class Program
    {
        public static readonly string Folder = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
        public static readonly string Version = Assembly.GetExecutingAssembly().GetName().Version.ToString(3);

        /// <summary>
        /// SnapApp Steps Recorder.exe            opens the guides
        /// SnapApp Steps Recorder.exe --record   starts recording at once
        /// SnapApp Steps Recorder.exe --quit     closes a running one (the installer's)
        /// Opened again while a recording runs, it finishes the recording and shows the guide.
        /// </summary>
        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length == 2 && args[0] == "--self-test") return SelfTest.Run(args[1]);
            var who = Environment.UserName.ToLowerInvariant();
            using (var open = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\SnapAppSteps-open-" + who))
            using (var quit = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\SnapAppSteps-quit-" + who))
            using (var one = new Mutex(true, "Local\\SnapAppSteps-" + who, out bool first))
            {
                if (args.Contains("--quit"))
                {
                    if (!first) { quit.Set(); try { one.WaitOne(8000); } catch (AbandonedMutexException) { } }
                    return 0;
                }
                if (!first) { open.Set(); return 0; }

                AppDomain.CurrentDomain.UnhandledException += (s, e) => Log.Write("stopped: " + e.ExceptionObject);
                Application.ThreadException += (s, e) => Log.Write("error: " + e.Exception);
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Words.Load(Path.Combine(Folder, "web"));
                using (var window = new GuideWindow(args.Contains("--record")))
                {
                    new Thread(() =>
                    {
                        while (true)
                        {
                            int which = WaitHandle.WaitAny(new WaitHandle[] { open, quit });
                            try { window.BeginInvoke(which == 0 ? new Action(window.Front) : window.Close); } catch (InvalidOperationException) { return; }
                            if (which == 1) return;
                        }
                    }) { IsBackground = true }.Start();
                    var update = Updater.Look();
                    Application.Run(window);
                    one.ReleaseMutex();
                    Updater.Install(update);
                }
                return 0;
            }
        }
    }
}
