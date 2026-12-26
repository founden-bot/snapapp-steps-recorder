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
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint how);
    [DllImport("user32.dll")] private static extern bool MoveWindow(IntPtr hwnd, int x, int y, int w, int h, bool paint);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int how);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool EnumDisplaySettings(string device, int mode, ref DEVMODE dm);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int ChangeDisplaySettings(ref DEVMODE dm, int flags);
    [DllImport("user32.dll")] private static extern bool SystemParametersInfo(int what, int n, IntPtr data, int how);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string kind, string title);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern int GetPackageFullName(IntPtr process, ref int length, System.Text.StringBuilder name);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] private struct DEVMODE
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string device; public short spec, driver, size, extra; public int fields, x, y, orientation, output; public short color, duplex, yres, tt, collate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form; public short logPixels; public int bits, width, height, flags, frequency, icm, intent, media, dither, r1, r2, panW, panH;
    }
    [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] private interface IActivate { [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string arguments, int options, out uint pid); }
    [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] private class Activate { }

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
                    case "dash": SetCursorPos(int.Parse(c[1]), int.Parse(c[2])); Mouse(1, 2, 4); break; // no pause before the click
                    case "right": Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(8, 16); break;
                    case "double": Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(2, 4, 2, 4); break;
                    case "display": // display <w> <h>
                        var dm = new DEVMODE(); dm.size = (short)Marshal.SizeOf(typeof(DEVMODE)); EnumDisplaySettings(null, -1, ref dm);
                        dm.width = int.Parse(c[1]); dm.height = int.Parse(c[2]); dm.fields = 0x80000 | 0x100000; answer = ChangeDisplaySettings(ref dm, 0).ToString(); break;
                    case "scale": // scale <steps above 100 %>: 1 is 125 %, 2 is 150 %, as Settings > Display sets it
                        answer = SystemParametersInfo(0x9F, int.Parse(c[1]), IntPtr.Zero, 1).ToString(); break;
                    case "taskbar": // taskbar off|on
                        answer = ShowWindow(FindWindow("Shell_TrayWnd", null), c[1] == "off" ? 0 : 5).ToString(); break;
                    case "activate": // activate <application id> <arguments>
                        answer = ((IActivate)new Activate()).ActivateApplication(c[1], c.Length > 2 ? c[2] : "", 0, out uint pid).ToString("x") + " " + pid; break;
                    case "identity": // identity <process name>: its package, or none
                        answer = "none"; foreach (var one in System.Diagnostics.Process.GetProcessesByName(c[1])) { int n = 256; var full = new System.Text.StringBuilder(n); if (GetPackageFullName(one.Handle, ref n, full) == 0) answer = full.ToString(); }
                        break;
                    case "move": Go(int.Parse(c[1]), int.Parse(c[2])); break;
                    case "drag": // drag <x> <y> <to x> <to y>
                        Go(int.Parse(c[1]), int.Parse(c[2])); Mouse(2); Go(int.Parse(c[3]), int.Parse(c[4])); Mouse(4); break;
                    case "wheel": // wheel <notches>: up when positive
                        SendInput(1, new[] { new INPUT { type = 0, mi = new MOUSEINPUT { flags = 0x0800, data = unchecked((uint)(120 * int.Parse(c[1]))) } } }, Marshal.SizeOf(typeof(INPUT))); break;
                    case "clip": // clip [file]: what is in the clipboard, a picture into the file
                        string held = "nothing"; var look = new Thread(() =>
                        {
                            try
                            {
                                if (Clipboard.ContainsText()) held = "text\t" + Clipboard.GetText().Replace("\r", "").Replace("\n", "\\n");
                                else if (Clipboard.ContainsImage()) using (var picture = Clipboard.GetImage()) { held = "picture\t" + picture.Width + "\t" + picture.Height + "\t" + string.Join(",", Clipboard.GetDataObject().GetFormats(false)); if (c.Length > 1) picture.Save(c[1]); }
                            }
                            catch (Exception e) { held = "error " + e.Message; }
                        });
                        look.SetApartmentState(ApartmentState.STA); look.Start(); look.Join(); answer = held; break;
                    case "keys": SendKeys.SendWait(Regex.Unescape(c[1])); break; // other alphabets come as \uXXXX
                    case "find": // find <ms> <window> <name> [type]
                        var until = DateTime.Now.AddMilliseconds(int.Parse(c[1])); answer = "none";
                        while (DateTime.Now < until && answer == "none")
                        {
                            var w = c[2] == "" ? AutomationElement.RootElement : Window(c[2]);
                            // A window that closes while it is looked through ends that look, never the search.
                            AutomationElementCollection seen = null; try { seen = w?.FindAll(TreeScope.Descendants, Condition.TrueCondition); } catch (Exception) { }
                            if (seen != null)
                                foreach (AutomationElement e in seen)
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
                        var h = new IntPtr(p.Current.NativeWindowHandle); ShowWindow(h, 9); MoveWindow(h, int.Parse(c[2]), int.Parse(c[3]), int.Parse(c[4]), int.Parse(c[5]), true); 
                        // To the front of all others, which Windows does not let one program do for another by asking alone.
                        SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x43); SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x43); SetForegroundWindow(h); break;
                    case "close": // close <window>, as its own cross does
                        var shut = Window(c[1]); if (shut == null) { answer = "none"; break; }
                        ((WindowPattern)shut.GetCurrentPattern(WindowPattern.Pattern)).Close(); break;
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
