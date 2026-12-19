# Shotkit

A CleanShot-style screenshot tool for **Raycast on macOS and Windows**.

The project has two parts:

| Part | Folder | What it does |
| --- | --- | --- |
| Raycast extension | `extension/` | Screenshots (area, window, screen), OCR, screen recording/GIF, history, beautify, upload, hiding desktop icons |
| Companion app (Tauri) | `companion/` | Annotation editor, floating preview after a screenshot, pinning screenshots on top of your screen |

The extension also works without the companion app; annotating, the preview and pinning do need the app.

## Raycast commands

| Command | macOS | Windows |
| --- | --- | --- |
| Capture Area | `screencapture -i` | Windows snipping overlay (`ms-screenclip:`) |
| Capture Window | `screencapture -i -W` (click a window) | Foreground window after Raycast closes |
| Capture Fullscreen | Main display | Display under the mouse cursor |
| Capture Text (OCR) | Vision framework | `Windows.Media.Ocr` |
| Capture History | Grid with copy, open, annotate, pin, beautify, OCR, upload, delete | same |
| Record Screen (Video/GIF) | `screencapture -v` (run again to stop) | ffmpeg `gdigrab` (run again to stop) |
| Annotate / Pin / Beautify / Upload Last | last capture | same |
| Toggle Desktop Icons | Finder `CreateDesktop` | Explorer "Show desktop icons" |

Tip: give the capture commands a hotkey in Raycast (e.g. `Ctrl+Shift+4` / `⌘⇧4`) and an alias.

## Installation

Both platforms need Raycast 2.x. The companion app has to be built on the platform it runs on: a Mac build cannot be made on Windows and vice versa.

### Windows

**1. Prerequisites** (PowerShell):

```powershell
winget install Git.Git OpenJS.NodeJS.LTS Gyan.FFmpeg Rustlang.Rustup
winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Then open a new PowerShell window so `git`, `node` and `cargo` are on the path.

**2. Clone the repo:**

```powershell
git clone https://github.com/wbjari/ShotKit.git
cd ShotKit
```

**3. Build and install the companion app:**

```powershell
cd companion
npm install
npm run build
Start-Process ".\src-tauri\target\release\bundle\nsis\Shotkit Companion_0.1.0_x64-setup.exe"
```

The installer asks for administrator rights and installs to `C:\Program Files\Shotkit Companion\`, where the extension finds it automatically. Not to `%LOCALAPPDATA%`: Raycast for Windows is a packaged app and does not reliably see folders other apps create there. For the same reason the extension looks up ffmpeg in the winget package folder itself.

**4. Install the Raycast extension:**

```powershell
cd ..\extension
npm install
npm run dev
```

`npm run dev` loads the extension into Raycast. Stop it afterwards with `Ctrl+C`; the extension stays in Raycast.

**5. Hotkeys:** assign hotkeys to the capture commands in Raycast, for example `Ctrl+Shift+4` for Capture Area.

### macOS

> The macOS code paths are written but not yet tested on a Mac.

**1. Prerequisites** (Terminal):

```bash
xcode-select --install
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"   # only if Homebrew is not installed yet
brew install node ffmpeg
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Then open a new Terminal window so `cargo` is on the path.

**2. Clone the repo:**

```bash
git clone https://github.com/wbjari/ShotKit.git
cd ShotKit
```

**3. Build and install the companion app:**

```bash
cd companion
npm install
npm run build
cp -R "src-tauri/target/release/bundle/macos/Shotkit Companion.app" /Applications/
xattr -dr com.apple.quarantine "/Applications/Shotkit Companion.app"
```

The app is not signed; the `xattr` line keeps Gatekeeper from blocking it.

**4. Install the Raycast extension:**

```bash
cd ../extension
npm install
npm run dev
```

Stop `npm run dev` afterwards with `Ctrl+C`; the extension stays in Raycast.

**5. Permissions and hotkeys:**

- Give Raycast **Screen Recording** access (System Settings → Privacy & Security → Screen Recording) and restart Raycast. Without it, screenshots only contain your desktop wallpaper.
- Assign hotkeys to the capture commands in Raycast, for example `⌘⇧4` for Capture Area. If macOS or CleanShot X already uses those keys, turn them off there first (macOS: System Settings → Keyboard → Keyboard Shortcuts → Screenshots).

### After installing

- Screenshots and recordings are saved to `~/Pictures/Shotkit` by default (Windows: `C:\Users\<name>\Pictures\Shotkit`). Change this with the **Save Directory** preference.
- If the companion app lives somewhere else, set **Companion App** in the extension preferences.
- Updating: `git pull`, then repeat steps 3 and 4.

## Annotation editor

Shortcuts: `V` select/move · `A` arrow · `R` rectangle · `O` ellipse · `L` line · `P` pen · `H` highlighter · `T` text · `N` counter · `B` pixelate · `C` crop · `1/2/3` stroke size · `Shift` straight angles/square · `Ctrl/⌘+Z` undo · `Ctrl/⌘+C` copy · `Ctrl/⌘+S` save and close · `Ctrl/⌘+Shift+S` save as copy · `Delete` remove selected shape · double-click text to edit it.

Pinned screenshot: drag to move, scroll to change opacity, `Ctrl/⌘ + scroll` to zoom, double-click or `Esc` to close.

## Uploading

Pick a provider in the preferences:

- **S3-compatible** (AWS S3, Cloudflare R2, MinIO, …): endpoint, region, bucket, keys and the public base URL.
- **Custom HTTP endpoint**: multipart POST; optionally give the JSON path to the link (e.g. `data.link`).

## Known limitations

- Windows *Capture Area* uses the Windows snipping overlay, which also copies the result to the clipboard by itself.
- Windows recording captures the whole virtual desktop (all displays); there is no area selection yet.
- Scrolling capture and drag & drop from the preview are not implemented yet.
- The macOS code paths are written but not yet tested on a Mac.
