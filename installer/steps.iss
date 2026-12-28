; SnapApp Steps Recorder for Windows, the app from snapapp.im: installs for the current user only, so it never asks for an administrator.
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#define Exe "SnapApp Steps Recorder.exe"
[Setup]
AppId={{5B1F6C0E-7D2A-4E5B-9C43-534E41505354}
AppName=SnapApp Steps Recorder
AppVersion={#AppVersion}
AppVerName=SnapApp Steps Recorder
AppPublisher=O-mega Enterprise, Inc.
AppPublisherURL=https://snapapp.im
AppSupportURL=https://snapapp.im/steps-recorder-windows
VersionInfoVersion={#AppVersion}
VersionInfoCompany=O-mega Enterprise, Inc.
VersionInfoProductName=SnapApp Steps Recorder
PrivilegesRequired=lowest
; Why 64-bit: scripts/installer.ps1. The app itself runs on 64-bit Windows alone, on x64 and Arm.
SetupArchitecture=x64
DefaultDirName={localappdata}\Programs\SnapApp Steps Recorder
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
DisableWelcomePage=yes
MinVersion=10.0.17763
OutputDir=..\out
OutputBaseFilename=SnapApp-Steps-Recorder-Setup-{#AppVersion}
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\{#Exe}
UninstallDisplayName=SnapApp Steps Recorder
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=no

[Files]
Source: "..\out\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\SnapApp Steps Recorder"; Filename: "{app}\{#Exe}"; Comment: "Turns your clicks into a numbered guide with pictures"

[Run]
Filename: "{app}\{#Exe}"; Flags: nowait; Check: not WizardSilent

[UninstallRun]
Filename: "{app}\{#Exe}"; Parameters: "--quit"; RunOnceId: "Quit"; Flags: runhidden

[Code]
function HasWebView: Boolean;
var
  Version: String;
begin
  Result := (RegQueryStringValue(HKLM32, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version)
    or RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version))
    and (Version <> '') and (Version <> '0.0.0.0');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Result := '';
  if FileExists(ExpandConstant('{app}\{#Exe}')) then
    Exec(ExpandConstant('{app}\{#Exe}'), '--quit', '', SW_HIDE, ewWaitUntilTerminated, Code);
  { Windows 11 has WebView2, and Windows 10 gets it with Microsoft Edge. Where it is missing, Microsoft's own small installer brings it. }
  if not HasWebView then
    try
      DownloadTemporaryFile('https://go.microsoft.com/fwlink/p/?LinkId=2124703', 'MicrosoftEdgeWebview2Setup.exe', '', nil);
      Exec(ExpandConstant('{tmp}\MicrosoftEdgeWebview2Setup.exe'), '/silent /install', '', SW_HIDE, ewWaitUntilTerminated, Code);
    except
      Log('WebView2 could not be fetched: ' + GetExceptionMessage);
    end;
end;
