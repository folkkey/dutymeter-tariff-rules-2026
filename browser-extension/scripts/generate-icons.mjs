/**
 * Pure Node.js (zero-dependency) PNG icon generator for DutyMeter.
 * Uses only built-in `node:zlib`, `node:fs`, and `node:path`.
 * Renders the DutyMeter brand mark with 4x supersampled anti-aliasing.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = join(__dirname, "..", "icons");

// Precompute IEEE 802.3 CRC-32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const lengthBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lengthBuf, typeBytes, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate compression
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0 (None)
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, radius) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = Math.max(rx + radius, Math.min(x, rx + rw - radius));
  const cy = Math.max(ry + radius, Math.min(y, ry + rh - radius));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Sample DutyMeter mark in normalized 32x32 coordinate space (matches dutymeter.com/favicon.svg):
 * - Rounded indigo badge (#4f46e5 -> #3730a3 subtle gradient)
 * - Three crisp white horizontal meter bars
 * - Emerald indicator dot (#34d399) on middle right
 */
function sampleIcon(u, v) {
  // Subtle 1-unit outer margin for clean toolbar crispness
  if (!inRoundedRect(u, v, 0.5, 0.5, 31, 31, 7.5)) {
    return [0, 0, 0, 0];
  }

  // Emerald indicator circle: center (22.6, 16.5), radius 2.45
  const cdx = u - 22.6;
  const cdy = v - 16.5;
  if (cdx * cdx + cdy * cdy <= 2.45 * 2.45) {
    return [52, 211, 153, 255]; // #34d399
  }

  // Three crisp rounded bars
  const bar1 = inRoundedRect(u, v, 7.5, 9.2, 17.0, 3.1, 1.0);
  const bar2 = inRoundedRect(u, v, 7.5, 14.95, 11.2, 3.1, 1.0);
  const bar3 = inRoundedRect(u, v, 7.5, 20.7, 17.0, 3.1, 1.0);

  if (bar1 || bar2 || bar3) {
    return [255, 255, 255, 255];
  }

  // Indigo vertical gradient (#4f46e5 -> #3730a3)
  const t = Math.max(0, Math.min(1, (v - 0.5) / 31));
  const r = Math.round(79 + (55 - 79) * t);
  const g = Math.round(70 + (48 - 70) * t);
  const b = Math.round(229 + (163 - 229) * t);

  // Subtle top highlight rim for crispness on dark toolbars
  if (!inRoundedRect(u, v, 1.5, 1.5, 29, 29, 6.7)) {
    return [Math.min(255, r + 24), Math.min(255, g + 24), Math.min(255, b + 18), 255];
  }

  return [r, g, b, 255];
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 SSAA
  const totalSamples = samples * samples;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = ((x + (sx + 0.5) / samples) / size) * 32;
          const v = ((y + (sy + 0.5) / samples) / size) * 32;
          const [r, g, b, a] = sampleIcon(u, v);
          // Premultiply for proper alpha blending
          const alpha = a / 255;
          rAcc += r * alpha;
          gAcc += g * alpha;
          bAcc += b * alpha;
          aAcc += a;
        }
      }

      const avgA = aAcc / totalSamples;
      const idx = (y * size + x) * 4;
      if (avgA > 0) {
        const premulDiv = aAcc / 255;
        rgba[idx] = Math.round(rAcc / premulDiv);
        rgba[idx + 1] = Math.round(gAcc / premulDiv);
        rgba[idx + 2] = Math.round(bAcc / premulDiv);
        rgba[idx + 3] = Math.round(avgA);
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }

  return encodePng(size, size, rgba);
}

mkdirSync(ICONS_DIR, { recursive: true });

for (const size of [48, 128]) {
  const outPath = join(ICONS_DIR, `icon-${size}.png`);
  const png = renderIcon(size);
  writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
