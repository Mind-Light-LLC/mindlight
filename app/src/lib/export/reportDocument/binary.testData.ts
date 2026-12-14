import { inflateRawSync } from 'node:zlib';

export function wordFiles(bytes: ArrayBuffer): Map<string, Buffer> {
  const zip = Buffer.from(bytes);
  const files = new Map<string, Buffer>();
  let at = 0;
  while (zip.readUInt32LE(at) === 0x04034b50) {
    const method = zip.readUInt16LE(at + 8);
    const size = zip.readUInt32LE(at + 18);
    const nameSize = zip.readUInt16LE(at + 26);
    const dataAt = at + 30 + nameSize + zip.readUInt16LE(at + 28);
    const name = zip.subarray(at + 30, at + 30 + nameSize).toString('utf8');
    const data = zip.subarray(dataAt, dataAt + size);
    files.set(name, method === 8 ? inflateRawSync(data) : data);
    at = dataAt + size;
  }
  return files;
}
