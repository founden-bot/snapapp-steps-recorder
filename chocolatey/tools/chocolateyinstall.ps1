$ErrorActionPreference = 'Stop'

$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  fileType       = 'exe'
  url            = 'https://github.com/founden-bot/snapapp-steps-recorder/releases/download/v1.0.0/SnapApp-Steps-Recorder-Setup-1.0.0.exe'
  checksum       = '051728168be0a40bb8355ad3a094924a8d6aa56f01684d7c061a3d89f63e323f'
  checksumType   = 'sha256'
  silentArgs     = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-'
  validExitCodes = @(0)
}

Install-ChocolateyPackage @packageArgs
