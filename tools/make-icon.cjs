// Generates the Shotkit icon: a gradient rounded square with a white viewfinder.
// Usage: node tools/make-icon.cjs <out.png> <size>
const fs = require("fs");
const path = require("path");
const { PNG } = require(path.join(__dirname, "..", "extension", "node_modules", "pngjs"));

const out = process.argv[2];
const S = parseInt(process.argv[3] || "1024", 10);
const png = new PNG({ width: S, height: S });
const d = png.data;

const c1 = [124, 77, 255]; // violet
const c2 = [0, 198, 255]; // cyan
const SS = 4; // supersampling per axis

function roundedRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && Math.hypot(x - cx, y - cy) <= r;
}

const m = S * 0.06; // margin like macOS icons
const R = S * 0.2;
const vf0 = S * 0.27;
const vf1 = S * 0.73;
const arm = S * 0.15;
const th = S * 0.055;

function bracket(x, y) {
  // four L-shaped corners
  for (const [cx, cy, sx, sy] of [
    [vf0, vf0, 1, 1],
    [vf1, vf0, -1, 1],
    [vf0, vf1, 1, -1],
    [vf1, vf1, -1, -1],
  ]) {
    const dx = (x - cx) * sx;
    const dy = (y - cy) * sy;
    if (dx >= 0 && dy >= 0 && ((dx <= arm && dy <= th) || (dy <= arm && dx <= th))) return true;
  }
  return false;
}

for (let py = 0; py < S; py++) {
  for (let px = 0; px < S; px++) {
    let bg = 0;
    let fg = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const x = px + (sx + 0.5) / SS;
        const y = py + (sy + 0.5) / SS;
        if (roundedRect(x, y, m, m, S - m, S - m, R)) {
          bg++;
          const dot = Math.hypot(x - S / 2, y - S / 2) <= S * 0.07;
          if (bracket(x, y) || dot) fg++;
        }
      }
    }
    const n = SS * SS;
    const i = (py * S + px) * 4;
    const t = (px + py) / (2 * S);
    const base = c1.map((v, k) => v + (c2[k] - v) * t);
    const f = fg / Math.max(1, bg);
    d[i] = base[0] + (255 - base[0]) * f;
    d[i + 1] = base[1] + (255 - base[1]) * f;
    d[i + 2] = base[2] + (255 - base[2]) * f;
    d[i + 3] = Math.round((bg / n) * 255);
  }
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, PNG.sync.write(png));
console.log(`wrote ${out} (${S}x${S})`);
