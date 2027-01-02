# SnapApp Steps Recorder for Windows

Go through a task once on Windows 10 or 11 and get a numbered, screenshot-annotated how-to guide. The job Microsoft's built-in **Steps Recorder (`psr.exe`)** did, which [Microsoft has deprecated and will remove](https://support.microsoft.com/en-us/windows/apps/steps-recorder-deprecation).

![SnapApp Steps Recorder for Windows showing a recorded guide with numbered clicks and export options](https://raw.githubusercontent.com/founden-bot/snapapp-steps-recorder/main/docs/steps-recorder-windows.png)

## Install

- **Direct installer (2.3 MB, x64 & Arm64, no admin required)**: [latest GitHub release](https://github.com/founden-bot/snapapp-steps-recorder/releases/latest) or [snapapp.im/steps-recorder-windows](https://snapapp.im/steps-recorder-windows)
- **Chocolatey**, for one PC or many: `choco install snapapp-steps-recorder`
- **Scoop**:
  ```powershell
  scoop bucket add snapapp https://github.com/founden-bot/snapapp-steps-recorder
  scoop install snapapp/snapapp-steps-recorder
  ```
- **No-install browser version (locked-down work PCs)**: [snapapp.im/steps-recorder](https://snapapp.im/steps-recorder) (Edge, Chrome, Firefox)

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
| Price | Being removed | Free | $22-$25 a month for one person, billed yearly | Free up to 10 steps; $19.99 once for one person, $299 once for an organisation |

## For help desks and IT

Does your help page tell people to open `psr.exe` and send you the file? They can use the [browser recorder](https://snapapp.im/steps-recorder) instead: nothing to install, no account, and free for guides of up to 10 steps. There is [text for your help page](https://snapapp.im/steps-recorder-for-help-desks) to paste.

For your own staff, install the Windows program from your deployment tool, in the user's session, without administrator rights:

```powershell
choco install snapapp-steps-recorder -y
# or
SnapApp-Steps-Recorder-Setup-1.0.2.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-
```

What it costs for people who make guides, at list prices on each maker's own page on December 27, 2026, without tax:

| Tool | 1 person | 5 people | 25 people | How you pay |
| :--- | ---: | ---: | ---: | :--- |
| StepForge | $0 | $0 | $0 | Free, open source |
| **SnapApp Steps Recorder** | $19.99 | $79 | $299 | Once. 35% off through Jan 15, 2027 (SNAPAPP2027 / SNAPAPP2027TEAM) |
| Stepsmith | $79 | $645 | $3,225 | Once, one PC per seat |
| Folge, business licence | $155 | $775 | $3,875 | Once |
| Tango | $264 | $900 | $4,500 | Every year |
| Scribe | $300 | $780 | $3,900 | Every year |
| FlowShare Professional | $528 | $2,640 | $13,200 | Every year |

The $299 is one licence for a whole organisation, on Windows, on Mac and in the browser. [Buy for 5 people, 10 people or everyone](https://snapapp.im/steps-recorder-for-help-desks): by card, with an invoice that carries your company name and tax ID, and one key by email.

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

## Pro & Team Licenses (One-Time, Zero Renewals)

- **Try in your browser first (zero install, zero uploads):** [snapapp.im/steps-recorder](https://snapapp.im/steps-recorder)
- **Solo Pro:** $1.99/mo, $9.99/yr, or $19.99 lifetime ($12.99 once with code `SNAPAPP2027` through Jan 15, 2027) at [snapapp.im/pro](https://snapapp.im/pro) (unlocks unlimited steps, unbranded PDF/Word/HTML exports, and covers Windows, Mac, browser extensions, and VS Code/Cursor).
- **Team Lifetime Packs:** 5 seats for $51.35 once ($79 regular) or Unlimited seats for $194.35 once ($299 regular) with code `SNAPAPP2027TEAM` through Jan 15, 2027 at [snapapp.im/teams](https://snapapp.im/teams).

## Zero-Upload Legacy File Openers (Included With One SnapApp Pro License)

The same [SnapApp Pro Lifetime license](https://snapapp.im/pricing#buy) also removes batch and folder limits across four 100% local browser openers (nothing uploaded, works on Windows, Mac, Linux, and iPad):

- **Microsoft Access (`.mdb`, `.accdb`)**: [snapapp.im/open-mdb-file](https://snapapp.im/open-mdb-file) (export multi-sheet Excel `.xlsx`, CSV, SQL; [52-file benchmark](https://snapapp.im/blog/open-mdb-accdb-files-without-access))
- **Microsoft Visio (`.vsd`, `.vsdx`)**: [snapapp.im/open-vsd-file](https://snapapp.im/open-vsd-file) (export searchable PDF, SVG, PowerPoint `.pptx`; [46-file benchmark](https://snapapp.im/blog/open-vsd-vsdx-files-without-visio))
- **WordPerfect (`.wpd`) & MS Works (`.wps`)**: [snapapp.im/open-wpd-file](https://snapapp.im/open-wpd-file) (WebAssembly local reader, export PDF or Word `.docx`; [42-file benchmark](https://snapapp.im/blog/open-wpd-wps-files-without-wordperfect))
- **Microsoft Publisher (`.pub`, retired Oct 2026)**: [snapapp.im/open-pub-file](https://snapapp.im/open-pub-file) (export PDF or PowerPoint `.pptx`; [51-file benchmark](https://snapapp.im/blog/open-pub-file-without-publisher-tested))
## Partner & Creator Program (30% Commission, 60-Day Cookie)

Recommend SnapApp in a blog post, YouTube walkthrough, newsletter, or team guide and earn **30% on every website purchase** (60-day cookie, instant self-serve link, $25 minimum payout) across SnapApp Pro, Mac Team Packs (up to $89.70 per 25-Mac pack), Store Pictures, and SnapApp Annotate SDK (up to $447 per Enterprise license).

- Join in 30 seconds: https://snapapp.im/creators
- Jan 1 to Jan 15, 2027 New Year Offer: **35% off SnapApp Pro Lifetime ($12.99, code `SNAPAPP2027`)** at https://snapapp.im/pricing and **35% off Mac Team Packs (code `SNAPAPP2027TEAM`)** at https://snapapp.im/teams
