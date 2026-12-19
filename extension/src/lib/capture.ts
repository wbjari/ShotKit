import fs from "fs";
import path from "path";
import { isMac, isWindows, run, runPowerShell } from "./exec";
import { tempDir } from "./storage";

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
    const lock = path.join(tempDir(), "area-capture.pid");
    let result: string;
    try {
      result = await runPowerShell(
        "capture.ps1",
        { SK_MODE: mode, SK_OUT: out, SK_TIMEOUT: "60", SK_LOCK: lock },
        90_000,
      );
    } catch (error) {
      // A newer area capture ended this one: treat it as cancelled, not as an error.
      if (mode === "area" && !fs.existsSync(out) && fs.existsSync(lock)) return false;
      throw error;
    }
    if (result.includes("CANCELLED")) return false;
    return fs.existsSync(out);
  }

  throw new Error(`Unsupported platform: ${process.platform}`);
}
