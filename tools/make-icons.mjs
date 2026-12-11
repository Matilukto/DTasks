// Writes icons/icon-{180,192,512}.png using only node:zlib. Usage: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BG = [0x14, 0x14, 0x16];
const GREEN = [0x34, 0xa2, 0x6b];
const WHITE = [0xff, 0xff, 0xff];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 4 + body.length);
  return out;
}

function encodePng(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  const stride = size * 3 + 1;
  const raw = Buffer.alloc(stride * size); // filter byte 0 per row
  for (let y = 0; y < size; y++) rgb.copy(raw, y * stride + 1, y * size * 3, (y + 1) * size * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Distance from point p to segment a-b.
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Coverage in 0..1 of a shape whose signed distance is d (negative inside), ~1px soft edge.
const cover = (d, px) => Math.max(0, Math.min(1, 0.5 - d / px));

function draw(size) {
  const buf = Buffer.alloc(size * size * 3);
  const u = size / 100; // work in a 100x100 design space
  const ringR = 34 * u, ringW = 6 * u, strokeW = 6.5 * u;
  const cx = size / 2, cy = size / 2;
  const A = [34 * u, 51 * u], B = [45 * u, 62 * u], C = [67 * u, 38 * u];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5;
      let col = BG.slice();
      const mix = (to, a) => { col = col.map((v, i) => v + (to[i] - v) * a); };
      mix(GREEN, cover(Math.abs(Math.hypot(px - cx, py - cy) - ringR) - ringW / 2, 1));
      const dCheck = Math.min(segDist(px, py, ...A, ...B), segDist(px, py, ...B, ...C)) - strokeW / 2;
      mix(WHITE, cover(dCheck, 1));
      buf.set(col.map(Math.round), (y * size + x) * 3);
    }
  }
  return buf;
}

const outDir = fileURLToPath(new URL('../icons/', import.meta.url));
mkdirSync(outDir, { recursive: true });
for (const size of [180, 192, 512]) {
  writeFileSync(`${outDir}icon-${size}.png`, encodePng(size, draw(size)));
  console.log(`wrote icons/icon-${size}.png`);
}
