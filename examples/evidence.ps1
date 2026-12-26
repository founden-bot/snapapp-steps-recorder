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

# その場所にある部品の名前を、UI Automationに聞く。
function Get-Part($at) {
    try { $part = $uia::FromPoint((New-Object System.Windows.Point $at.X, $at.Y)).Current; @{ Name = $part.Name; Kind = $part.LocalizedControlType } }
    catch { @{ Name = ''; Kind = '' } }
}

"記録中です。画像の保存先: $folder"
$n = 0; $was = $false; $rest = $null; $part = $null; $asked = Get-Date
while ($true) {
    $state = [Mouse]::GetAsyncKeyState(1); $down = $state -lt 0
    $at = [System.Windows.Forms.Cursor]::Position
    if (-not $was -and ($down -or ($state -band 1))) {   # 下位ビットは「前回から今までに押された」。聞いている間の速いクリックも拾う
        $n++; $when = Get-Date
        if ($at -ne $rest) { $part = $null }

        # 1. 画面を写す。画面が変わるのはボタンを離したあとなので、押した瞬間なら「押す前の画面」が残る。
        $area = [System.Windows.Forms.Screen]::FromPoint($at).Bounds
        $picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
        $draw = [System.Drawing.Graphics]::FromImage($picture)
        $draw.CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)

        # 2. 名前は、押す前に聞いておいたものを使う。押したあとに聞くと、画面が切り替わり、別の部品の名前になることがある。
        if ($null -eq $part) { $part = Get-Part $at }

        # 3. 時間のかかる保存は最後。
        $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Red), 4
        $draw.DrawEllipse($pen, $at.X - $area.X - 28, $at.Y - $area.Y - 28, 56, 56)
        $file = '{0:000}.png' -f $n
        $picture.Save((Join-Path $folder $file)); $pen.Dispose(); $draw.Dispose(); $picture.Dispose()
        [pscustomobject]@{ '番号' = $n; '日時' = $when.ToString('yyyy-MM-dd HH:mm:ss'); '押した場所' = $part.Name; '種類' = $part.Kind; '画像' = $file } |
            Export-Csv $list -Append -NoTypeInformation -Encoding UTF8
        "$n $($part.Name)"
        $rest = $null
    }
    elseif (-not $down) {
        # マウスが止まっている間、0.1秒ごとに聞き直す。EdgeやChromeの最初の答えは「だいたいこの辺り」で、正しい答えは次に聞いたときに返る。
        if ($at -ne $rest) { $rest = $at; $part = $null; $asked = Get-Date }
        elseif (((Get-Date) - $asked).TotalMilliseconds -ge 100 -or $null -eq $part) { $part = Get-Part $at; $asked = Get-Date }
    }
    $was = $down
    Start-Sleep -Milliseconds 10
}
