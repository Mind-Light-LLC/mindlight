import { fail } from './binary';

export function readFontCmap(bytes: Uint8Array): Readonly<Record<number, number>> {
  const invalid = () =>
    fail('FONT_INVALID', 'The bundled report font is invalid. Reload Mind Light and try again.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || view.getUint32(0) !== 0x00010000) return invalid();
  const tables = view.getUint16(4);
  if (12 + tables * 16 > bytes.length) return invalid();
  let cmap = 0;
  let limit = 0;
  for (let entry = 12; entry < 12 + tables * 16; entry += 16) {
    if (view.getUint32(entry) !== 0x636d6170) continue;
    cmap = view.getUint32(entry + 8);
    limit = cmap + view.getUint32(entry + 12);
  }
  if (!cmap || limit > bytes.length || cmap + 4 > limit) return invalid();
  const count = view.getUint16(cmap + 2);
  if (cmap + 4 + count * 8 > limit) return invalid();
  let start = 0;
  for (let entry = cmap + 4; entry < cmap + 4 + count * 8; entry += 8) {
    const platform = view.getUint16(entry);
    const encoding = view.getUint16(entry + 2);
    const offset = cmap + view.getUint32(entry + 4);
    if (offset + 4 > limit) return invalid();
    if (((platform === 3 && encoding === 1) || platform === 0) && view.getUint16(offset) === 4)
      start = offset;
  }
  if (!start || start + 16 > limit) return invalid();
  const end = start + view.getUint16(start + 2);
  const segments = view.getUint16(start + 6) / 2;
  if (!Number.isInteger(segments) || !segments || end > limit || start + 16 + segments * 8 > end)
    return invalid();
  const ends = start + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const offsets = deltas + segments * 2;
  const result: Record<number, number> = {};
  for (let index = 0; index < segments; index++) {
    const first = view.getUint16(starts + index * 2);
    const last = view.getUint16(ends + index * 2);
    const delta = view.getInt16(deltas + index * 2);
    const offset = offsets + index * 2;
    const range = view.getUint16(offset);
    if (first > last) return invalid();
    for (let code = first; code <= last && code !== 0xffff; code++) {
      const address = offset + range + (code - first) * 2;
      if (range && address + 2 > end) return invalid();
      const raw = range ? view.getUint16(address) : code;
      const glyph = range && raw === 0 ? 0 : (raw + delta) & 0xffff;
      if (glyph) result[code] = glyph;
    }
  }
  return Object.freeze(result);
}
