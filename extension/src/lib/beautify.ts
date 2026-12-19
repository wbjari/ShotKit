import fs from "fs";
import path from "path";
import { PNG } from "pngjs";
import { intPref, prefs } from "./prefs";
import { uniquePath } from "./storage";

type RGB = [number, number, number];

const BACKGROUNDS: Record<string, [string, string]> = {
  ocean: ["#2193b0", "#6dd5ed"],
  sunset: ["#ff512f", "#f09819"],
  grape: ["#8e2de2", "#4a00e0"],
  mint: ["#11998e", "#38ef7d"],
  peach: ["#ffecd2", "#fcb69f"],
  slate: ["#232526", "#414345"],
  white: ["#ffffff", "#f1f3f5"],
};

export interface BeautifyOptions {
  background: string;
  padding: number | "auto";
  radius: number;
  shadow: boolean;
}

export function beautifyOptionsFromPrefs(): BeautifyOptions {
  const p = prefs();
  const padding = (p.beautifyPadding ?? "auto").trim().toLowerCase();
  return {
    background: p.beautifyBackground ?? "ocean",
    padding: padding === "auto" || padding === "" ? "auto" : Math.max(0, intPref(padding, 64)),
    radius: Math.max(0, intPref(p.beautifyRadius, 16)),
    shadow: p.beautifyShadow ?? true,
  };
}

function hex(color: string): RGB {
  const c = color.replace("#", "");
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

/** Separable box blur on a single-channel float buffer, in place. */
function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  if (r < 1) return;
  const tmp = new Float32Array(src.length);
  const size = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let x = -r; x <= r; x++) sum += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / size;
      sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      src[y * w + x] = sum / size;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
}

/** Anti-aliased coverage (0..1) of pixel (x, y) inside a w×h rectangle with corner radius r. */
function cornerCoverage(x: number, y: number, w: number, h: number, r: number) {
  if (r <= 0) return 1;
  const cx = x < r ? r : x >= w - r ? w - r : -1;
  const cy = y < r ? r : y >= h - r ? h - r : -1;
  if (cx < 0 || cy < 0) return 1;
  const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
  return Math.min(1, Math.max(0, r - d + 0.5));
}

/** Composite an RGBA source pixel with the given alpha over the destination pixel at index i. */
function over(dst: Buffer, i: number, r: number, g: number, b: number, a: number) {
  if (a <= 0) return;
  const da = dst[i + 3] / 255;
  const oa = a + da * (1 - a);
  dst[i] = Math.round((r * a + dst[i] * da * (1 - a)) / oa);
  dst[i + 1] = Math.round((g * a + dst[i + 1] * da * (1 - a)) / oa);
  dst[i + 2] = Math.round((b * a + dst[i + 2] * da * (1 - a)) / oa);
  dst[i + 3] = Math.round(oa * 255);
}

/** Render a "beautified" version of a PNG screenshot and return the new file path. */
export function beautify(input: string, options: BeautifyOptions = beautifyOptionsFromPrefs()): string {
  if (path.extname(input).toLowerCase() !== ".png") throw new Error("Beautify works on PNG screenshots only");

  const src = PNG.sync.read(fs.readFileSync(input));
  const { width: w, height: h } = src;
  const pad = options.padding === "auto" ? Math.round(Math.max(48, Math.max(w, h) * 0.07)) : options.padding;
  const radius = Math.min(options.radius, Math.floor(Math.min(w, h) / 2));
  const W = w + pad * 2;
  const H = h + pad * 2;
  const out = new PNG({ width: W, height: H });
  const d = out.data;

  // 1. Background: diagonal two-colour gradient (or transparent).
  const preset = BACKGROUNDS[options.background];
  if (preset) {
    const [a, b] = [hex(preset[0]), hex(preset[1])];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = (x / W + y / H) / 2;
        const i = (y * W + x) * 4;
        d[i] = a[0] + (b[0] - a[0]) * t;
        d[i + 1] = a[1] + (b[1] - a[1]) * t;
        d[i + 2] = a[2] + (b[2] - a[2]) * t;
        d[i + 3] = 255;
      }
    }
  } else {
    d.fill(0);
  }

  // 2. Soft drop shadow: blurred rectangle mask, slightly offset downwards.
  if (options.shadow && pad > 0) {
    const blur = Math.max(4, Math.round(pad * 0.35));
    const offsetY = Math.round(blur * 0.4);
    const mask = new Float32Array(W * H);
    for (let y = pad + offsetY; y < Math.min(H, pad + offsetY + h); y++) {
      mask.fill(1, y * W + pad, y * W + pad + w);
    }
    const passRadius = Math.max(1, Math.round(blur / 2));
    for (let pass = 0; pass < 3; pass++) boxBlur(mask, W, H, passRadius);
    for (let p = 0; p < mask.length; p++) {
      if (mask[p] > 0.002) over(d, p * 4, 0, 0, 0, mask[p] * 0.38);
    }
  }

  // 3. The screenshot itself with anti-aliased rounded corners.
  const s = src.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const alpha = (s[si + 3] / 255) * cornerCoverage(x, y, w, h, radius);
      over(d, ((y + pad) * W + x + pad) * 4, s[si], s[si + 1], s[si + 2], alpha);
    }
  }

  const base = path.basename(input, path.extname(input));
  const target = uniquePath(path.dirname(input), `${base} (beautified)`, ".png");
  fs.writeFileSync(target, PNG.sync.write(out));
  return target;
}
