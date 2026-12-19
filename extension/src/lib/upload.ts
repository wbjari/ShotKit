import { AwsClient } from "aws4fetch";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { prefs } from "./prefs";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
};

function mimeType(file: string) {
  return MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

function slug(name: string) {
  const ext = path.extname(name).toLowerCase();
  const base = path
    .basename(name, path.extname(name))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "capture"}${ext}`;
}

function required(value: string | undefined, label: string) {
  const v = value?.trim();
  if (!v) throw new Error(`${label} is not set in the Shotkit preferences`);
  return v;
}

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

export function uploadConfigured() {
  const provider = prefs().uploadProvider ?? "none";
  return provider !== "none";
}

/** Upload a file to the configured provider and return its public URL. */
export async function uploadFile(file: string): Promise<string> {
  const p = prefs();
  const body = fs.readFileSync(file);
  const type = mimeType(file);
  const name = path.basename(file);

  if (p.uploadProvider === "s3") {
    const endpoint = required(p.s3Endpoint, "S3 Endpoint").replace(/\/+$/, "");
    const bucket = required(p.s3Bucket, "S3 Bucket");
    const now = new Date();
    const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${crypto
      .randomBytes(6)
      .toString("hex")}-${slug(name)}`;
    const client = new AwsClient({
      accessKeyId: required(p.s3AccessKeyId, "S3 Access Key ID"),
      secretAccessKey: required(p.s3SecretAccessKey, "S3 Secret Access Key"),
      service: "s3",
      region: p.s3Region?.trim() || "auto",
    });
    const objectUrl = `${endpoint}/${bucket}/${encodeKey(key)}`;
    const res = await client.fetch(objectUrl, {
      method: "PUT",
      body: new Uint8Array(body),
      headers: { "Content-Type": type, "Content-Length": String(body.length) },
    });
    if (!res.ok) throw new Error(`Upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
    const publicBase = p.s3PublicBaseUrl?.trim().replace(/\/+$/, "");
    return publicBase ? `${publicBase}/${encodeKey(key)}` : objectUrl;
  }

  if (p.uploadProvider === "custom") {
    const url = required(p.customUploadUrl, "Custom Upload URL");
    let headers: Record<string, string> = {};
    if (p.customUploadHeaders?.trim()) {
      try {
        headers = JSON.parse(p.customUploadHeaders);
      } catch {
        throw new Error("Custom Upload Headers is not valid JSON");
      }
    }
    const form = new FormData();
    form.append(p.customUploadField?.trim() || "file", new Blob([new Uint8Array(body)], { type }), name);
    const res = await fetch(url, { method: "POST", body: form, headers });
    const text = await res.text();
    if (!res.ok) throw new Error(`Upload failed (${res.status}): ${text.slice(0, 200)}`);

    const jsonPath = p.customUploadUrlPath?.trim();
    if (jsonPath) {
      const json = JSON.parse(text);
      const value = jsonPath.split(".").reduce<unknown>((obj, k) => (obj as Record<string, unknown>)?.[k], json);
      if (typeof value !== "string") throw new Error(`No string found at '${jsonPath}' in the upload response`);
      return value;
    }
    return text.trim();
  }

  throw new Error("No upload provider configured. Pick one in the Shotkit preferences.");
}
