import { Clipboard } from "@raycast/api";
import path from "path";
import { isMac, isWindows, run, runPowerShell } from "./exec";
import { kindOf } from "./storage";

/** Copy a capture so it pastes as an image (images) or as a file (videos). */
export async function copyCapture(file: string) {
  const isImage = kindOf(file) === "image";

  if (isWindows) {
    await runPowerShell("clipboard.ps1", { SK_IN: file, SK_KIND: isImage ? "image" : "file" });
    return;
  }

  if (isMac && path.extname(file).toLowerCase() === ".png") {
    // Put real PNG data on the pasteboard: pastes as an image everywhere.
    await run("/usr/bin/osascript", [
      "-e",
      "on run argv",
      "-e",
      "set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)",
      "-e",
      "end run",
      file,
    ]);
    return;
  }

  await Clipboard.copy({ file });
}
