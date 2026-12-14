import { describe, expect, it } from 'vitest';
import {
  canonicalizeSnapshotJson,
  computeBilateralSnapshotSha256,
  isPlainObject,
  verifyBilateralSnapshotIntegrity,
} from './bilateralSnapshotHash';

describe('bilateralSnapshotHash', () => {
  it('identifies plain JSON objects and rejects arrays, null, and primitives', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject({ nested: { ok: true } })).toBe(true);
    expect(isPlainObject(null)).toBe(false);
    expect(isPlainObject(undefined)).toBe(false);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(['a'])).toBe(false);
    expect(isPlainObject('text')).toBe(false);
    expect(isPlainObject(42)).toBe(false);
    expect(isPlainObject(true)).toBe(false);
  });

  it('canonicalizes primitives, arrays, nested objects, -0, and undefined properties deterministically', () => {
    expect(canonicalizeSnapshotJson(null)).toBe('null');
    expect(canonicalizeSnapshotJson(true)).toBe('true');
    expect(canonicalizeSnapshotJson(false)).toBe('false');
    expect(canonicalizeSnapshotJson('Narika Housing')).toBe('"Narika Housing"');
    expect(canonicalizeSnapshotJson(250000)).toBe('250000');
    expect(canonicalizeSnapshotJson(-0)).toBe('0');
    expect(canonicalizeSnapshotJson([1, undefined, 'x', { b: 2, a: 1 }])).toBe(
      '[1,null,"x",{"a":1,"b":2}]',
    );
    expect(
      canonicalizeSnapshotJson({
        zeta: 2,
        alpha: 1,
        omitted: undefined,
        nested: { second: 'b', first: 'a', drop: undefined },
      }),
    ).toBe('{"alpha":1,"nested":{"first":"a","second":"b"},"zeta":2}');
  });

  it('rejects non-finite numbers and unsupported non-JSON runtime types', () => {
    expect(() => canonicalizeSnapshotJson(Number.NaN)).toThrow(/NaN or Infinity/);
    expect(() => canonicalizeSnapshotJson(Number.POSITIVE_INFINITY)).toThrow(/NaN or Infinity/);
    expect(() => canonicalizeSnapshotJson(Number.NEGATIVE_INFINITY)).toThrow(/NaN or Infinity/);
    expect(() => canonicalizeSnapshotJson(Symbol('bad'))).toThrow(/Unsupported snapshot payload/);
    expect(() => canonicalizeSnapshotJson(() => 'bad')).toThrow(/Unsupported snapshot payload/);
  });

  it('computes identical 64-hex SHA-256 digests regardless of key order and defaults optional fields', async () => {
    const minimalHash = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { title: 'LOI', kind: 'document' },
    });
    const explicitDefaultsHash = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { kind: 'document', title: 'LOI' },
      structuredSchedules: {},
      attachmentManifest: [],
    });
    expect(minimalHash).toMatch(/^[0-9a-f]{64}$/);
    expect(minimalHash).toBe(explicitDefaultsHash);

    const richA = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { sections: [{ heading: 'Need', order: 1 }], kind: 'proposal' },
      structuredSchedules: { fy: 2027, rows: [{ cents: 500000, line: 'Direct Aid' }] },
      attachmentManifest: [{ sha256: 'a'.repeat(64), filename: '990.pdf' }],
    });
    const richB = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: { kind: 'proposal', sections: [{ order: 1, heading: 'Need' }] },
      structuredSchedules: { rows: [{ line: 'Direct Aid', cents: 500000 }], fy: 2027 },
      attachmentManifest: [{ filename: '990.pdf', sha256: 'a'.repeat(64) }],
    });
    expect(richA).toBe(richB);
  });

  it('validates top-level payload container shapes before hashing', async () => {
    await expect(
      computeBilateralSnapshotSha256({
        canonicalDocumentAst: null as unknown as Record<string, unknown>,
      }),
    ).rejects.toThrow(/canonicalDocumentAst must be a plain JSON object/);

    await expect(
      computeBilateralSnapshotSha256({
        canonicalDocumentAst: { kind: 'doc' },
        structuredSchedules: [] as unknown as Record<string, unknown>,
      }),
    ).rejects.toThrow(/structuredSchedules must be a plain JSON object/);

    await expect(
      computeBilateralSnapshotSha256({
        canonicalDocumentAst: { kind: 'doc' },
        attachmentManifest: {} as unknown as readonly unknown[],
      }),
    ).rejects.toThrow(/attachmentManifest must be an array/);
  });

  it('verifies intact snapshots and detects tampering across AST, schedules, or attachments', async () => {
    const ast = { kind: 'document', sections: [{ id: 's1', body: 'Original narrative' }] };
    const schedules = { budget: [{ code: 'housing', cents: 750000 }] };
    const attachments = [{ attachment_id: 'att-1', sha256: 'c'.repeat(64) }];
    const sha = await computeBilateralSnapshotSha256({
      canonicalDocumentAst: ast,
      structuredSchedules: schedules,
      attachmentManifest: attachments,
    });

    expect(
      await verifyBilateralSnapshotIntegrity({
        canonical_document_ast: {
          sections: [{ body: 'Original narrative', id: 's1' }],
          kind: 'document',
        },
        structured_schedules: schedules,
        attachment_manifest: [...attachments],
        content_sha256: sha,
      }),
    ).toBe(true);

    expect(
      await verifyBilateralSnapshotIntegrity({
        canonical_document_ast: { kind: 'document', sections: [{ id: 's1', body: 'Edited' }] },
        structured_schedules: schedules,
        attachment_manifest: [...attachments],
        content_sha256: sha,
      }),
    ).toBe(false);

    expect(
      await verifyBilateralSnapshotIntegrity({
        canonical_document_ast: ast,
        structured_schedules: { budget: [{ code: 'housing', cents: 999999 }] },
        attachment_manifest: [...attachments],
        content_sha256: sha,
      }),
    ).toBe(false);

    expect(
      await verifyBilateralSnapshotIntegrity({
        canonical_document_ast: ast,
        structured_schedules: schedules,
        attachment_manifest: [],
        content_sha256: sha,
      }),
    ).toBe(false);
  });
});
