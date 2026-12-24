$ErrorActionPreference = 'Stop'

$packageArgs = @{
  packageName    = $env:ChocolateyPackageName
  softwareName   = 'SnapApp Steps Recorder*'
  fileType       = 'exe'
  url            = 'https://github.com/founden-bot/snapapp-steps-recorder/releases/download/v1.0.1/SnapApp-Steps-Recorder-Setup-1.0.1.exe'
  checksum       = '2b096528b7c56713e9c25a276abdb1653a3a9a8ba06d418a8782d4ba4fa162f0'
  checksumType   = 'sha256'
  silentArgs     = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-'
  validExitCodes = @(0)
}

Install-ChocolateyPackage @packageArgs
