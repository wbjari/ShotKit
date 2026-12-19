import { getPreferenceValues } from "@raycast/api";

export interface ShotkitPrefs {
  saveDirectory?: string;
  afterCapture?: "copy-save" | "save" | "copy";
  showPreview?: boolean;
  companionPath?: string;
  windowDelay?: string;
  ffmpegPath?: string;
  recordFps?: string;
  gifFps?: string;
  gifWidth?: string;
  beautifyBackground?: string;
  beautifyPadding?: string;
  beautifyRadius?: string;
  beautifyShadow?: boolean;
  uploadProvider?: "none" | "s3" | "custom";
  s3Endpoint?: string;
  s3Region?: string;
  s3Bucket?: string;
  s3AccessKeyId?: string;
  s3SecretAccessKey?: string;
  s3PublicBaseUrl?: string;
  customUploadUrl?: string;
  customUploadField?: string;
  customUploadHeaders?: string;
  customUploadUrlPath?: string;
}

export function prefs(): ShotkitPrefs {
  return getPreferenceValues<ShotkitPrefs>();
}

export function intPref(value: string | undefined, fallback: number): number {
  const n = parseInt((value ?? "").trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}
