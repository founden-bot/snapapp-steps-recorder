# installer.ps1 <script.iss> <version>: packs out/app as the installer people download, with one known Inno Setup.
# 64-bit (SetupArchitecture=x64 in the .iss): of about 70 virus scanners 3 or 4 wrongly object to the same app in a 32-bit
# installer and 1 in this one, and Uptodown turned the 32-bit one down for it (measured Dec 28 2026; uncompressed is worse).
param([Parameter(Mandatory)] [string] $script, [Parameter(Mandatory)] [string] $version)
$ErrorActionPreference = 'Stop'
$inno = '7.1.1'; $sha = '8a5a6711c3766a6e5fb74f280ba0e3551e719ce94538d901fdbd1f8f9920b3f0'
$at = Join-Path ([IO.Path]::GetTempPath()) "inno-$inno"; $file = "$at.exe"
if (-not (Test-Path "$at\ISCC.exe")) {
  Invoke-WebRequest "https://github.com/jrsoftware/issrc/releases/download/is-$($inno -replace '\.','_')/innosetup-$inno-x64.exe" -OutFile $file
  if ((Get-FileHash $file).Hash.ToLower() -ne $sha) { throw 'this is not the Inno Setup we know' }
  Start-Process $file -ArgumentList '/VERYSILENT', '/CURRENTUSER', '/PORTABLE=1', "/DIR=`"$at`"" -Wait
}
& "$at\ISCC.exe" /Q "/DAppVersion=$version" $script
if ($LASTEXITCODE) { exit 1 }
