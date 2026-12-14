/**
 * Pure deterministic SHA-256 content addressing for bilateral artifact snapshots.
 * Key-sorted canonical JSON ensures round-trip invariance across Postgres JSONB.
 * Zero `any`, zero em dashes.
 */
import type {
  BilateralArtifactSnapshot,
  BilateralSnapshotContentPayload,
} from './bilateralSnapshotTypes';

export const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Key-sorted deterministic JSON serializer matching Postgres JSONB key invariance. */
export function canonicalizeSnapshotJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Snapshot payload cannot contain NaN or Infinity.');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalizeSnapshotJson(item))).join(',')}]`;
  }
  if (isPlainObject(value)) {
    const entries = Object.keys(value)
      .sort()
      .filter((key) => value[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalizeSnapshotJson(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  throw new Error(`Unsupported snapshot payload value of type '${typeof value}'.`);
}

/** Deterministic 64-hex SHA-256 over { canonicalDocumentAst, structuredSchedules, attachmentManifest }. */
export async function computeBilateralSnapshotSha256(
  payload: BilateralSnapshotContentPayload,
): Promise<string> {
  if (!isPlainObject(payload.canonicalDocumentAst)) {
    throw new Error('canonicalDocumentAst must be a plain JSON object.');
  }
  const schedules = payload.structuredSchedules ?? {};
  if (!isPlainObject(schedules)) {
    throw new Error('structuredSchedules must be a plain JSON object.');
  }
  const manifest = payload.attachmentManifest ?? [];
  if (!Array.isArray(manifest)) {
    throw new Error('attachmentManifest must be an array.');
  }
  const canonical = canonicalizeSnapshotJson({
    attachmentManifest: manifest,
    canonicalDocumentAst: payload.canonicalDocumentAst,
    structuredSchedules: schedules,
  });
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyBilateralSnapshotIntegrity(
  snapshot: Pick<
    BilateralArtifactSnapshot,
    'canonical_document_ast' | 'structured_schedules' | 'attachment_manifest' | 'content_sha256'
  >,
): Promise<boolean> {
  const computed = await computeBilateralSnapshotSha256({
    canonicalDocumentAst: snapshot.canonical_document_ast,
    structuredSchedules: snapshot.structured_schedules,
    attachmentManifest: snapshot.attachment_manifest,
  });
  return computed === snapshot.content_sha256;
}
