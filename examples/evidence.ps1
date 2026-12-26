# 左クリックのたびに、画面の画像と、押した場所の名前と、日時を残します。終わるときは Ctrl + C を押します。
#   powershell -ExecutionPolicy Bypass -File .\evidence.ps1 -Out TC-012
# Windows PowerShell 5.1 用。日本語を含むので、このファイルは「UTF-8（BOM付き）」で保存してください。
param([string]$Out = "evidence_$(Get-Date -Format yyyyMMdd_HHmmss)")

Add-Type -AssemblyName System.Windows.Forms, System.Drawing, UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type @'
using System.Runtime.InteropServices;
public static class Mouse {
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[void][Mouse]::SetProcessDPIAware()   # 表示倍率が125%や150%でも、画像と座標がずれないように

$folder = (New-Item $Out -ItemType Directory -Force).FullName
$list = Join-Path $folder 'steps.csv'
$uia = [System.Windows.Automation.AutomationElement]

# EdgeやChromeは、だれかが聞くまで部品の名前を用意しない。始める前に一度、開いているウィンドウに聞いておく。
foreach ($window in $uia::RootElement.FindAll('Children', [System.Windows.Automation.Condition]::TrueCondition)) {
    try { [void]$window.FindFirst('Descendants', (New-Object System.Windows.Automation.PropertyCondition($uia::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document))) } catch { }
}

"記録中です。画像の保存先: $folder"
$n = 0; $was = $false
while ($true) {
    $down = [Mouse]::GetAsyncKeyState(1) -lt 0
    if ($down -and -not $was) {
        $n++; $at = [System.Windows.Forms.Cursor]::Position; $when = Get-Date

        # 1. 先に画像を撮る。画面が変わるのはボタンを離したあとなので、押した瞬間なら「押す前の画面」が残る。
        $area = [System.Windows.Forms.Screen]::FromPoint($at).Bounds
        $picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
        $draw = [System.Drawing.Graphics]::FromImage($picture)
        $draw.CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
        $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Red), 4
        $draw.DrawEllipse($pen, $at.X - $area.X - 28, $at.Y - $area.Y - 28, 56, 56)
        $file = '{0:000}.png' -f $n
        $picture.Save((Join-Path $folder $file)); $pen.Dispose(); $draw.Dispose(); $picture.Dispose()

        # 2. 押した場所の名前を、UI Automationに聞く。
        $name = ''; $kind = ''
        try { $part = $uia::FromPoint((New-Object System.Windows.Point $at.X, $at.Y)).Current; $name = $part.Name; $kind = $part.LocalizedControlType } catch { }

        [pscustomobject]@{ '番号' = $n; '日時' = $when.ToString('yyyy-MM-dd HH:mm:ss'); '押した場所' = $name; '種類' = $kind; '画像' = $file } |
            Export-Csv $list -Append -NoTypeInformation -Encoding UTF8
        "$n $name"
    }
    $was = $down
    Start-Sleep -Milliseconds 10
}
