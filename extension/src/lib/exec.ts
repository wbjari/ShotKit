import { environment } from "@raycast/api";
import { execFile } from "child_process";
import path from "path";

export const isWindows = process.platform === "win32";
export const isMac = process.platform === "darwin";

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function run(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; timeout?: number } = {},
): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        env: options.env ?? process.env,
        timeout: options.timeout ?? 120_000,
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = (stderr || stdout || "").toString().trim();
          reject(new Error(detail ? `${error.message}\n${detail}` : error.message));
        } else {
          resolve(stdout.toString());
        }
      },
    );
  });
}

export function scriptPath(name: string) {
  return path.join(environment.assetsPath, "scripts", name);
}

export function powershellExe() {
  return path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

/** Run one of the bundled PowerShell scripts (assets/scripts/*.ps1) with SK_* environment variables. */
export async function runPowerShell(script: string, vars: Record<string, string> = {}, timeout = 90_000) {
  const out = await run(
    powershellExe(),
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-STA", "-File", scriptPath(script)],
    { env: { ...process.env, ...vars }, timeout },
  );
  return out.trim();
}

export function errorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  // Keep HUD messages short: first meaningful line only.
  return (
    message
      .split("\n")
      .find((line) => line.trim().length > 0)
      ?.slice(0, 180) ?? "Unknown error"
  );
}
