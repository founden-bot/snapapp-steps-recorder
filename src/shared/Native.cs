using System;
using System.Runtime.InteropServices;

namespace SnapAppWindows
{
    /// <summary>The parts of Windows the recorder calls directly.</summary>
    internal static class Native
    {
        [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
        [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; public int Width => Right - Left; public int Height => Bottom - Top; }
        [StructLayout(LayoutKind.Sequential)] public struct MSLLHOOKSTRUCT { public POINT pt; public uint mouseData, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public POINT pt; }
        [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor, rcWork; public uint dwFlags; }

        public const int WH_MOUSE_LL = 14, WM_MOUSEMOVE = 0x200, WM_LBUTTONDOWN = 0x201, WM_RBUTTONDOWN = 0x204, WM_QUIT = 0x12;
        public const int WS_EX_TOPMOST = 0x8, WS_EX_TOOLWINDOW = 0x80, WS_EX_NOACTIVATE = 0x08000000;
        public const uint GA_ROOT = 2, SRCCOPY = 0x00CC0020, CAPTUREBLT = 0x40000000, WDA_EXCLUDEFROMCAPTURE = 0x11;

        public delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);
        [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr module, uint thread);
        [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr hook);
        [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string name);
        [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] public static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
        [DllImport("user32.dll")] public static extern IntPtr DispatchMessage(ref MSG msg);
        [DllImport("user32.dll")] public static extern bool PostThreadMessage(uint thread, uint msg, IntPtr w, IntPtr l);

        [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
        [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd, System.Text.StringBuilder text, int max);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hwnd, System.Text.StringBuilder text, int max);
        [DllImport("user32.dll")] public static extern uint GetDoubleClickTime();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
        [DllImport("user32.dll")] public static extern bool SetWindowDisplayAffinity(IntPtr hwnd, uint affinity);
        [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        [DllImport("user32.dll")] public static extern IntPtr MonitorFromPoint(POINT p, uint flags);
        [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);
        [DllImport("shcore.dll")] public static extern int GetDpiForMonitor(IntPtr monitor, int type, out uint x, out uint y);

        [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr hwnd);
        [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr hwnd, IntPtr dc);
        [DllImport("gdi32.dll")] public static extern bool BitBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int fromX, int fromY, uint how);

        [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
        [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern bool QueryFullProcessImageName(IntPtr process, int flags, System.Text.StringBuilder text, ref int size);
        [DllImport("advapi32.dll")] private static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
        [DllImport("advapi32.dll")] private static extern bool GetTokenInformation(IntPtr token, int kind, out int value, int size, out int needed);

        public static string PathOf(uint pid)
        {
            var process = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION: works across x64/Arm64 and Store sandboxes
            if (process == IntPtr.Zero) return null;
            try
            {
                var text = new System.Text.StringBuilder(1024); int size = text.Capacity;
                return QueryFullProcessImageName(process, 0, text, ref size) ? text.ToString() : null;
            }
            finally { CloseHandle(process); }
        }

        public static MONITORINFO MonitorAt(POINT p, out double scale)
        {
            var monitor = MonitorFromPoint(p, 2);
            var info = new MONITORINFO { cbSize = Marshal.SizeOf(typeof(MONITORINFO)) };
            GetMonitorInfo(monitor, ref info);
            scale = GetDpiForMonitor(monitor, 0, out var x, out _) == 0 && x > 0 ? x / 96.0 : 1;
            return info;
        }

        private delegate bool EnumProc(IntPtr hwnd, IntPtr extra);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc each, IntPtr extra);
        [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr parent, EnumProc each, IntPtr extra);
        [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);

        /// <summary>The visible windows of other programs that show web pages: the page itself where it has a window of its own, else the whole window.</summary>
        public static System.Collections.Generic.List<IntPtr> PageWindows()
        {
            var found = new System.Collections.Generic.List<IntPtr>();
            uint self = (uint)System.Diagnostics.Process.GetCurrentProcess().Id;
            EnumWindows((top, _) =>
            {
                if (!IsWindowVisible(top)) return true;
                GetWindowThreadProcessId(top, out uint pid);
                if (pid == self) return true;
                int before = found.Count;
                EnumChildWindows(top, (child, __) => { if (IsWindowVisible(child) && ClassOf(child) == "Chrome_RenderWidgetHostHWND") found.Add(child); return true; }, IntPtr.Zero);
                var kind = ClassOf(top);
                if (kind.StartsWith("Chrome_WidgetWin_") || kind == "MozillaWindowClass") { if (found.Count == before) found.Add(top); }
                return found.Count < 24;
            }, IntPtr.Zero);
            return found;
        }

        public static string ClassOf(IntPtr hwnd) { var s = new System.Text.StringBuilder(256); GetClassName(hwnd, s, 256); return s.ToString(); }
        public static string TitleOf(IntPtr hwnd) { var s = new System.Text.StringBuilder(512); GetWindowText(hwnd, s, 512); return s.ToString(); }

        /// <summary>Whether a program runs as administrator. Windows keeps its clicks from every program that does not.</summary>
        public static bool RunsAsAdministrator(uint pid)
        {
            var process = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
            if (process == IntPtr.Zero) return false;
            try
            {
                if (!OpenProcessToken(process, 8, out var token)) return true; // refused: it stands above this program
                try { return GetTokenInformation(token, 20, out int elevated, 4, out _) && elevated != 0; }
                finally { CloseHandle(token); }
            }
            finally { CloseHandle(process); }
        }
    }
}
