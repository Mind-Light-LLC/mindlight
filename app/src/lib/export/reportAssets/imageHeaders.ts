import { fail } from './binary';
import type { VerifiedLogo } from './types';

export const MAX_LOGO_BYTES = 1024 * 1024;
const invalid = () =>
  fail('LOGO_INVALID', 'The logo file is incomplete or invalid. Upload a complete PNG or JPEG.');
function dimensions(width: number, height: number) {
  if (!width || !height || width > 4096 || height > 4096 || width * height > 16_000_000) {
    fail(
      'LOGO_DIMENSIONS',
      'Resize the logo to at most 4096 pixels on each edge and 16 megapixels.',
    );
  }
  return { width, height };
}
function pngDimensions(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 33 ||
    view.getUint32(0) !== 0x89504e47 ||
    view.getUint32(4) !== 0x0d0a1a0a ||
    view.getUint32(8) !== 13 ||
    view.getUint32(12) !== 0x49484452
  )
    return invalid();
  const size = dimensions(view.getUint32(16), view.getUint32(20));
  let position = 8;
  let pixels = false;
  while (position + 12 <= bytes.length) {
    const length = view.getUint32(position);
    const type = view.getUint32(position + 4);
    const end = position + length + 12;
    if (end > bytes.length) return invalid();
    if (type === 0x6163544c || type === 0x65584966) {
      fail(
        'LOGO_TYPE',
        'Export a static PNG or JPEG without orientation metadata for the report logo.',
      );
    }
    if (type === 0x49484452 && position !== 8) return invalid();
    if (type === 0x49444154 && length > 0) pixels = true;
    if (type === 0x49454e44)
      return length === 0 && end === bytes.length && pixels ? size : invalid();
    position = end;
  }
  return invalid();
}
function checkExif(view: DataView, start: number, end: number): void {
  if (end - start < 6 || view.getUint32(start) !== 0x45786966 || view.getUint16(start + 4) !== 0)
    return;
  const base = start + 6;
  if (base + 8 > end) invalid();
  const order = view.getUint16(base);
  if (order !== 0x4949 && order !== 0x4d4d) invalid();
  const little = order === 0x4949;
  if (view.getUint16(base + 2, little) !== 42) invalid();
  const ifd = base + view.getUint32(base + 4, little);
  if (ifd < base + 8 || ifd + 2 > end) invalid();
  const count = view.getUint16(ifd, little);
  if (ifd + 2 + count * 12 > end) invalid();
  for (let entry = ifd + 2; entry < ifd + 2 + count * 12; entry += 12) {
    if (view.getUint16(entry, little) !== 0x112) continue;
    if (view.getUint16(entry + 2, little) !== 3 || view.getUint32(entry + 4, little) !== 1)
      invalid();
    if (view.getUint16(entry + 8, little) !== 1) {
      fail(
        'LOGO_TYPE',
        'Rotate and re-export the logo pixels before uploading; orientation metadata is unsupported.',
      );
    }
  }
}
function jpegDimensions(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 4 ||
    view.getUint16(0) !== 0xffd8 ||
    view.getUint16(bytes.length - 2) !== 0xffd9
  )
    return invalid();
  let position = 2;
  let size: { width: number; height: number } | null = null;
  while (position + 4 <= bytes.length) {
    if (bytes[position++] !== 0xff) return invalid();
    while (bytes[position] === 0xff) position++;
    const marker = bytes[position++];
    if (position + 2 > bytes.length) return invalid();
    const length = view.getUint16(position);
    const end = position + length;
    if (length < 2 || end > bytes.length) return invalid();
    if (marker === 0xe1) checkExif(view, position + 2, end);
    if (marker === 0xc0 || marker === 0xc2) {
      if (length < 8 || bytes[position + 2] !== 8) return invalid();
      const components = bytes[position + 7];
      if ((components !== 1 && components !== 3) || length !== 8 + components * 3) return invalid();
      size = dimensions(view.getUint16(position + 5), view.getUint16(position + 3));
    }
    if (marker === 0xda) return size ?? invalid();
    position = end;
  }
  return invalid();
}
export function imageDimensions(bytes: Uint8Array, mime: VerifiedLogo['mime']) {
  return mime === 'image/png' ? pngDimensions(bytes) : jpegDimensions(bytes);
}
