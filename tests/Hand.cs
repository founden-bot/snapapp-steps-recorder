using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

/// <summary>A person's hand for the live test: real mouse clicks and keys on a real desktop. One command a line, one answer a line.</summary>
internal static class Hand
{
    [StructLayout(LayoutKind.Sequential)] private struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] private struct INPUT { public int type; public MOUSEINPUT mi; }
    [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] private static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool paint);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int how);

    private static void Mouse(params uint[] flags) { foreach (var f in flags) { var i = new[] { new INPUT { type = 0, mi = new MOUSEINPUT { flags = f } } }; if (SendInput(1, i, Marshal.SizeOf(typeof(INPUT))) == 0) Console.Error.WriteLine("SendInput failed: " + Marshal.GetLastWin32Error()); Thread.Sleep(35); } }
    private static void Go(int x, int y) { var from = Cursor.Position; for (int i = 1; i <= 12; i++) { SetCursorPos(from.X + (x - from.X) * i / 12, from.Y + (y - from.Y) * i / 12); Thread.Sleep(12); } Mouse(1); Thread.Sleep(260); }

    private static AutomationElement Window(string title)
    {
        foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition))
            try { if (Regex.IsMatch(w.Current.Name ?? "", title, RegexOptions.IgnoreCase)) return w; } catch (Exception) { }
        return null;
    }

    [MTAThread]
    private static void Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            var c = line.Split('\t'); string answer = "ok";
            try
            {
                switch (c[0])
                {
                    case "click": Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(2, 4); break;
                    case "right": Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(8, 16); break;
                    case "double": Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(2, 4, 2, 4); break;
                    case "keys": SendKeys.SendWait(c[1]); break;
                    case "find": // find <ms> <window> <name> [type]
                        var until = DateTime.Now.AddMilliseconds(int.Parse(c[1])); answer = "none";
                        while (DateTime.Now < until && answer == "none")
                        {
                            var w = c[2] == "" ? AutomationElement.RootElement : Window(c[2]);
                            if (w != null)
                                foreach (AutomationElement e in w.FindAll(TreeScope.Descendants, Condition.TrueCondition))
                                    try
                                    {
                                        var n = e.Current; if (!Regex.IsMatch(n.Name ?? "", c[3], RegexOptions.IgnoreCase) || n.IsOffscreen || n.BoundingRectangle.IsEmpty || (c.Length > 4 && n.ControlType.ProgrammaticName != "ControlType." + c[4])) continue;
                                        var r = n.BoundingRectangle; answer = (int)(r.X + r.Width / 2) + "\t" + (int)(r.Y + r.Height / 2) + "\t" + n.ControlType.ProgrammaticName + "\t" + n.Name; break;
                                    }
                                    catch (Exception) { }
                            if (answer == "none") Thread.Sleep(250);
                        }
                        break;
                    case "tree":
                        var top = Window(c[1]); var all = new System.Text.StringBuilder();
                        if (top != null) foreach (AutomationElement e in top.FindAll(TreeScope.Descendants, Condition.TrueCondition)) try { all.Append(e.Current.ControlType.ProgrammaticName.Substring(12) + ":" + e.Current.Name + " | "); } catch (Exception) { }
                        answer = all.ToString().Replace('\n', ' ').Replace('\r', ' '); break;
                    case "windows":
                        answer = ""; foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition)) try { answer += w.Current.Name + " [" + w.Current.ClassName + "] | "; } catch (Exception) { }
                        break;
                    case "place": // place <window> x y w h
                        var p = Window(c[1]); if (p == null) { answer = "none"; break; }
                        var h = new IntPtr(p.Current.NativeWindowHandle); ShowWindow(h, 9); MoveWindow(h, int.Parse(c[2]), int.Parse(c[3]), int.Parse(c[4]), int.Parse(c[5]), true); SetForegroundWindow(h); break;
                    case "shot":
                        var b = Screen.PrimaryScreen.Bounds;
                        using (var picture = new Bitmap(b.Width, b.Height)) { using (var g = Graphics.FromImage(picture)) g.CopyFromScreen(b.Location, Point.Empty, b.Size); picture.Save(c[1]); }
                        break;
                    default: answer = "unknown"; break;
                }
            }
            catch (Exception e) { answer = "error " + e.GetType().Name + " " + e.Message.Replace('\n', ' ').Replace('\r', ' '); }
            Console.WriteLine(answer);
        }
    }
}
