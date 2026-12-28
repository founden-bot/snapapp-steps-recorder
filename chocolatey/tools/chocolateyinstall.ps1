$ErrorActionPreference = 'Stop'

$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  softwareName   = 'SnapApp Steps Recorder*'
  fileType       = 'exe'
  url            = 'https://github.com/founden-bot/snapapp-steps-recorder/releases/download/v1.0.2/SnapApp-Steps-Recorder-Setup-1.0.2.exe'
  checksum       = '2c7f5886f01a317ffe8a5eccdde93aeb2e01068ddd0bcbd0efbab6d41da55d86'
  checksumType   = 'sha256'
  silentArgs     = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-'
  validExitCodes = @(0)
}

Install-ChocolateyPackage @packageArgs
