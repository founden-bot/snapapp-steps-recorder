# SnapApp Steps Recorder for Windows

Go through a task once, and get a numbered guide with a picture of every step. The job Windows' own Steps Recorder (`psr.exe`) did, which [Microsoft has deprecated and will remove](https://support.microsoft.com/en-us/windows/apps/steps-recorder-deprecation).

**Download**: [snapapp.im/steps-recorder-windows](https://snapapp.im/steps-recorder-windows) or the [latest release](https://github.com/founden-bot/snapapp-steps-recorder/releases/latest). Windows 10 (1809) or later and Windows 11, on x64 and Arm. No administrator, no account.

**Install with Scoop**:

```powershell
scoop bucket add snapapp https://github.com/founden-bot/snapapp-steps-recorder
scoop install snapapp/snapapp-steps-recorder
```

- **Every click, in any program**: a picture of the screen from just before the click, with a frame around what you clicked.
- **The words are written for you**: *Click “Save as”*, *Tick “Breakfast included”*, *Right-click “Rates 2027.txt”*. Change any line.
- **Cover what is private** before you send it. The cover becomes part of the picture.
- **Save as PDF, Word or one web page**, or copy the whole guide.
- **Free up to 10 steps a guide**, as many guides as you like. Longer guides come with SnapApp Pro, paid once.

Nothing is uploaded: guides and pictures stay on your PC, and the keys you press are never recorded.

## The source

The source is public so that anyone can check what the recorder watches.

- `src/Recorder.cs` watches the mouse while a recording runs, and only then, and takes the picture. There is no keyboard hook anywhere in the app.
- `src/Eyes.cs` asks Windows' accessibility service (UI Automation) for the name of what is under the pointer. It reads names, never the text inside a field.
- `src/Updater.cs` asks snapapp.im once a day for a newer version and installs only one signed with SnapApp's release key.
- `web/` is the guide page, shown by the WebView2 that is part of Windows. It is the same page as in SnapApp's browser extension.
- `tests/live.mjs` records a real task in Notepad, File Explorer and Microsoft Edge on Windows Server (x64) and Windows 11 (Arm64), and checks every step and file.

**Build**: run the `build` workflow, or `dotnet build src/SnapAppSteps.csproj -c Release -o out/app` on Windows.

Copyright O-mega Enterprise, Inc. All rights reserved.
