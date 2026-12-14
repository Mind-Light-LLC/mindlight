/**
 * Pure Deno TypeScript 600x315 RGB PNG Card Renderer for iMessage Rich Link
 * Previews (`LPLinkMetadata` / `og:image`).
 *
 * Uses Web-standard `CompressionStream('deflate')` + CRC32 so Edge generates
 * authentic Mind Light dark-obsidian & gold UI preview cards in ~15ms with
 * zero native binary dependencies.
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

export type ImessageCardTheme = 'gold' | 'emerald' | 'wallet';

export interface RenderImessageCardPngInput {
  readonly theme?: ImessageCardTheme;
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly cta?: string;
}

const WIDTH = 600;
const HEIGHT = 315;

// Compact 5x7 uppercase + digit + punctuation bitmap glyphs (5 bits per row, 7 rows).
const GLYPHS: Readonly<Record<string, readonly number[]>> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 30, 17, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  $: [4, 15, 20, 14, 5, 30, 4],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '-': [0, 0, 0, 31, 0, 0, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '#': [10, 31, 10, 10, 31, 10, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '&': [12, 18, 20, 8, 21, 18, 13],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  '>': [8, 4, 2, 1, 2, 4, 8],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
  return out;
}

async function zlibCompress(raw: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('deflate'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

type Rgb = readonly [number, number, number];

function fillRect(buf: Uint8Array, x0: number, y0: number, w: number, h: number, color: Rgb): void {
  const stride = 1 + WIDTH * 3;
  const xEnd = Math.min(WIDTH, Math.max(0, x0 + w));
  const yEnd = Math.min(HEIGHT, Math.max(0, y0 + h));
  for (let y = Math.max(0, y0); y < yEnd; y += 1) {
    const row = y * stride + 1;
    for (let x = Math.max(0, x0); x < xEnd; x += 1) {
      const idx = row + x * 3;
      buf[idx] = color[0];
      buf[idx + 1] = color[1];
      buf[idx + 2] = color[2];
    }
  }
}

function drawText(
  buf: Uint8Array,
  text: string,
  xStart: number,
  yStart: number,
  scale: number,
  color: Rgb,
  maxChars: number,
): void {
  const clean = text
    .toUpperCase()
    .replace(/[^A-Z0-9$.,:\-/#+&()> ]/g, ' ')
    .slice(0, maxChars);
  let cursorX = xStart;
  for (let i = 0; i < clean.length; i += 1) {
    const glyph = GLYPHS[clean[i]] ?? GLYPHS[' '];
    for (let gy = 0; gy < 7; gy += 1) {
      const rowBits = glyph[gy];
      for (let gx = 0; gx < 5; gx += 1) {
        if ((rowBits >> (4 - gx)) & 1) {
          fillRect(buf, cursorX + gx * scale, yStart + gy * scale, scale, scale, color);
        }
      }
    }
    cursorX += 6 * scale;
    if (cursorX + 5 * scale >= WIDTH - 28) break;
  }
}

function wrapUpperLines(text: string, maxPerLine: number): [string, string] {
  const words = text.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if (!line1) {
      line1 = w.slice(0, maxPerLine);
    } else if (line1.length + 1 + w.length <= maxPerLine && !line2) {
      line1 = `${line1} ${w}`;
    } else if (!line2) {
      line2 = w.slice(0, maxPerLine);
    } else if (line2.length + 1 + w.length <= maxPerLine) {
      line2 = `${line2} ${w}`;
    } else {
      break;
    }
  }
  return [line1 || 'MIND LIGHT', line2];
}

export async function renderImessageCardPng(
  input: RenderImessageCardPngInput,
): Promise<Uint8Array> {
  const stride = 1 + WIDTH * 3;
  const raw = new Uint8Array(HEIGHT * stride);

  const accent: Rgb =
    input.theme === 'emerald'
      ? [16, 185, 129]
      : input.theme === 'wallet'
        ? [129, 140, 248]
        : [212, 175, 55];

  // Outer obsidian backdrop (#090A0F) and elevated card panel (#13151E)
  fillRect(raw, 0, 0, WIDTH, HEIGHT, [9, 10, 15]);
  fillRect(raw, 20, 18, WIDTH - 40, HEIGHT - 36, [38, 42, 56]);
  fillRect(raw, 22, 20, WIDTH - 44, HEIGHT - 40, [19, 21, 30]);
  // Top accent bar inside card
  fillRect(raw, 22, 20, WIDTH - 44, 6, accent);

  // Phil gold "P" square badge (top-left)
  fillRect(raw, 44, 46, 36, 36, [212, 175, 55]);
  drawText(raw, 'P', 55, 54, 3, [15, 16, 22], 1);

  // Eyebrow badge text
  drawText(raw, input.badge || 'MIND LIGHT', 94, 57, 2, accent, 36);

  // Primary 1-2 line headline
  const [line1, line2] = wrapUpperLines(input.title, 26);
  drawText(raw, line1, 44, 110, 3, [248, 250, 252], 26);
  if (line2) {
    drawText(raw, line2, 44, 144, 3, [248, 250, 252], 26);
  }

  // Subtitle strip
  drawText(raw, input.subtitle || 'GOVERNED WORKSPACE ACTION', 44, 192, 2, [161, 168, 184], 42);

  // Bottom action footer bar + CTA pill
  fillRect(raw, 22, 234, WIDTH - 44, 61, [14, 16, 24]);
  drawText(raw, 'MINDLIGHT.STUDIO', 44, 258, 2, [113, 120, 138], 24);
  const ctaText = (input.cta || 'TAP TO OPEN >').slice(0, 16);
  const pillW = Math.max(150, ctaText.length * 12 + 28);
  fillRect(raw, WIDTH - 44 - pillW, 246, pillW, 36, accent);
  drawText(raw, ctaText, WIDTH - 30 - pillW, 257, 2, [12, 13, 18], 16);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, WIDTH, false);
  ihdrView.setUint32(4, HEIGHT, false);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // RGB color type

  const compressed = await zlibCompress(raw);
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const cIhdr = pngChunk('IHDR', ihdr);
  const cIdat = pngChunk('IDAT', compressed);
  const cIend = pngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(signature.length + cIhdr.length + cIdat.length + cIend.length);
  let pos = 0;
  for (const part of [signature, cIhdr, cIdat, cIend]) {
    png.set(part, pos);
    pos += part.length;
  }
  return png;
}
