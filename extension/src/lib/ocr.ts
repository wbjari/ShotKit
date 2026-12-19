import { isMac, isWindows, run, runPowerShell, scriptPath } from "./exec";

/** Recognise text in an image with the operating system's own OCR engine. */
export async function recognizeText(image: string): Promise<string> {
  if (isMac) {
    const out = await run("/usr/bin/osascript", [scriptPath("ocr.applescript"), image], { timeout: 60_000 });
    return out.replace(/\r/g, "").trim();
  }
  if (isWindows) {
    const out = await runPowerShell("ocr.ps1", { SK_IN: image }, 60_000);
    return out.replace(/\r/g, "").trim();
  }
  throw new Error(`Unsupported platform: ${process.platform}`);
}
