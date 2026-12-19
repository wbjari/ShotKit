import fs from "fs";
import os from "os";
import path from "path";

/** Debug log in ~/.shotkit/debug.log (outside any app-private/virtualised folder). */
export const LOG_DIR = path.join(os.homedir(), ".shotkit");
export const LOG_FILE = path.join(LOG_DIR, "debug.log");

export function log(...parts: unknown[]) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const line = parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" ");
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${line}\n`);
  } catch {
    // logging must never break a command
  }
}
