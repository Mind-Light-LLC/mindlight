/**
 * zipCentralDirectory.ts - pure ZIP directory reader for random-access reads of
 * the IRS monthly 990 batch archives.
 *
 * THE POINT: the IRS no longer serves per-filing XML. It ships monthly batch
 * ZIPs (roughly 50 to 500 MB each, 15 of them for a filing year) plus an index
 * CSV naming which batch each OBJECT_ID lives in. Downloading a whole archive to
 * read one filing is impractical in an Edge function, which is why the shared
 * locator documents the OBJECT_ID to XML hop as unsolved.
 *
 * It is solvable. Verified live 2026-07-24: apps.irs.gov answers a Range request
 * on these archives with `HTTP 206` and `accept-ranges: bytes`, so a single
 * member can be pulled with a handful of small reads instead of a full download.
 * Measured on a 151.8 MB archive: about 1.9 MB once to read the central
 * directory, then roughly 12 to 24 KB per filing after that.
 *
 * ZIP is read back-to-front, which is what makes this work over HTTP:
 *   1. The End Of Central Directory record sits at the very end of the file, so
 *      a small tail read finds it.
 *   2. It points at the central directory, which lists every member with its
 *      compressed size and local-header offset.
 *   3. That offset addresses one member's local header, and the entry data
 *      follows it. Two more small reads and you have the file.
 *
 * ZIP64 IS MANDATORY HERE, not optional: the largest 2025 batch carries 163,540
 * members, far past the 65,535 that fits the legacy 16-bit entry count, so those
 * archives necessarily use the ZIP64 records. A reader that skips ZIP64 works on
 * the small batches and silently fails on the big ones.
 *
 * Pure: no network, no Deno APIs, no allocation beyond the returned structures.
 * The caller supplies bytes and the absolute offset they were read from; every
 * malformed input yields null or an empty list rather than throwing.
 *
 * No `any`. Strict Deno. No em dashes.
 */

/** ZIP record signatures, little-endian as stored. */
const SIG_EOCD = 0x06054b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_EOCD64_LOCATOR = 0x07064b50;
const SIG_CENTRAL_ENTRY = 0x02014b50;
const SIG_LOCAL_HEADER = 0x04034b50;

/** Fixed-size portions, in bytes. */
const EOCD_MIN_SIZE = 22;
const EOCD64_LOCATOR_SIZE = 20;
const CENTRAL_ENTRY_FIXED = 46;
const LOCAL_HEADER_FIXED = 30;

/** Sentinel meaning "the real value lives in a ZIP64 record". */
const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;

/** ZIP compression methods this reader can decode. */
export const METHOD_STORED = 0;
export const METHOD_DEFLATE = 8;

/**
 * How far back from the end of the archive to read when hunting the EOCD. The
 * record is 22 bytes plus an optional comment of up to 65,535, so this ceiling
 * always contains it.
 */
export const EOCD_SEARCH_WINDOW = EOCD_MIN_SIZE + U16_MAX;

/** Where the central directory lives, and how many members it describes. */
export interface ZipEndRecord {
  centralDirectoryOffset: number;
  centralDirectorySize: number;
  entryCount: number;
  /** True when the values came from the ZIP64 records rather than the legacy EOCD. */
  zip64: boolean;
}

/** One member as described by its central-directory entry. */
export interface ZipMemberEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  /** Absolute offset of this member's LOCAL header within the archive. */
  localHeaderOffset: number;
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Read a 64-bit little-endian value, clamped to a safe integer. */
function readU64(dv: DataView, at: number): number {
  const value = dv.getBigUint64(at, true);
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : Number.NaN;
}

/**
 * Locate the End Of Central Directory record inside a tail read, following the
 * ZIP64 records when the legacy fields are saturated.
 *
 * `tailBytes` must be a contiguous read from the END of the archive, and
 * `tailAbsoluteOffset` the archive offset it starts at, so returned offsets are
 * absolute. Scans backward, because the EOCD signature can legitimately appear
 * inside member data and the LAST match is the real record.
 */
export function locateEndRecord(
  tailBytes: Uint8Array,
  tailAbsoluteOffset: number,
): ZipEndRecord | null {
  if (tailBytes.byteLength < EOCD_MIN_SIZE) return null;
  const dv = view(tailBytes);

  for (let i = tailBytes.byteLength - EOCD_MIN_SIZE; i >= 0; i--) {
    if (dv.getUint32(i, true) !== SIG_EOCD) continue;

    const commentLength = dv.getUint16(i + 20, true);
    // A genuine EOCD's comment length accounts for exactly the remaining bytes.
    if (i + EOCD_MIN_SIZE + commentLength !== tailBytes.byteLength) continue;

    const legacyEntryCount = dv.getUint16(i + 10, true);
    const legacyCdSize = dv.getUint32(i + 12, true);
    const legacyCdOffset = dv.getUint32(i + 16, true);

    const saturated =
      legacyEntryCount === U16_MAX || legacyCdSize === U32_MAX || legacyCdOffset === U32_MAX;

    if (saturated) {
      const zip64 = resolveZip64(tailBytes, dv, i, tailAbsoluteOffset);
      if (zip64) return zip64;
      // Saturated fields with no readable ZIP64 record is unusable, not
      // recoverable: the legacy values are sentinels, not real offsets.
      return null;
    }

    return {
      centralDirectoryOffset: legacyCdOffset,
      centralDirectorySize: legacyCdSize,
      entryCount: legacyEntryCount,
      zip64: false,
    };
  }

  return null;
}

/**
 * Follow the ZIP64 locator that sits immediately before the legacy EOCD to the
 * ZIP64 EOCD, which carries the true entry count, size, and offset.
 */
function resolveZip64(
  tailBytes: Uint8Array,
  dv: DataView,
  eocdIndex: number,
  tailAbsoluteOffset: number,
): ZipEndRecord | null {
  const locatorIndex = eocdIndex - EOCD64_LOCATOR_SIZE;
  if (locatorIndex < 0) return null;
  if (dv.getUint32(locatorIndex, true) !== SIG_EOCD64_LOCATOR) return null;

  const eocd64AbsoluteOffset = readU64(dv, locatorIndex + 8);
  if (!Number.isFinite(eocd64AbsoluteOffset)) return null;

  // ZIP64 offsets are archive-absolute, so translate into this buffer using the
  // offset the tail read began at. A read that did not reach back far enough to
  // include the ZIP64 EOCD bails here rather than misreading member bytes.
  const localIndex = eocd64AbsoluteOffset - tailAbsoluteOffset;
  if (localIndex < 0 || localIndex + 56 > tailBytes.byteLength) return null;
  if (dv.getUint32(localIndex, true) !== SIG_EOCD64) return null;

  const entryCount = readU64(dv, localIndex + 32);
  const centralDirectorySize = readU64(dv, localIndex + 40);
  const centralDirectoryOffset = readU64(dv, localIndex + 48);
  if (
    !Number.isFinite(entryCount) ||
    !Number.isFinite(centralDirectorySize) ||
    !Number.isFinite(centralDirectoryOffset)
  ) {
    return null;
  }

  return { centralDirectoryOffset, centralDirectorySize, entryCount, zip64: true };
}

/**
 * Parse every central-directory entry out of a contiguous central-directory
 * read. Stops cleanly at the first malformed entry and returns what it has, so a
 * truncated read degrades to a partial member list rather than an exception.
 */
export function parseCentralDirectory(bytes: Uint8Array): ZipMemberEntry[] {
  const entries: ZipMemberEntry[] = [];
  if (bytes.byteLength < CENTRAL_ENTRY_FIXED) return entries;
  const dv = view(bytes);
  const decoder = new TextDecoder('utf-8');

  let at = 0;
  while (at + CENTRAL_ENTRY_FIXED <= bytes.byteLength) {
    if (dv.getUint32(at, true) !== SIG_CENTRAL_ENTRY) break;

    const compressionMethod = dv.getUint16(at + 10, true);
    let compressedSize = dv.getUint32(at + 20, true);
    let uncompressedSize = dv.getUint32(at + 24, true);
    const nameLength = dv.getUint16(at + 28, true);
    const extraLength = dv.getUint16(at + 30, true);
    const commentLength = dv.getUint16(at + 32, true);
    let localHeaderOffset = dv.getUint32(at + 42, true);

    const nameStart = at + CENTRAL_ENTRY_FIXED;
    const extraStart = nameStart + nameLength;
    const entryEnd = extraStart + extraLength + commentLength;
    if (entryEnd > bytes.byteLength) break;

    const name = decoder.decode(bytes.subarray(nameStart, extraStart));

    if (
      uncompressedSize === U32_MAX ||
      compressedSize === U32_MAX ||
      localHeaderOffset === U32_MAX
    ) {
      const patched = readZip64Extra(bytes.subarray(extraStart, extraStart + extraLength), {
        uncompressedSize,
        compressedSize,
        localHeaderOffset,
      });
      uncompressedSize = patched.uncompressedSize;
      compressedSize = patched.compressedSize;
      localHeaderOffset = patched.localHeaderOffset;
    }

    entries.push({ name, compressionMethod, compressedSize, uncompressedSize, localHeaderOffset });
    at = entryEnd;
  }

  return entries;
}

interface Zip64Sizes {
  uncompressedSize: number;
  compressedSize: number;
  localHeaderOffset: number;
}

/**
 * Replace saturated 32-bit fields from the ZIP64 extended-information extra
 * field (header id 0x0001). Its values appear in a fixed order and ONLY for the
 * fields that were saturated, so they must be consumed positionally.
 */
function readZip64Extra(extra: Uint8Array, current: Zip64Sizes): Zip64Sizes {
  const out: Zip64Sizes = { ...current };
  if (extra.byteLength < 4) return out;
  const dv = view(extra);

  let at = 0;
  while (at + 4 <= extra.byteLength) {
    const headerId = dv.getUint16(at, true);
    const size = dv.getUint16(at + 2, true);
    const body = at + 4;
    if (body + size > extra.byteLength) break;

    if (headerId === 0x0001) {
      let cursor = body;
      if (out.uncompressedSize === U32_MAX && cursor + 8 <= body + size) {
        out.uncompressedSize = readU64(dv, cursor);
        cursor += 8;
      }
      if (out.compressedSize === U32_MAX && cursor + 8 <= body + size) {
        out.compressedSize = readU64(dv, cursor);
        cursor += 8;
      }
      if (out.localHeaderOffset === U32_MAX && cursor + 8 <= body + size) {
        out.localHeaderOffset = readU64(dv, cursor);
      }
      break;
    }

    at = body + size;
  }

  return out;
}

/**
 * Given a read that begins at a member's local header, return the archive offset
 * where its compressed data starts. The local header's extra field can differ in
 * length from the central directory's, so this read is required rather than
 * inferable.
 */
export function localDataOffset(
  headerBytes: Uint8Array,
  headerAbsoluteOffset: number,
): number | null {
  if (headerBytes.byteLength < LOCAL_HEADER_FIXED) return null;
  const dv = view(headerBytes);
  if (dv.getUint32(0, true) !== SIG_LOCAL_HEADER) return null;
  const nameLength = dv.getUint16(26, true);
  const extraLength = dv.getUint16(28, true);
  return headerAbsoluteOffset + LOCAL_HEADER_FIXED + nameLength + extraLength;
}

/** Find one member by exact name. Null when absent. */
export function findMember(
  entries: readonly ZipMemberEntry[],
  name: string,
): ZipMemberEntry | null {
  for (const entry of entries) {
    if (entry.name === name) return entry;
  }
  return null;
}

/** The archive member name the IRS uses for a given e-file OBJECT_ID. */
export function memberNameForObjectId(objectId: string): string {
  return `${objectId}_public.xml`;
}
