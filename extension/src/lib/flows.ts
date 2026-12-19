import { Clipboard, closeMainWindow, showHUD } from "@raycast/api";
import fs from "fs";
import path from "path";
import { beautify } from "./beautify";
import { captureScreenshot, CaptureMode } from "./capture";
import { copyCapture } from "./clipboard";
import { CompanionMode, hasCompanion, openInCompanion } from "./companion";
import { errorMessage, isWindows, sleep } from "./exec";
import { recognizeText } from "./ocr";
import { log } from "./log";
import { intPref, prefs } from "./prefs";
import { activeRecording, RecordingFormat, startRecording, stopRecording } from "./recording";
import { lastCapture, newCapturePath } from "./storage";
import { uploadFile } from "./upload";

async function hideRaycast() {
  await closeMainWindow({ clearRootSearch: true });
  // Give the Raycast window time to disappear so it is not in the capture.
  await sleep(isWindows ? 250 : 100);
}

/** Wraps a no-view command: hides Raycast and reports any error in a HUD. */
async function guarded(label: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (error) {
    log(`error: ${label}`, String(error instanceof Error ? error.stack : error));
    await showHUD(`❌ ${label}: ${errorMessage(error)}`);
  }
}

export function runCapture(mode: CaptureMode) {
  return guarded("Capture failed", async () => {
    await hideRaycast();
    const p = prefs();
    if (mode === "window" && isWindows) await sleep(Math.max(0, intPref(p.windowDelay, 350)));

    const copyOnly = p.afterCapture === "copy";
    const out = newCapturePath("Screenshot", ".png", copyOnly);
    const t0 = Date.now();
    log(`capture ${mode}: start`, { out, afterCapture: p.afterCapture ?? null, showPreview: p.showPreview ?? null });
    const ok = await captureScreenshot(mode, out);
    log(`capture ${mode}: ${ok ? "done" : "cancelled"}`, { ms: Date.now() - t0 });
    if (!ok) {
      await showHUD("Capture cancelled");
      return;
    }

    if (p.afterCapture !== "save") await copyCapture(out);
    log("capture: copied to clipboard", { ms: Date.now() - t0 });
    let note = "";
    if (p.showPreview ?? true) {
      if (hasCompanion()) openInCompanion("preview", out);
      else note = " (preview: Shotkit Companion not found)";
    } else {
      log("capture: preview disabled in preferences");
    }

    const what = p.afterCapture === "save" ? "Saved" : copyOnly ? "Copied" : "Copied & saved";
    await showHUD(`📸 ${what}: ${path.basename(out)}${note}`);
  });
}

export function runTextCapture() {
  return guarded("Text capture failed", async () => {
    await hideRaycast();
    const out = newCapturePath("Screenshot", ".png", true);
    try {
      if (!(await captureScreenshot("area", out))) {
        await showHUD("Capture cancelled");
        return;
      }
      const text = await recognizeText(out);
      if (!text) {
        await showHUD("No text found");
        return;
      }
      await Clipboard.copy(text);
      const lines = text.split("\n").length;
      await showHUD(`📋 Copied ${lines} line${lines === 1 ? "" : "s"} of text`);
    } finally {
      fs.rmSync(out, { force: true });
    }
  });
}

export function runRecordingToggle(format: RecordingFormat) {
  return guarded("Recording failed", async () => {
    const active = activeRecording();
    await hideRaycast();
    if (active) {
      await showHUD(active.format === "gif" ? "⏳ Stopping & creating GIF…" : "⏳ Stopping recording…");
      const file = await stopRecording(active);
      await copyCapture(file);
      await showHUD(`🎬 Saved & copied: ${path.basename(file)}`);
      return;
    }
    await startRecording(format);
    await showHUD(`🔴 Recording ${format === "gif" ? "GIF" : "video"} — run the command again to stop`);
  });
}

function requireLastImage() {
  const last = lastCapture("image");
  if (!last) throw new Error("No screenshots yet");
  return last.path;
}

export function runCompanionOnLast(mode: CompanionMode) {
  return guarded("Could not open", async () => {
    await closeMainWindow();
    openInCompanion(mode, requireLastImage());
  });
}

export async function beautifyAndCopy(file: string) {
  const out = beautify(file);
  await copyCapture(out);
  return out;
}

export function runBeautifyLast() {
  return guarded("Beautify failed", async () => {
    await closeMainWindow();
    const out = await beautifyAndCopy(requireLastImage());
    await showHUD(`✨ Beautified & copied: ${path.basename(out)}`);
  });
}

export async function uploadAndCopyLink(file: string) {
  const url = await uploadFile(file);
  await Clipboard.copy(url);
  return url;
}

export function runUploadLast() {
  return guarded("Upload failed", async () => {
    await closeMainWindow();
    const last = lastCapture();
    if (!last) throw new Error("No captures yet");
    await showHUD("⏫ Uploading…");
    await uploadAndCopyLink(last.path);
    await showHUD("🔗 Link copied to clipboard");
  });
}
