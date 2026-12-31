// Generates the extension's PNG icons procedurally (zero image dependencies).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function png(size, pixelFn) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const o = y * stride + 1 + x * 4;
      raw[o] = Math.max(0, Math.min(255, Math.round(r)));
      raw[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
      raw[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
      raw[o + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function shade(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function iconPixel(x, y, size) {
  const u = (x + 0.5) / size;
  const v = (y + 0.5) / size;
  const px = (u - 0.5) * 2;
  const py = (v - 0.5) * 2;
  const r = Math.hypot(px, py);
  // rounded-square mask
  const bx = Math.abs(px) - 0.82;
  const by = Math.abs(py) - 0.82;
  const round = 0.28;
  const sd = Math.hypot(Math.max(bx + round, 0), Math.max(by + round, 0)) + Math.min(Math.max(bx + round, by + round), 0) - round;
  const inside = Math.max(0, Math.min(1, -sd * size * 0.9 + 0.5));
  if (inside <= 0) return [0, 0, 0, 0];
  // cosmic gradient background
  let col = shade([16, 8, 48], [6, 20, 58], Math.min(1, v * 1.15));
  const n = Math.sin(px * 6.5 + py * 4.2) * 0.5 + 0.5;
  col = shade(col, [92, 36, 170], 0.35 * n * (1 - r * 0.6));
  // swirling accretion ring
  const angle = Math.atan2(py, px);
  const ringR = 0.62 + 0.06 * Math.sin(angle * 3 + r * 8);
  const ring = Math.exp(-Math.pow((r - ringR) / 0.11, 2));
  col = [col[0] + ring * 40, col[1] + ring * 160, col[2] + ring * 210];
  const glow = Math.exp(-Math.pow(r / 0.5, 2));
  col = [col[0] + glow * 40, col[1] + glow * 24, col[2] + glow * 76];
  // stylized X (two crossing bars with clipped ends)
  const d1 = Math.abs(px + py) / Math.SQRT2;
  const d2 = Math.abs(px - py) / Math.SQRT2;
  const along = Math.max(Math.abs(px + py), Math.abs(px - py)) / Math.SQRT2;
  const bar = Math.min(d1, d2);
  const xMask = Math.max(0, Math.min(1, (0.085 - bar) * size * 1.2 + 0.5)) * (along < 0.6 ? 1 : 0);
  const xCol = shade([255, 255, 255], [150, 235, 255], Math.min(1, along * 1.3));
  col = shade(col, xCol, xMask);
  // star spark top-right
  const sr = Math.hypot(px - 0.5, py + 0.52);
  const star = Math.exp(-Math.pow(sr / 0.1, 2));
  col = [col[0] + star * 255, col[1] + star * 245, col[2] + star * 255];
  // subtle top highlight edge
  const edge = Math.exp(-Math.pow((-sd) * size * 3.2, 2));
  col = [col[0] + edge * 30, col[1] + edge * 50, col[2] + edge * 80];
  return [Math.min(255, col[0]), Math.min(255, col[1]), Math.min(255, col[2]), inside * 255];
}

for (const size of [16, 32, 48, 128]) {
  const buf = png(size, iconPixel);
  writeFileSync(resolve(outDir, `icon${size}.png`), buf);
  console.log(`wrote icon${size}.png (${buf.length} bytes)`);
}
