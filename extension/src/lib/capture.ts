import fs from "fs";
import { isMac, isWindows, run, runPowerShell } from "./exec";

export type CaptureMode = "area" | "window" | "fullscreen";

/** Capture the screen to `out` (PNG). Returns false when the user cancelled. */
export async function captureScreenshot(mode: CaptureMode, out: string): Promise<boolean> {
  if (isMac) {
    const args: Record<CaptureMode, string[]> = {
      area: ["-i", "-x"],
      window: ["-i", "-W", "-x"],
      fullscreen: ["-x", "-m"],
    };
    try {
      await run("/usr/sbin/screencapture", [...args[mode], out], { timeout: 10 * 60_000 });
    } catch (error) {
      if (!fs.existsSync(out)) return false;
      throw error;
    }
    return fs.existsSync(out) && fs.statSync(out).size > 0;
  }

  if (isWindows) {
    const result = await runPowerShell("capture.ps1", { SK_MODE: mode, SK_OUT: out, SK_TIMEOUT: "60" }, 90_000);
    if (result.includes("CANCELLED")) return false;
    return fs.existsSync(out);
  }

  throw new Error(`Unsupported platform: ${process.platform}`);
}
