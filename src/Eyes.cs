using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading;
using Interop.UIAutomationClient;

namespace SnapAppWindows
{
    /// <summary>What stands under the pointer: its kind (the guide page's own words for one), its name and its place on the screen.</summary>
    internal sealed class Seen
    {
        public string Kind = "spot", Label = "";
        public Native.RECT? Box;
        public Native.POINT At;
        /// <summary>When Windows was asked, and when it had answered.</summary>
        public int When, Until;
    }

    /// <summary>What stands where someone just clicked: asked at the click, answered by the thread that looks.</summary>
    internal sealed class Question
    {
        public Native.POINT At;
        /// <summary>What was seen there while the pointer rested, before the click; and what the look at the click itself found.</summary>
        public Seen Before, Answer;
        public readonly ManualResetEventSlim Done = new ManualResetEventSlim();
    }

    /// <summary>
    /// Reads the name of what is under the pointer from Windows' own accessibility service, the one screen readers use.
    /// It reads names and places only: never the text inside a field. It looks when the pointer comes to rest as well as at
    /// the click, because a menu can be gone by the time the click is answered.
    /// </summary>
    internal sealed class Eyes : IDisposable
    {
        private const int Name = 30005, ControlType = 30003, Rectangle = 30001, HelpText = 30013, Framework = 30024;
        private const int Button = 50000, CheckBox = 50002, ComboBox = 50003, Edit = 50004, Hyperlink = 50005, Image = 50006, ListItem = 50007, MenuItem = 50011,
            RadioButton = 50013, TabItem = 50019, Text = 50020, TreeItem = 50024, DataItem = 50029, Document = 50030, SplitButton = 50031, Header = 50034, HeaderItem = 50035;
        private static readonly HashSet<int> Pressed = new HashSet<int> { Button, Hyperlink, ListItem, MenuItem, TabItem, TreeItem, DataItem, SplitButton, HeaderItem };
        private static readonly HashSet<int> Rows = new HashSet<int> { ListItem, DataItem, TreeItem };

        private readonly object door = new object();
        private readonly AutoResetEvent asked = new AutoResetEvent(false);
        private readonly Thread thread;
        private Question click;
        private Native.POINT? rest;
        private Seen last;
        private volatile bool over, blind;

        public Eyes()
        {
            thread = new Thread(Watch) { IsBackground = true, Name = "eyes" };
            thread.SetApartmentState(ApartmentState.MTA);
            thread.Start();
        }

        /// <summary>
        /// A browser, and every program built on one, keeps no names until the first question, and needs a moment to make
        /// them: that question is put to the pages that are open when the recording starts, so the first click has its name.
        /// </summary>
        private void Wake(IUIAutomation uia)
        {
            try
            {
                var wanted = uia.CreateCacheRequest();
                foreach (var property in new[] { Name, ControlType }) wanted.AddProperty(property);
                var page = uia.CreatePropertyCondition(ControlType, Document);
                foreach (var window in Native.PageWindows())
                {
                    if (over) return;
                    try
                    {
                        var root = uia.ElementFromHandleBuildCache(window, wanted);
                        var words = root?.FindFirstBuildCache(TreeScope.TreeScope_Subtree, page, wanted);
                        if (words != null) uia.ControlViewWalker.GetFirstChildElementBuildCache(words, wanted);
                    }
                    catch (Exception) { } // closed meanwhile, or busy: its first click asks again
                }
            }
            catch (Exception e) { Log.Write($"wake: {e.GetType().Name} {e.HResult:x} {e.Message}"); }
        }

        /// <summary>The pointer moved here: looked at once it rests, so the answer is ready when the click comes.</summary>
        public void Moved(Native.POINT at) { lock (door) rest = at; asked.Set(); }

        /// <summary>Someone clicks here: asks at once what it is.</summary>
        public Question Ask(Native.POINT at)
        {
            var question = new Question { At = at };
            lock (door) { click = question; rest = null; }
            asked.Set();
            if (blind) question.Done.Set(); // Windows gives no names here
            return question;
        }

        /// <summary>
        /// What was clicked. A name from before the click reached the program wins: a menu that opened since, or a page that
        /// changed, would give the name of something else. A later answer counts only while the same window is there.
        /// </summary>
        /// <param name="released">When the click went on to the program.</param>
        public static Seen Answer(Question question, int released, Func<bool> sameWindow)
        {
            question.Done.Wait(2500); // the step's picture is already taken, so nobody waits here
            Seen now = question.Answer, before = question.Before;
            bool Good(Seen seen) => seen != null && (unchecked(seen.Until - released) <= 0 || sameWindow());
            if (now != null && now.Label != "" && unchecked(now.Until - released) <= 0) return now;
            if (Good(before) && before.Label != "") return before;
            if (Good(now)) return now;
            return Good(before) ? before : new Seen { At = question.At };
        }

        public void Dispose() { over = true; asked.Set(); }

        private void Watch()
        {
            IUIAutomation uia;
            IUIAutomationCacheRequest wanted;
            IUIAutomationTreeWalker walker;
            try
            {
                uia = new CUIAutomation8();
                if (uia is IUIAutomation2 patient) { patient.ConnectionTimeout = 1500; patient.TransactionTimeout = 1500; } // a slow PC; the click itself never waits for this
                wanted = uia.CreateCacheRequest();
                foreach (var property in new[] { Name, ControlType, Rectangle, HelpText, Framework }) wanted.AddProperty(property);
                walker = uia.ControlViewWalker;
            }
            catch (Exception e) { Log.Write("names: " + e.GetType().Name); blind = true; lock (door) click?.Done.Set(); return; }
            var waking = new Thread(() => Wake(uia)) { IsBackground = true, Name = "wake" }; // beside the clicks: a busy page answers late
            waking.SetApartmentState(ApartmentState.MTA);
            waking.Start();

            while (!over)
            {
                asked.WaitOne();
                Question question; Native.POINT? at;
                lock (door) { question = click; click = null; at = rest; }
                if (question != null)
                {
                    var before = last;
                    if (before != null && Math.Abs(before.At.X - question.At.X) < 4 && Math.Abs(before.At.Y - question.At.Y) < 4 && unchecked(Environment.TickCount - before.When) < 4000) question.Before = before;
                    question.Answer = Look(uia, wanted, walker, question.At);
                    question.Done.Set();
                    continue;
                }
                if (at == null || over) continue;
                Thread.Sleep(45); // moving on: only a pointer that rests is worth a look
                lock (door) { if (click != null || rest == null || rest.Value.X != at.Value.X || rest.Value.Y != at.Value.Y) { asked.Set(); continue; } rest = null; }
                var seen = Look(uia, wanted, walker, at.Value);
                if (seen != null) last = seen;
            }
        }

        private static Seen Look(IUIAutomation uia, IUIAutomationCacheRequest wanted, IUIAutomationTreeWalker walker, Native.POINT at)
        {
            int when = Environment.TickCount;
            try
            {
                var leaf = uia.ElementFromPointBuildCache(new tagPOINT { x = at.X, y = at.Y }, wanted);
                if (leaf == null) return null;
                var chain = new List<IUIAutomationElement> { leaf };
                for (var up = leaf; chain.Count < 6; chain.Add(up)) { up = walker.GetParentElementBuildCache(up, wanted); if (up == null) break; }
                var seen = Say(chain);
                if (seen.Kind == "press" && Covers(seen.Box, at)) seen = new Seen(); // the see-through layer an open menu lays over its window, called a button named Close
                seen.At = at; seen.When = when; seen.Until = Environment.TickCount;
                return seen;
            }
            catch (Exception) { return null; } // the program did not answer, or the element is gone
        }

        /// <summary>Whether this is most of its window: no button is.</summary>
        private static bool Covers(Native.RECT? box, Native.POINT at)
        {
            if (!(box is Native.RECT b) || !Native.GetWindowRect(Native.GetAncestor(Native.WindowFromPoint(at), Native.GA_ROOT), out var window)) return false;
            return (double)b.Width * b.Height > 0.6 * window.Width * window.Height && b.Width > 500 && b.Height > 300;
        }

        private static Seen Say(List<IUIAutomationElement> chain)
        {
            int[] types = new int[chain.Count];
            for (int i = 0; i < types.Length; i++) types[i] = chain[i].CachedControlType;
            for (int i = 0; i < types.Length; i++)
            {
                int type = types[i];
                // The name of a file is a text field inside its row, and the arrow of a list is a button inside the list.
                if (type == Edit || type == Text || type == Image)
                    for (int row = i + 1; row < Math.Min(types.Length, i + 3); row++)
                        if (Rows.Contains(types[row]) && Clean(chain[row].CachedName) != "") return Found(chain[row], "press");
                if ((type == Edit || type == Button) && i + 1 < types.Length && types[i + 1] == ComboBox) return Found(chain[i + 1], "choose");
                if (type == ComboBox) return Found(chain[i], "choose");
                if (type == CheckBox || type == RadioButton) return Found(chain[i], "tick");
                if (type == Edit) return Found(chain[i], "field");
                if (type == Document) return chain[i].CachedFrameworkId == "Chrome" || chain[i].CachedFrameworkId == "Gecko" ? Spot(chain[0]) : Found(chain[i], "field");
                if (Pressed.Contains(type)) return Found(chain[i], "press");
            }
            return Spot(chain[0]);
        }

        private static Seen Found(IUIAutomationElement element, string kind)
        {
            var label = Clean(element.CachedName);
            if (label == "") label = Clean(element.CachedHelpText);
            return new Seen { Kind = kind, Label = label, Box = Place(element) };
        }

        /// <summary>Nothing that can be pressed: its words when they are few, or the bare place.</summary>
        private static Seen Spot(IUIAutomationElement element)
        {
            var label = element.CachedControlType == Text || element.CachedControlType == Image ? Clean(element.CachedName) : "";
            return label.Length > 0 && label.Length <= 40 && !label.EndsWith("…") ? new Seen { Label = label, Box = Place(element) } : new Seen();
        }

        private static Native.RECT? Place(IUIAutomationElement element)
        {
            var r = element.CachedBoundingRectangle;
            return r.right > r.left && r.bottom > r.top ? new Native.RECT { Left = r.left, Top = r.top, Right = r.right, Bottom = r.bottom } : (Native.RECT?)null;
        }

        private static readonly Regex Spaces = new Regex(@"[\s\u200b\u200e\u200f\ufffc]+"), Keys = new Regex(@"\s*\((?:Alt|Ctrl|Shift|Strg|Umschalt|Maj|Win|F\d{1,2})\b[^)]*\)$", RegexOptions.IgnoreCase),
            Taskbar = new Regex(@"(?: - \d+ running windows?| pinned)$");

        /// <summary>A name as a person reads it on the screen: one line, without the shortcut some programs put behind it.</summary>
        internal static string Clean(string name)
        {
            if (string.IsNullOrEmpty(name)) return "";
            int tab = name.IndexOf('\t');
            var line = Spaces.Replace(tab > 0 ? name.Substring(0, tab) : name, " ").Trim();
            line = Taskbar.Replace(Taskbar.Replace(Keys.Replace(line, ""), ""), "");
            return line.Length > 60 ? line.Substring(0, 57).TrimEnd() + "…" : line;
        }
    }

    /// <summary>The program a click went to, as its own file names it.</summary>
    internal static class Programs
    {
        private static readonly Dictionary<uint, string> known = new Dictionary<uint, string>();
        private static readonly HashSet<string> Shell = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "Progman", "WorkerW", "Windows.UI.Core.CoreWindow", "XamlExplorerHostIslandWindow", "TopLevelWindowForOverflowXamlIsland", "NotifyIconOverflowWindow", "#32768" };

        /// <summary>The program's name, or "" for Windows itself: the taskbar, the Start menu, the desktop and menus.</summary>
        public static string NameOf(IntPtr root, uint pid)
        {
            var kind = Native.ClassOf(root);
            if (Shell.Contains(kind)) return "";
            if (kind == "ApplicationFrameWindow") return Eyes.Clean(Native.TitleOf(root)); // a Store app: its window belongs to Windows, its title is its name
            if (known.TryGetValue(pid, out var name)) return name;
            name = "";
            try
            {
                var exe = Native.PathOf(pid);
                if (!string.IsNullOrEmpty(exe))
                {
                    var file = FileVersionInfo.GetVersionInfo(exe);
                    name = Path.GetFileName(exe).Equals("explorer.exe", StringComparison.OrdinalIgnoreCase) ? "File Explorer" : CleanName(file.FileDescription);
                    if (name == "" || name.Length > 40) name = CleanName(file.ProductName);
                    if (name == "" || name.Length > 40) name = CleanName(Path.GetFileNameWithoutExtension(exe));
                    if (name.Length > 40) name = "";
                }
            }
            catch (Exception) { name = ""; }
            if (name != "") known[pid] = name;
            return name;
        }

        /// <summary>A program name as a person calls it (Windows 11 Store Notepad puts "Notepad.exe" in FileDescription).</summary>
        internal static string CleanName(string raw)
        {
            var name = (raw ?? "").Trim();
            if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name.Substring(0, name.Length - 4).Trim();
            return name;
        }
    }
}
