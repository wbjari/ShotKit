# Shotkit

Een eigen CleanShot-achtige screenshot-tool voor **Raycast op macOS én Windows**.

Het project bestaat uit twee delen:

| Deel | Map | Wat het doet |
| --- | --- | --- |
| Raycast-extensie | `extension/` | Screenshots (gebied, venster, scherm), OCR, schermopname/GIF, geschiedenis, beautify, upload, bureaubladiconen verbergen |
| Companion-app (Tauri) | `companion/` | Annotatie-editor, zwevende preview na een screenshot, screenshots vastpinnen op je scherm |

De extensie werkt ook zonder de companion-app; annoteren, preview en pinnen hebben de app wel nodig.

## Raycast-commando's

| Commando | macOS | Windows |
| --- | --- | --- |
| Capture Area | `screencapture -i` | Windows-knipoverlay (`ms-screenclip:`) |
| Capture Window | `screencapture -i -W` (klik op venster) | Voorgrondvenster na het sluiten van Raycast |
| Capture Fullscreen | Hoofdscherm | Scherm waar de muis op staat |
| Capture Text (OCR) | Vision-framework | `Windows.Media.Ocr` |
| Capture History | Grid met kopiëren, openen, annoteren, pinnen, beautify, OCR, uploaden, verwijderen | idem |
| Record Screen (Video/GIF) | `screencapture -v` (nogmaals uitvoeren = stoppen) | ffmpeg `gdigrab` (nogmaals uitvoeren = stoppen) |
| Annotate / Pin / Beautify / Upload Last | laatste capture | idem |
| Toggle Desktop Icons | Finder `CreateDesktop` | Explorer "Bureaubladpictogrammen weergeven" |

Tip: geef in Raycast de capture-commando's een sneltoets (bijv. `Ctrl+Shift+4` / `⌘⇧4`) en een alias.

## Installatie

### Vereisten

- Raycast 2.x (macOS of Windows)
- Node.js 22.22.2+
- ffmpeg voor GIF's (beide) en voor schermopname op Windows
  - Windows: `winget install Gyan.FFmpeg`
  - macOS: `brew install ffmpeg`
- Voor het bouwen van de companion-app: Rust (`rustup`) en op Windows de Visual Studio C++ Build Tools, op macOS Xcode Command Line Tools

### Extensie

```powershell
cd extension
npm install
npm run dev
```

`npm run dev` laadt de extensie in Raycast (onder *Development*). Na het stoppen blijft de extensie beschikbaar.

### Companion-app

```powershell
cd companion
npm install
npm run build
```

- **Windows:** de installer staat daarna in `companion/src-tauri/target/release/bundle/nsis/`. Hij installeert in `C:\Program Files\Shotkit Companion\` (vraagt om beheerdersrechten), waar de extensie hem automatisch vindt. Niet in `%LOCALAPPDATA%`: Raycast voor Windows is een packaged app en ziet mappen die andere apps daar aanmaken niet betrouwbaar.
- **macOS:** sleep `Shotkit Companion.app` uit `companion/src-tauri/target/release/bundle/macos/` naar `/Applications`.

Staat de app ergens anders, vul dan in de extensie-voorkeuren **Companion App** in.

### Rechten op macOS

Geef Raycast toegang tot **Schermopname** (Systeeminstellingen → Privacy en beveiliging → Schermopname), anders bevatten screenshots alleen je bureaublad.

## Annotatie-editor

Sneltoetsen: `V` selecteren/verplaatsen · `A` pijl · `R` rechthoek · `O` ellips · `L` lijn · `P` pen · `H` markeerstift · `T` tekst · `N` nummer · `B` pixelate · `C` bijsnijden · `1/2/3` dikte · `Shift` rechte hoeken/vierkant · `Ctrl/⌘+Z` ongedaan maken · `Ctrl/⌘+C` kopiëren · `Ctrl/⌘+S` opslaan en sluiten · `Ctrl/⌘+Shift+S` opslaan als kopie · `Delete` geselecteerde vorm verwijderen · dubbelklik op tekst om te bewerken.

Vastgepinde screenshot: slepen om te verplaatsen, scrollen voor transparantie, `Ctrl/⌘ + scrollen` om te zoomen, dubbelklik of `Esc` om te sluiten.

## Uploaden

Kies in de voorkeuren een provider:

- **S3-compatibel** (AWS S3, Cloudflare R2, MinIO, …): endpoint, regio, bucket, keys en de publieke basis-URL.
- **Eigen HTTP-endpoint**: multipart POST; geef desgewenst het JSON-pad naar de link op (bijv. `data.link`).

## Bekende beperkingen

- Windows *Capture Area* gebruikt de knipoverlay van Windows; die kopieert het resultaat ook zelf naar het klembord.
- Windows-opname neemt het hele virtuele bureaublad op (alle schermen) — nog geen gebied-selectie.
- Scrolling capture en "drag & drop" vanuit de preview zitten er (nog) niet in.
- De macOS-paden zijn geschreven maar nog niet op een Mac getest.
