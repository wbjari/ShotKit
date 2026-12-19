import { isMac, isWindows, run, runPowerShell } from "./exec";

/** Toggle desktop icons. Returns true when the icons are now hidden. */
export async function toggleDesktopIcons(): Promise<boolean> {
  if (isWindows) {
    return (await runPowerShell("desktop-icons.ps1")).includes("HIDDEN");
  }
  if (isMac) {
    let visible = true;
    try {
      visible = (await run("/usr/bin/defaults", ["read", "com.apple.finder", "CreateDesktop"])).trim() !== "0";
    } catch {
      // key not set: icons are visible
    }
    await run("/usr/bin/defaults", ["write", "com.apple.finder", "CreateDesktop", "-bool", visible ? "false" : "true"]);
    await run("/usr/bin/killall", ["Finder"]);
    return visible;
  }
  throw new Error(`Unsupported platform: ${process.platform}`);
}
