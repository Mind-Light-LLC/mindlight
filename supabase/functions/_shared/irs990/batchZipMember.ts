/**
 * batchZipMember.ts - pull ONE filing's XML out of an IRS monthly 990 batch ZIP
 * using HTTP range reads, without downloading the archive.
 *
 * This is the effects half of the batch-archive reader; the ZIP structure math is
 * pure in `zipCentralDirectory.ts`. Together they close the OBJECT_ID to XML hop
 * that `filingLocator.ts` documents as unsolved, and they do it against the
 * IRS's own current distribution rather than a mirror:
 *
 *   index CSV row  ->  XML_BATCH_ID + OBJECT_ID  ->  member of <BATCH>.zip
 *
 * Verified live 2026-07-24 against apps.irs.gov: `HTTP 206` with
 * `accept-ranges: bytes` on a 151.8 MB archive. Cost measured end to end was
 * about 1.9 MB and 3 requests to read the central directory, then roughly 12 to
 * 24 KB and 3 requests per filing after that, versus 151.8 MB for the archive.
 *
 * CACHE THE DIRECTORY. `readCentralDirectory` is the expensive call and its
 * result is valid for every member of that archive, so a sweep should read it
 * once per batch and then call `readMemberWithDirectory` per filing. Calling
 * `fetchMemberXml` in a loop re-reads the directory every time and throws away
 * the entire advantage.
 *
 * Every network read goes through the SSRF guard, is bounded by an explicit byte
 * ceiling, and fails soft with a structured reason rather than throwing.
 *
 * No `any`. Strict Deno. No em dashes.
 */

import { fetchGuardedRedirects } from '../ssrfGuard.ts';
import {
  EOCD_SEARCH_WINDOW,
  METHOD_DEFLATE,
  METHOD_STORED,
  findMember,
  localDataOffset,
  locateEndRecord,
  memberNameForObjectId,
  parseCentralDirectory,
  type ZipEndRecord,
  type ZipMemberEntry,
} from './zipCentralDirectory.ts';

/** Default archive URL template. `{year}` and `{batch}` substitute. */
export const DEFAULT_BATCH_ZIP_BASE =
  'https://apps.irs.gov/pub/epostcard/990/xml/{year}/{batch}.zip';

/** Byte ceilings. Central directories on the largest 2025 batches run ~19 MB. */
export const MAX_CENTRAL_DIRECTORY_BYTES = 64 * 1024 * 1024;
/** A single 990 filing XML. The largest observed live was well under 2 MB. */
export const MAX_MEMBER_BYTES = 16 * 1024 * 1024;
/** Local header plus its name and extra fields; 4 KB covers any real entry. */
const LOCAL_HEADER_READ_BYTES = 4096;

export type BatchZipFailure =
  | 'range_unsupported'
  | 'archive_unreachable'
  | 'eocd_not_found'
  | 'directory_too_large'
  | 'member_not_found'
  | 'member_too_large'
  | 'local_header_unreadable'
  | 'unsupported_compression'
  | 'inflate_failed';

export interface BatchZipDirectory {
  url: string;
  archiveBytes: number;
  end: ZipEndRecord;
  entries: ZipMemberEntry[];
  /** Bytes actually pulled over the wire to build this directory. */
  bytesFetched: number;
  requestCount: number;
}

export type DirectoryResult =
  | { ok: true; directory: BatchZipDirectory }
  | { ok: false; reason: BatchZipFailure; detail: string };

export type MemberResult =
  | { ok: true; xml: string; bytesFetched: number; requestCount: number }
  | { ok: false; reason: BatchZipFailure; detail: string };

/** Fill `{year}` and `{batch}` in an archive URL template. */
export function buildBatchZipUrl(template: string, year: number, batchId: string): string {
  return template.replace(/\{year\}/g, String(year)).replace(/\{batch\}/g, batchId);
}

interface RangeRead {
  bytes: Uint8Array;
  /** Total archive length as reported by `content-range`, when present. */
  totalLength: number | null;
}

/**
 * Read an explicit byte range. Requires a `206`: a `200` means the server ignored
 * the Range header and is about to stream the whole archive, which must be
 * treated as a hard failure rather than silently pulled.
 */
async function readRange(url: string, start: number, endInclusive: number): Promise<RangeRead> {
  const res = await fetchGuardedRedirects(url, {
    headers: { Range: `bytes=${start}-${endInclusive}` },
  });

  if (res.status !== 206) {
    // Drain so the connection is not left hanging on a full-archive body.
    await res.body?.cancel();
    throw new Error(
      res.status === 200
        ? 'server ignored the Range header (200 instead of 206)'
        : `unexpected status ${res.status} on a range read`,
    );
  }

  const buffer = new Uint8Array(await res.arrayBuffer());
  const contentRange = res.headers.get('content-range') ?? '';
  const slash = contentRange.lastIndexOf('/');
  const parsedTotal = slash >= 0 ? Number(contentRange.slice(slash + 1)) : Number.NaN;

  return {
    bytes: buffer,
    totalLength: Number.isFinite(parsedTotal) ? parsedTotal : null,
  };
}

/**
 * Read an archive's central directory. Expensive relative to a member read, so
 * cache the result per batch for the life of a sweep.
 */
export async function readCentralDirectory(url: string): Promise<DirectoryResult> {
  let bytesFetched = 0;
  let requestCount = 0;

  let probe: RangeRead;
  try {
    // One byte. This both proves the server honors Range (206 or bust) and reads
    // the archive length out of `content-range`, which the tail read needs since
    // ZIP is addressed from the end.
    probe = await readRange(url, 0, 0);
    requestCount++;
    bytesFetched += probe.bytes.byteLength;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      reason: detail.includes('Range') ? 'range_unsupported' : 'archive_unreachable',
      detail,
    };
  }

  const archiveBytes = probe.totalLength;
  if (archiveBytes === null || archiveBytes <= 0) {
    return { ok: false, reason: 'archive_unreachable', detail: 'no content-range total length' };
  }

  // Re-read from the true end of the archive now that its length is known.
  const tailStart = Math.max(0, archiveBytes - EOCD_SEARCH_WINDOW * 2);
  let endTail: RangeRead;
  try {
    endTail = await readRange(url, tailStart, archiveBytes - 1);
    requestCount++;
    bytesFetched += endTail.bytes.byteLength;
  } catch (error) {
    return {
      ok: false,
      reason: 'archive_unreachable',
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  const end = locateEndRecord(endTail.bytes, tailStart);
  if (!end) {
    return { ok: false, reason: 'eocd_not_found', detail: 'no end-of-central-directory record' };
  }
  if (end.centralDirectorySize > MAX_CENTRAL_DIRECTORY_BYTES) {
    return {
      ok: false,
      reason: 'directory_too_large',
      detail: `central directory is ${end.centralDirectorySize} bytes`,
    };
  }

  let directoryRead: RangeRead;
  try {
    directoryRead = await readRange(
      url,
      end.centralDirectoryOffset,
      end.centralDirectoryOffset + end.centralDirectorySize - 1,
    );
    requestCount++;
    bytesFetched += directoryRead.bytes.byteLength;
  } catch (error) {
    return {
      ok: false,
      reason: 'archive_unreachable',
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  const entries = parseCentralDirectory(directoryRead.bytes);
  return {
    ok: true,
    directory: { url, archiveBytes, end, entries, bytesFetched, requestCount },
  };
}

/**
 * Inflate a raw deflate payload using the platform stream. No dependency.
 *
 * Feeds a hand-built ReadableStream rather than a Blob: a Blob part requires an
 * `ArrayBuffer`-backed view, and a range read yields `ArrayBufferLike`, which
 * strict mode rejects.
 */
async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  // A range read yields Uint8Array<ArrayBufferLike>, which strict mode will not
  // accept as a BufferSource (that requires an ArrayBuffer-backed view, never a
  // SharedArrayBuffer). Copy into an owned buffer so the type is unambiguous; a
  // compressed 990 member is tens of KB, so the copy is free.
  const owned = new Uint8Array(compressed.byteLength);
  owned.set(compressed);

  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(owned);
      controller.close();
    },
  });

  const reader = source.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }

  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

/**
 * Read one member out of an archive whose directory was already fetched. This is
 * the per-filing hot path: two small range reads and an inflate.
 */
export async function readMemberWithDirectory(
  directory: BatchZipDirectory,
  memberName: string,
): Promise<MemberResult> {
  const entry = findMember(directory.entries, memberName);
  if (!entry) {
    return { ok: false, reason: 'member_not_found', detail: `${memberName} not in this archive` };
  }
  if (entry.uncompressedSize > MAX_MEMBER_BYTES) {
    return {
      ok: false,
      reason: 'member_too_large',
      detail: `${memberName} inflates to ${entry.uncompressedSize} bytes`,
    };
  }
  if (entry.compressionMethod !== METHOD_DEFLATE && entry.compressionMethod !== METHOD_STORED) {
    return {
      ok: false,
      reason: 'unsupported_compression',
      detail: `method ${entry.compressionMethod}`,
    };
  }

  let bytesFetched = 0;
  let requestCount = 0;

  let headerRead: RangeRead;
  try {
    headerRead = await readRange(
      directory.url,
      entry.localHeaderOffset,
      Math.min(entry.localHeaderOffset + LOCAL_HEADER_READ_BYTES - 1, directory.archiveBytes - 1),
    );
    requestCount++;
    bytesFetched += headerRead.bytes.byteLength;
  } catch (error) {
    return {
      ok: false,
      reason: 'archive_unreachable',
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  const dataStart = localDataOffset(headerRead.bytes, entry.localHeaderOffset);
  if (dataStart === null) {
    return {
      ok: false,
      reason: 'local_header_unreadable',
      detail: `no local header signature at ${entry.localHeaderOffset}`,
    };
  }

  let dataRead: RangeRead;
  try {
    dataRead = await readRange(directory.url, dataStart, dataStart + entry.compressedSize - 1);
    requestCount++;
    bytesFetched += dataRead.bytes.byteLength;
  } catch (error) {
    return {
      ok: false,
      reason: 'archive_unreachable',
      detail: error instanceof Error ? error.message : String(error),
    };
  }

  try {
    const raw =
      entry.compressionMethod === METHOD_STORED ? dataRead.bytes : await inflateRaw(dataRead.bytes);
    // IRS filings are UTF-8 and may carry a BOM; strip it so the XML scanners see
    // a `<` as the first character.
    const xml = new TextDecoder('utf-8').decode(raw).replace(/^﻿/, '');
    return { ok: true, xml, bytesFetched, requestCount };
  } catch (error) {
    return {
      ok: false,
      reason: 'inflate_failed',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Convenience one-shot: resolve an OBJECT_ID to its XML in a single call.
 *
 * Reads the central directory every time, so use it for ad-hoc single lookups
 * only. A sweep must call `readCentralDirectory` once per batch and then
 * `readMemberWithDirectory` per filing.
 */
export async function fetchMemberXml(
  year: number,
  batchId: string,
  objectId: string,
  template: string = DEFAULT_BATCH_ZIP_BASE,
): Promise<MemberResult> {
  const url = buildBatchZipUrl(template, year, batchId);
  const directory = await readCentralDirectory(url);
  if (!directory.ok) return directory;

  const member = await readMemberWithDirectory(
    directory.directory,
    memberNameForObjectId(objectId),
  );
  if (!member.ok) return member;

  return {
    ok: true,
    xml: member.xml,
    bytesFetched: directory.directory.bytesFetched + member.bytesFetched,
    requestCount: directory.directory.requestCount + member.requestCount,
  };
}
