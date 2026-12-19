import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { isMac, isWindows } from "./exec";
import { log, LOG_FILE } from "./log";
import { prefs } from "./prefs";

export type CompanionMode = "annotate" | "preview" | "pin";

const APP_NAME = "Shotkit Companion";
const BINARY = "shotkit-companion";

function candidates(): string[] {
  const configured = prefs().companionPath?.trim();
  const list: string[] = configured ? [configured] : [];
  if (isWindows) {
    const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    // Program Files first: Raycast for Windows is a packaged app and does not
    // reliably see folders other apps create in %LOCALAPPDATA%.
    list.push(
      path.join(programFiles, APP_NAME, `${BINARY}.exe`),
      path.join(local, APP_NAME, `${BINARY}.exe`),
      path.join(local, "Programs", APP_NAME, `${BINARY}.exe`),
    );
  } else if (isMac) {
    list.push(
      path.join("/Applications", `${APP_NAME}.app`),
      path.join(os.homedir(), "Applications", `${APP_NAME}.app`),
    );
  }
  return list;
}

export function companionPath(): string | undefined {
  const list = candidates();
  const found = list.find((p) => fs.existsSync(p));
  log("companion: lookup", { found: found ?? null, checked: list, LOCALAPPDATA: process.env.LOCALAPPDATA ?? null });
  return found;
}

export function hasCompanion() {
  return companionPath() !== undefined;
}

/** Launch the companion app (annotation editor, floating preview or pinned image). */
export function openInCompanion(mode: CompanionMode, file: string) {
  const app = companionPath();
  if (!app) {
    throw new Error("Shotkit Companion not found. Install it or set its path in the extension preferences.");
  }
  log("companion: launching", { app, mode, file, fileExists: fs.existsSync(file) });
  const out = fs.openSync(LOG_FILE, "a");
  const started = Date.now();
  const child = app.endsWith(".app")
    ? spawn("/usr/bin/open", ["-n", "-a", app, "--args", mode, file], { detached: true, stdio: ["ignore", out, out] })
    : spawn(app, [mode, file], { detached: true, stdio: ["ignore", out, out], windowsHide: false });
  child.on("error", (error) => log("companion: spawn error", String(error)));
  child.on("exit", (code, signal) =>
    log("companion: exited", { pid: child.pid, code, signal, ms: Date.now() - started }),
  );
  log("companion: spawned pid", child.pid);
  fs.closeSync(out);
  child.unref();
}
