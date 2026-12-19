import { environment } from "@raycast/api";
import fs from "fs";
import os from "os";
import path from "path";
import { prefs } from "./prefs";

export const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];
export const VIDEO_EXTENSIONS = [".mp4", ".mov", ".mkv", ".webm"];

export interface Capture {
  path: string;
  name: string;
  kind: "image" | "video";
  modified: Date;
  size: number;
}

function expandHome(p: string) {
  return p.startsWith("~") ? path.join(os.homedir(), p.slice(1)) : p;
}

export function captureDir(): string {
  const configured = prefs().saveDirectory?.trim();
  const dir = configured ? expandHome(configured) : path.join(os.homedir(), "Pictures", "Shotkit");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function tempDir(): string {
  const dir = path.join(environment.supportPath, "tmp");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function pad(n: number) {
  return n.toString().padStart(2, "0");
}

export function timestamp(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} at ${pad(date.getHours())}.${pad(
    date.getMinutes(),
  )}.${pad(date.getSeconds())}`;
}

/** A free file name like "Screenshot 2026-12-17 at 14.03.11.png" in the given folder. */
export function uniquePath(dir: string, base: string, ext: string) {
  let candidate = path.join(dir, `${base}${ext}`);
  for (let i = 2; fs.existsSync(candidate); i++) candidate = path.join(dir, `${base} (${i})${ext}`);
  return candidate;
}

export function newCapturePath(prefix: "Screenshot" | "Recording", ext: string, inTemp = false) {
  return uniquePath(inTemp ? tempDir() : captureDir(), `${prefix} ${timestamp()}`, ext);
}

export function kindOf(file: string): Capture["kind"] | undefined {
  const ext = path.extname(file).toLowerCase();
  if (IMAGE_EXTENSIONS.includes(ext)) return "image";
  if (VIDEO_EXTENSIONS.includes(ext)) return "video";
  return undefined;
}

export function listCaptures(): Capture[] {
  const dir = captureDir();
  const items: Capture[] = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const kind = kindOf(name);
    if (!kind) continue;
    try {
      const stat = fs.statSync(full);
      if (stat.isFile()) items.push({ path: full, name, kind, modified: stat.mtime, size: stat.size });
    } catch {
      // file vanished while listing
    }
  }
  return items.sort((a, b) => b.modified.getTime() - a.modified.getTime());
}

export function lastCapture(kind?: Capture["kind"]): Capture | undefined {
  return listCaptures().find((c) => !kind || c.kind === kind);
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
