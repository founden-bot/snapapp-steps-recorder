# SnapApp Steps Recorder for Windows

Go through a task once on Windows 10 or 11 and get a numbered, screenshot-annotated how-to guide. The job Microsoft's built-in **Steps Recorder (`psr.exe`)** did, which [Microsoft has deprecated and will remove](https://support.microsoft.com/en-us/windows/apps/steps-recorder-deprecation).

![SnapApp Steps Recorder for Windows showing a recorded guide with numbered clicks and export options](https://raw.githubusercontent.com/founden-bot/snapapp-steps-recorder/main/docs/steps-recorder-windows.png)

## Install

- **Direct installer (2.3 MB, x64 & Arm64, no admin required)**: [latest GitHub release](https://github.com/founden-bot/snapapp-steps-recorder/releases/latest) or [snapapp.im/steps-recorder-windows](https://snapapp.im/steps-recorder-windows)
- **Scoop**:
  ```powershell
  scoop bucket add snapapp https://github.com/founden-bot/snapapp-steps-recorder
  scoop install snapapp/snapapp-steps-recorder
  ```
- **No-install browser version (locked-down work PCs)**: [snapapp.im/steps-recorder](https://snapapp.im/steps-recorder) (Edge, Chrome, Firefox)
- **Firefox Add-on (local browser step recorder)**: [SnapApp: Steps Recorder & Guide Maker on Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/snapapp-steps-recorder/)

Works on Windows 10 (1809+) and Windows 11 (x64 and Arm64), in 22 languages. No administrator privileges, no account, and nothing is uploaded.

## How it compares to `psr.exe` and other replacements

| Feature | Windows `psr.exe` (Deprecated) | Microsoft Snipping Tool | Cloud SOP Tools (Scribe / Tango) | SnapApp Steps Recorder |
| :--- | :--- | :--- | :--- | :--- |
| Output format | `.mht` (ZIP/HTML) | Screenshots and video | Cloud links (PDF on paid plans) | Local PDF, Word (`.docx`), single HTML, clipboard |
| Click-to-step capture | Yes | No | Yes (desktop programs on paid plans) | Yes (UI Automation button names) |
| Offline / zero upload | Yes | Yes | No (uploads screens) | Yes (100% local, no account) |
| Keyboard logging | None | N/A | Varies | **None (no keyboard hook)** |
| Built-in redaction | No | On screenshots | Paid tier | Yes (baked into exported images) |
| Works without admin rights | Built-in | Built-in | Browser extension | Yes (per-user `%LOCALAPPDATA%` install) |
| Price | Being removed | Free | $22-$25 a month for one person, billed yearly | Free up to 10 steps; Pro one-time ($19.99) |

## What it does

- **Every click, in any Windows program**: captures a screenshot from just before the click with a frame around what you clicked (File Explorer, Excel, Edge, Notepad, native dialogs).
- **Automatic step text via UI Automation**: writes lines like *Click "Save as"*, *Tick "Breakfast included"*, or *Right-click "Rates 2027.txt"*. Edit or delete any step.
- **Local redaction**: drag over private details before exporting. The cover is flattened into the saved image.
- **Export anywhere**: save as PDF, Word (`.docx`), or a single self-contained HTML file, or copy the guide straight into email or a ticket.
- **Free up to 10 steps per guide**, as many guides as you like. Unlimited guide length comes with SnapApp Pro (one-time license, also covers SnapApp for Mac and browser extensions).

## Verify what the app watches

The full source is published here so IT teams and individual users can audit what the recorder touches:

- `src/Recorder.cs`: installs a low-level mouse hook (`WH_MOUSE_LL`) only while recording is active, and unhooks immediately on Stop. There is **no keyboard hook** anywhere in the app.
- `src/Eyes.cs`: queries Windows UI Automation for the control name and bounding box under the pointer. It reads control labels, never text typed into fields.
- `src/shared/Updater.cs`: checks `snapapp.im/download/steps-recorder-windows.json` once a day and installs only updates verified against SnapApp's RSA-SHA256 release key.
- `web/`: the local guide editor rendered in Windows' built-in WebView2 runtime.
- `tests/live.mjs`: end-to-end automated Windows test recording real clicks across Notepad, File Explorer, and Microsoft Edge on both `windows-2025` (x64) and `windows-11-arm` (Arm64).

## Build from source

Run the GitHub Actions `build` workflow, or on Windows:

```powershell
dotnet build src/SnapAppSteps.csproj -c Release -o out/app
```

Copyright O-mega Enterprise, Inc. All rights reserved.


## Regulated Teams & IT Security Review (Zero Cloud Uploads, Zero Keylogger)

Built for compliance, HR, legal, finance, healthcare (HIPAA/PHI), and customer-support teams preparing January 2027 SOPs and audit documentation without uploading screens to hosted tools like Scribe or Tango:

- **Compliance & Regulated Teams Hub:** [snapapp.im/compliance-screenshots](https://snapapp.im/compliance-screenshots?utm_source=github&utm_medium=readme&utm_campaign=steps-compliance)
- **IT Security Architecture & 1-Click Vendor Review PDF:** [snapapp.im/security](https://snapapp.im/security?utm_source=github&utm_medium=readme&utm_campaign=steps-compliance)
- **Local PDF/PNG Leak Scanner CLI:** [tools/redaction-leak-check](https://github.com/founden-bot/snapapp/tree/main/tools/redaction-leak-check)
