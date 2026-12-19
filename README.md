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

Je hebt in beide gevallen Raycast 2.x nodig. De companion-app moet op het platform zelf gebouwd worden: een Mac-build kan niet op Windows gemaakt worden en andersom.

### Windows

**1. Benodigdheden** (PowerShell):

```powershell
winget install Git.Git OpenJS.NodeJS.LTS Gyan.FFmpeg Rustlang.Rustup
winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Open daarna een nieuw PowerShell-venster, zodat `git`, `node` en `cargo` gevonden worden.

**2. Repo ophalen:**

```powershell
git clone https://github.com/wbjari/ShotKit.git
cd ShotKit
```

**3. Companion-app bouwen en installeren:**

```powershell
cd companion
npm install
npm run build
Start-Process ".\src-tauri\target\release\bundle\nsis\Shotkit Companion_0.1.0_x64-setup.exe"
```

De installer vraagt om beheerdersrechten en installeert in `C:\Program Files\Shotkit Companion\`, waar de extensie hem automatisch vindt. Niet in `%LOCALAPPDATA%`: Raycast voor Windows is een packaged app en ziet mappen die andere apps daar aanmaken niet betrouwbaar. Om dezelfde reden zoekt de extensie ffmpeg zelf op in de winget-pakketmap.

**4. Raycast-extensie installeren:**

```powershell
cd ..\extension
npm install
npm run dev
```

`npm run dev` laadt de extensie in Raycast. Stop het daarna met `Ctrl+C`; de extensie blijft in Raycast staan.

**5. Sneltoetsen:** wijs in Raycast sneltoetsen toe aan de capture-commando's, bijvoorbeeld `Ctrl+Shift+4` voor Capture Area.

### macOS

> De macOS-paden zijn geschreven maar nog niet op een Mac getest.

**1. Benodigdheden** (Terminal):

```bash
xcode-select --install
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"   # alleen als Homebrew er nog niet is
brew install node ffmpeg
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

Open daarna een nieuw Terminal-venster, zodat `cargo` gevonden wordt.

**2. Repo ophalen:**

```bash
git clone https://github.com/wbjari/ShotKit.git
cd ShotKit
```

**3. Companion-app bouwen en installeren:**

```bash
cd companion
npm install
npm run build
cp -R "src-tauri/target/release/bundle/macos/Shotkit Companion.app" /Applications/
xattr -dr com.apple.quarantine "/Applications/Shotkit Companion.app"
```

De app is niet ondertekend; de `xattr`-regel voorkomt dat Gatekeeper hem blokkeert.

**4. Raycast-extensie installeren:**

```bash
cd ../extension
npm install
npm run dev
```

Stop `npm run dev` daarna met `Ctrl+C`; de extensie blijft in Raycast staan.

**5. Rechten en sneltoetsen:**

- Geef Raycast toegang tot **Schermopname** (Systeeminstellingen → Privacy en beveiliging → Schermopname) en herstart Raycast. Zonder die toegang bevatten screenshots alleen je bureaublad.
- Wijs in Raycast sneltoetsen toe aan de capture-commando's, bijvoorbeeld `⌘⇧4` voor Capture Area. Gebruikt macOS of CleanShot X die toetsen al, zet ze daar eerst uit (macOS: Systeeminstellingen → Toetsenbord → Sneltoetsen → Schermafbeeldingen).

### Na de installatie

- Screenshots en opnames komen standaard in `~/Pictures/Shotkit` (Windows: `C:\Users\<naam>\Pictures\Shotkit`). Wijzig dit met de voorkeur **Save Directory**.
- Staat de companion-app ergens anders, vul dan in de extensie-voorkeuren **Companion App** in.
- Bijwerken: `git pull`, daarna stap 3 en 4 opnieuw.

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
