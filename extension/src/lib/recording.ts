import { environment } from "@raycast/api";
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { isMac, isWindows, powershellExe, run, scriptPath, sleep } from "./exec";
import { intPref, prefs } from "./prefs";
import { newCapturePath, tempDir } from "./storage";

export type RecordingFormat = "video" | "gif";

interface RecordingState {
  pid: number;
  format: RecordingFormat;
  raw: string;
  stopFile: string;
  doneFile: string;
  logFile: string;
  started: number;
}

const stateFile = () => path.join(environment.supportPath, "recording.json");

function readState(): RecordingState | undefined {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), "utf8"));
  } catch {
    return undefined;
  }
}

function isAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function activeRecording(): RecordingState | undefined {
  const state = readState();
  if (state && isAlive(state.pid) && !fs.existsSync(state.doneFile)) return state;
  return undefined;
}

/** Find ffmpeg: preference, then common install locations, then PATH. */
export function findFfmpeg(): string | undefined {
  const configured = prefs().ffmpegPath?.trim();
  const exe = isWindows ? "ffmpeg.exe" : "ffmpeg";
  const list: string[] = configured ? [configured] : [];
  if (isWindows) {
    const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
    list.push(path.join(local, "Microsoft", "WinGet", "Links", exe));
    const packages = path.join(local, "Microsoft", "WinGet", "Packages");
    try {
      for (const dir of fs.readdirSync(packages).filter((d) => d.toLowerCase().includes("ffmpeg"))) {
        for (const sub of fs.readdirSync(path.join(packages, dir)))
          list.push(path.join(packages, dir, sub, "bin", exe));
      }
    } catch {
      // no winget packages folder
    }
    list.push(
      "C:\\ffmpeg\\bin\\ffmpeg.exe",
      path.join(process.env.ProgramData ?? "C:\\ProgramData", "chocolatey", "bin", exe),
    );
    list.push(path.join(os.homedir(), "scoop", "shims", exe));
  } else {
    list.push("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg");
  }
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) if (dir) list.push(path.join(dir, exe));
  return list.find((p) => fs.existsSync(p));
}

function quoteArg(arg: string) {
  return /[\s"]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg;
}

export async function startRecording(format: RecordingFormat): Promise<void> {
  const dir = path.join(tempDir(), `rec-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const stopFile = path.join(dir, "stop");
  const doneFile = path.join(dir, "done");
  const logFile = path.join(dir, "ffmpeg.log");
  let raw: string;
  let pid: number | undefined;

  if (isWindows) {
    const ffmpeg = findFfmpeg();
    if (!ffmpeg) throw new Error("ffmpeg not found. Install it with: winget install Gyan.FFmpeg");
    raw = path.join(dir, "recording.mp4");
    const fps = String(Math.min(60, Math.max(5, intPref(prefs().recordFps, 30))));
    const args = [
      "-hide_banner",
      "-y",
      "-f",
      "gdigrab",
      "-framerate",
      fps,
      "-draw_mouse",
      "1",
      "-i",
      "desktop",
      "-vf",
      "pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      raw,
    ];
    const child = spawn(
      powershellExe(),
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath("record.ps1")],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: {
          ...process.env,
          SK_FFMPEG: ffmpeg,
          SK_ARGS: args.map(quoteArg).join(" "),
          SK_STOP: stopFile,
          SK_DONE: doneFile,
          SK_LOG: logFile,
        },
      },
    );
    pid = child.pid;
    child.unref();
  } else if (isMac) {
    raw = path.join(dir, "recording.mov");
    const child = spawn("/bin/sh", [scriptPath("record-mac.sh"), raw, stopFile, doneFile], {
      detached: true,
      stdio: "ignore",
    });
    pid = child.pid;
    child.unref();
  } else {
    throw new Error(`Unsupported platform: ${process.platform}`);
  }

  if (!pid) throw new Error("Could not start the recorder");
  const state: RecordingState = { pid, format, raw, stopFile, doneFile, logFile, started: Date.now() };
  fs.writeFileSync(stateFile(), JSON.stringify(state));

  // Fail fast if the recorder dies immediately (bad ffmpeg, missing permission, ...).
  await sleep(1200);
  if (fs.existsSync(doneFile) || !isAlive(pid)) {
    const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8").trim().split("\n").slice(-3).join(" ") : "";
    throw new Error(`Recorder stopped right away. ${log}`.trim());
  }
}

/** Stop the active recording and return the final file (MP4/MOV or GIF) in the capture folder. */
export async function stopRecording(state: RecordingState): Promise<string> {
  fs.writeFileSync(state.stopFile, "stop");
  const deadline = Date.now() + 30_000;
  while (!fs.existsSync(state.doneFile) && isAlive(state.pid) && Date.now() < deadline) await sleep(200);
  await sleep(300);
  fs.rmSync(stateFile(), { force: true });

  if (!fs.existsSync(state.raw) || fs.statSync(state.raw).size === 0) {
    throw new Error("The recording is empty. Check screen recording permissions.");
  }

  if (state.format === "video") {
    const target = newCapturePath("Recording", path.extname(state.raw));
    fs.copyFileSync(state.raw, target);
    fs.rmSync(path.dirname(state.raw), { recursive: true, force: true });
    return target;
  }

  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    throw new Error(
      `ffmpeg is needed for GIFs. Install it with ${isWindows ? "winget install Gyan.FFmpeg" : "brew install ffmpeg"}`,
    );
  }
  const p = prefs();
  const fps = Math.min(30, Math.max(5, intPref(p.gifFps, 15)));
  const width = Math.max(200, intPref(p.gifWidth, 1200));
  const target = newCapturePath("Recording", ".gif");
  await run(
    ffmpeg,
    [
      "-hide_banner",
      "-y",
      "-i",
      state.raw,
      "-vf",
      `fps=${fps},scale='min(${width},iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
      "-loop",
      "0",
      target,
    ],
    { timeout: 10 * 60_000 },
  );
  fs.rmSync(path.dirname(state.raw), { recursive: true, force: true });
  return target;
}
